import { Prisma, type Parcel } from "@prisma/client";
import { prisma } from "../db/prisma";
import {
  ACTIVE_LOAD_STATUSES,
  STATUS_TRANSITIONS,
  type FailureReason,
  type ParcelStatus,
  type ProofMethod,
  type Role,
} from "../domain/constants";
import { emitParcelStatus, emitToUser } from "../realtime/io";
import { serializeParcel, serializeProof, serializeStatusEvent } from "../serializers";
import { ApiError } from "../utils/errors";
import { notifyParcelStatus } from "./notificationService";

export interface Actor {
  id: string;
  fullName: string;
  role: Role;
}

export const parcelInclude = {
  assignedDriver: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      zone: true,
      vehicleType: true,
      isOnline: true,
      rating: true,
    },
  },
  statusEvents: { orderBy: { timestamp: "asc" as const } },
  proofs: true,
  attempts: { orderBy: { recordedAt: "asc" as const } },
} satisfies Prisma.ParcelInclude;

export type ParcelFull = Prisma.ParcelGetPayload<{ include: typeof parcelInclude }>;

const DELIVERABLE_STATUSES: ParcelStatus[] = [
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
  "DESTINATAIRE_INJOIGNABLE",
  "ECHEC_LIVRAISON",
];

export function assertParcelAccess(
  parcel: Pick<Parcel, "clientUserId" | "assignedDriverId">,
  actor: Actor,
) {
  if (actor.role === "ADMIN" || actor.role === "OPERATOR") return;
  if (actor.role === "CLIENT" && parcel.clientUserId === actor.id) return;
  if (actor.role === "DRIVER" && parcel.assignedDriverId === actor.id) return;
  throw ApiError.forbidden("Vous n'avez pas acces a ce colis");
}

export async function getParcelOrThrow(id: string): Promise<ParcelFull> {
  const parcel = await prisma.parcel.findUnique({ where: { id }, include: parcelInclude });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  return parcel;
}

function ensureDriverCanAct(parcel: Parcel, actor: Actor) {
  if (actor.role === "DRIVER" && parcel.assignedDriverId !== actor.id) {
    throw ApiError.forbidden("Ce colis n'est pas affecte a ce livreur");
  }
}

export async function assignParcel(
  parcelId: string,
  driverId: string,
  actor: Actor,
  options: { reassign?: boolean } = {},
) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  if (["LIVRE", "RETOURNE"].includes(parcel.status)) {
    throw ApiError.conflict("Ce colis est cloture et ne peut plus etre affecte");
  }

  const allowedStatuses = options.reassign ? ["ENREGISTRE", "AFFECTE"] : ["ENREGISTRE"];
  if (!allowedStatuses.includes(parcel.status)) {
    throw ApiError.conflict(
      options.reassign
        ? "Le colis a deja ete collecte : reaffectation impossible"
        : "Seul un colis enregistre peut etre affecte",
    );
  }

  const driver = await prisma.user.findUnique({ where: { id: driverId } });
  if (!driver || driver.role !== "DRIVER") throw ApiError.badRequest("Livreur introuvable");
  if (driver.status !== "ACTIVE") throw ApiError.badRequest("Ce livreur n'est pas valide");

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.parcel.update({
      where: { id: parcelId },
      data: { assignedDriverId: driver.id, status: "AFFECTE" },
      include: parcelInclude,
    });
    await tx.statusEvent.create({
      data: {
        parcelId,
        status: "AFFECTE",
        authorId: actor.id,
        authorName: actor.fullName,
        authorRole: actor.role,
        note: options.reassign
          ? `Reaffecte a ${driver.fullName}`
          : `Affecte a ${driver.fullName}`,
      },
    });
    return updated;
  });

  emitParcelStatus(parcelId, { parcelId, status: "AFFECTE" });
  emitToUser(driver.id, "parcel:assigned", {
    parcelId,
    trackingCode: parcel.trackingCode,
  });

  return serializeParcel(result);
}

export async function autoAssignParcel(parcelId: string, actor: Actor) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  if (parcel.status !== "ENREGISTRE") {
    throw ApiError.conflict("Seul un colis enregistre peut etre affecte automatiquement");
  }

  const drivers = await prisma.user.findMany({
    where: { role: "DRIVER", status: "ACTIVE" },
    select: { id: true, zone: true, rating: true },
  });
  if (drivers.length === 0) throw ApiError.conflict("Aucun livreur actif disponible");

  const loads = await prisma.parcel.groupBy({
    by: ["assignedDriverId"],
    where: {
      assignedDriverId: { in: drivers.map((driver) => driver.id) },
      status: { in: [...ACTIVE_LOAD_STATUSES] },
    },
    _count: { _all: true },
  });
  const loadByDriver = new Map(loads.map((row) => [row.assignedDriverId, row._count._all]));

  const best = [...drivers].sort((a, b) => {
    const aZone = a.zone === parcel.zone ? 0 : 1;
    const bZone = b.zone === parcel.zone ? 0 : 1;
    if (aZone !== bZone) return aZone - bZone;
    const aLoad = loadByDriver.get(a.id) ?? 0;
    const bLoad = loadByDriver.get(b.id) ?? 0;
    if (aLoad !== bLoad) return aLoad - bLoad;
    return b.rating - a.rating;
  })[0];

  return assignParcel(parcelId, best.id, actor);
}

export interface StatusChangeOptions {
  note?: string;
  gps?: { lat: number; lng: number; label?: string };
  synced?: boolean;
  timestamp?: string;
  force?: boolean;
  eventId?: string;
  requireProof?: boolean;
}

export async function changeStatus(
  parcelId: string,
  target: ParcelStatus,
  actor: Actor,
  options: StatusChangeOptions = {},
) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");

  ensureDriverCanAct(parcel, actor);

  if (parcel.status === target) {
    throw ApiError.conflict("Le colis est deja a ce statut");
  }

  const current = parcel.status as ParcelStatus;
  const allowed = STATUS_TRANSITIONS[current] ?? [];
  const canForce = options.force === true && actor.role === "ADMIN";
  if (!allowed.includes(target) && !canForce) {
    throw ApiError.conflict(
      `Transition non autorisee : ${current} -> ${target}`,
      { allowed },
    );
  }

  if (target === "LIVRE" && options.requireProof !== false) {
    const proof = await prisma.proofOfDelivery.findUnique({ where: { parcelId } });
    if (!proof) {
      throw ApiError.conflict(
        "Une preuve de livraison est requise avant de marquer le colis comme livre",
      );
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.parcel.update({
      where: { id: parcelId },
      data: {
        status: target,
        ...(target === "LIVRE" ? { deliveredAt: new Date() } : {}),
        ...(target === "RETOURNE" ? { cancelledAt: new Date() } : {}),
      },
      include: parcelInclude,
    });
    const event = await tx.statusEvent.create({
      data: {
        ...(options.eventId ? { id: options.eventId } : {}),
        parcelId,
        status: target,
        ...(options.timestamp ? { timestamp: new Date(options.timestamp) } : {}),
        authorId: actor.id,
        authorName: actor.fullName,
        authorRole: actor.role,
        note: options.note,
        synced: options.synced ?? true,
      },
    });
    return { updated, event };
  });

  emitParcelStatus(parcelId, { parcelId, status: target });
  await notifyParcelStatus(result.updated, target);

  return {
    parcel: serializeParcel(result.updated),
    event: serializeStatusEvent(result.event),
  };
}

export interface ProofInput {
  method: ProofMethod;
  signatureDataUrl?: string;
  photoUrl?: string;
  photoDataUrl?: string;
  confirmationCode?: string;
  recipientSignedName?: string;
  gps?: { lat: number; lng: number; label?: string };
  notes?: string;
}

export async function recordProof(parcelId: string, actor: Actor, input: ProofInput) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  ensureDriverCanAct(parcel, actor);

  if (parcel.status === "LIVRE") throw ApiError.conflict("Ce colis est deja livre");
  if (parcel.status === "RETOURNE") throw ApiError.conflict("Ce colis a ete retourne");
  if (!DELIVERABLE_STATUSES.includes(parcel.status as ParcelStatus)) {
    throw ApiError.conflict("Le colis doit etre collecte avant d'enregistrer une preuve");
  }

  if (input.method === "SIGNATURE" && !input.signatureDataUrl) {
    throw ApiError.badRequest("La signature est obligatoire pour une preuve par signature");
  }
  if (input.method === "PHOTO" && !input.photoUrl && !input.photoDataUrl) {
    throw ApiError.badRequest("La photo est obligatoire pour une preuve par photo");
  }
  if (input.method === "CODE") {
    if (!input.confirmationCode) {
      throw ApiError.badRequest("Le code de confirmation est obligatoire");
    }
    if (
      input.confirmationCode !== parcel.confirmationCodeExpected &&
      actor.role !== "ADMIN"
    ) {
      throw ApiError.badRequest("Code de confirmation incorrect");
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const proof = await tx.proofOfDelivery.upsert({
      where: { parcelId },
      create: {
        parcelId,
        method: input.method,
        signatureDataUrl: input.signatureDataUrl,
        photoUrl: input.photoUrl,
        photoDataUrl: input.photoDataUrl,
        confirmationCode: input.confirmationCode,
        recipientSignedName: input.recipientSignedName,
        recordedById: actor.id,
        recordedByName: actor.fullName,
        gpsLat: input.gps?.lat,
        gpsLng: input.gps?.lng,
        gpsLabel: input.gps?.label,
        notes: input.notes,
      },
      update: {
        method: input.method,
        signatureDataUrl: input.signatureDataUrl,
        photoUrl: input.photoUrl,
        photoDataUrl: input.photoDataUrl,
        confirmationCode: input.confirmationCode,
        recipientSignedName: input.recipientSignedName,
        recordedById: actor.id,
        recordedByName: actor.fullName,
        gpsLat: input.gps?.lat,
        gpsLng: input.gps?.lng,
        gpsLabel: input.gps?.label,
        notes: input.notes,
      },
    });

    const updated = await tx.parcel.update({
      where: { id: parcelId },
      data: { status: "LIVRE", deliveredAt: new Date() },
      include: parcelInclude,
    });

    const event = await tx.statusEvent.create({
      data: {
        parcelId,
        status: "LIVRE",
        authorId: actor.id,
        authorName: actor.fullName,
        authorRole: actor.role,
        note: `Preuve de livraison enregistree (${input.method})`,
      },
    });

    return { proof, updated, event };
  });

  emitParcelStatus(parcelId, { parcelId, status: "LIVRE" });
  await notifyParcelStatus(result.updated, "LIVRE");

  return {
    proof: serializeProof(result.proof),
    parcel: serializeParcel(result.updated),
    event: serializeStatusEvent(result.event),
  };
}

export interface AttemptInput {
  reason: FailureReason;
  reasonDetail?: string;
  photoUrl?: string;
  photoDataUrl?: string;
  gps?: { lat: number; lng: number; label?: string };
}

export async function recordAttempt(parcelId: string, actor: Actor, input: AttemptInput) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  ensureDriverCanAct(parcel, actor);

  if (["LIVRE", "RETOURNE"].includes(parcel.status)) {
    throw ApiError.conflict("Ce colis est cloture");
  }

  const target: ParcelStatus =
    input.reason === "INJOIGNABLE" ? "DESTINATAIRE_INJOIGNABLE" : "ECHEC_LIVRAISON";

  const result = await prisma.$transaction(async (tx) => {
    const attempt = await tx.attemptProof.create({
      data: {
        parcelId,
        reason: input.reason,
        reasonDetail: input.reasonDetail ?? "",
        photoUrl: input.photoUrl,
        photoDataUrl: input.photoDataUrl,
        recordedByName: actor.fullName,
        gpsLat: input.gps?.lat,
        gpsLng: input.gps?.lng,
        gpsLabel: input.gps?.label,
      },
    });

    const updated = await tx.parcel.update({
      where: { id: parcelId },
      data: { status: target },
      include: parcelInclude,
    });

    const event = await tx.statusEvent.create({
      data: {
        parcelId,
        status: target,
        authorId: actor.id,
        authorName: actor.fullName,
        authorRole: actor.role,
        note: input.reasonDetail || `Motif : ${input.reason}`,
      },
    });

    return { attempt, updated, event };
  });

  emitParcelStatus(parcelId, { parcelId, status: target });
  await notifyParcelStatus(result.updated, target);

  return {
    attempt: {
      id: result.attempt.id,
      reason: result.attempt.reason,
      reasonDetail: result.attempt.reasonDetail,
      recordedAt: result.attempt.recordedAt,
    },
    parcel: serializeParcel(result.updated),
    event: serializeStatusEvent(result.event),
  };
}

export async function cancelParcel(parcelId: string) {
  const parcel = await prisma.parcel.findUnique({ where: { id: parcelId } });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  if (parcel.status !== "ENREGISTRE") {
    throw ApiError.conflict("Un colis ne peut etre annule que s'il n'a pas ete collecte");
  }
  await prisma.parcel.delete({ where: { id: parcelId } });
}
