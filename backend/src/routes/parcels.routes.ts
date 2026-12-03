import type { Prisma } from "@prisma/client";
import { Router } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import {
  DELIVERY_SPEEDS,
  FAILURE_REASONS,
  PARCEL_STATUSES,
  PARCEL_TYPES,
  PAYMENT_METHODS,
  PROOF_METHODS,
  ZONES,
} from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import {
  assignParcel,
  autoAssignParcel,
  cancelParcel,
  changeStatus,
  getParcelOrThrow,
  parcelInclude,
  recordAttempt,
  recordProof,
  assertParcelAccess,
} from "../services/parcelService";
import {
  serializeAttempt,
  serializeParcel,
  serializeProof,
  serializeStatusEvent,
} from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { getPagination, paginated, toStringParam } from "../utils/http";
import {
  generateAccessToken,
  generateConfirmationCode,
  generateTrackingCode,
} from "../utils/ids";
import { computePrice } from "../utils/pricing";

const router = Router();
router.use(authenticate);

const partySchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(6).max(30),
  secondaryPhone: z.string().max(30).optional(),
  address: z.string().min(2).max(255),
  commune: z.string().min(1).max(80),
});

const createParcelSchema = z.object({
  clientUserId: z.string().optional(),
  type: z.enum(PARCEL_TYPES),
  weightKg: z.number().positive().max(1000),
  sizeLabel: z.string().max(80).optional(),
  remarks: z.string().max(500).optional(),
  fragile: z.boolean().optional(),
  urgent: z.boolean().optional(),
  zone: z.enum(ZONES),
  speed: z.enum(DELIVERY_SPEEDS),
  paymentMethod: z.enum(PAYMENT_METHODS),
  isPaid: z.boolean().optional(),
  sender: partySchema,
  recipient: partySchema,
  expectedEta: z.coerce.date().optional(),
  confirmationCodeExpected: z.string().max(20).optional(),
});

const listInclude = {
  assignedDriver: parcelInclude.assignedDriver,
} satisfies Prisma.ParcelInclude;

async function uniqueTrackingCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateTrackingCode();
    const exists = await prisma.parcel.findUnique({ where: { trackingCode: code } });
    if (!exists) return code;
  }
  throw ApiError.conflict("Impossible de generer un numero de suivi unique");
}

type ParcelCreateInput = z.infer<typeof createParcelSchema>;
type PricingMap = Map<string, Awaited<ReturnType<typeof prisma.pricingRule.findFirst>>>;

async function createParcelRecord(
  data: ParcelCreateInput,
  actor: { id: string; fullName: string; role: string },
  rules: PricingMap,
) {
  const rule = rules.get(data.zone);
  if (!rule) throw ApiError.badRequest(`Aucune grille tarifaire pour la zone ${data.zone}`);

  if (data.clientUserId) {
    const client = await prisma.user.findUnique({ where: { id: data.clientUserId } });
    if (!client || client.role !== "CLIENT") {
      throw ApiError.badRequest("Client expediteur introuvable");
    }
  }

  const trackingCode = await uniqueTrackingCode();
  const accessToken = generateAccessToken(trackingCode);
  const priceFcfa = computePrice(rule, data.weightKg, data.speed);

  return prisma.parcel.create({
    data: {
      trackingCode,
      accessToken,
      clientUserId: data.clientUserId,
      type: data.type,
      weightKg: data.weightKg,
      sizeLabel: data.sizeLabel ?? "",
      remarks: data.remarks ?? "",
      fragile: data.fragile ?? false,
      urgent: data.urgent ?? false,
      zone: data.zone,
      speed: data.speed,
      priceFcfa,
      paymentMethod: data.paymentMethod,
      isPaid: data.isPaid ?? false,
      senderName: data.sender.name,
      senderPhone: data.sender.phone,
      senderSecondaryPhone: data.sender.secondaryPhone,
      senderAddress: data.sender.address,
      senderCommune: data.sender.commune,
      recipientName: data.recipient.name,
      recipientPhone: data.recipient.phone,
      recipientSecondaryPhone: data.recipient.secondaryPhone,
      recipientAddress: data.recipient.address,
      recipientCommune: data.recipient.commune,
      status: "ENREGISTRE",
      expectedEta: data.expectedEta,
      confirmationCodeExpected: data.confirmationCodeExpected ?? generateConfirmationCode(),
      createdById: actor.id,
      statusEvents: {
        create: {
          status: "ENREGISTRE",
          authorId: actor.id,
          authorName: actor.fullName,
          authorRole: actor.role,
          note: "Colis enregistre",
        },
      },
    },
    include: parcelInclude,
  });
}

router.post(
  "/",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const data = createParcelSchema.parse(req.body);
    const rules = await prisma.pricingRule.findMany();
    const parcel = await createParcelRecord(
      data,
      req.user!,
      new Map(rules.map((rule) => [rule.zone, rule])),
    );
    res.status(201).json({ parcel: serializeParcel(parcel) });
  }),
);

router.post(
  "/bulk",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const data = z
      .object({ parcels: z.array(createParcelSchema).min(1).max(100) })
      .parse(req.body);
    const rules = await prisma.pricingRule.findMany();
    const ruleMap = new Map(rules.map((rule) => [rule.zone, rule]));

    const created: ReturnType<typeof serializeParcel>[] = [];
    const errors: Array<{ index: number; message: string }> = [];

    for (let index = 0; index < data.parcels.length; index += 1) {
      try {
        const parcel = await createParcelRecord(data.parcels[index], req.user!, ruleMap);
        created.push(serializeParcel(parcel));
      } catch (error) {
        errors.push({
          index,
          message: error instanceof Error ? error.message : "Erreur inconnue",
        });
      }
    }

    res.status(201).json({ created, errors, totalCreated: created.length });
  }),
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const pagination = getPagination(req, 20, 100);
    const status = toStringParam(req.query.status);
    const zone = toStringParam(req.query.zone);
    const speed = toStringParam(req.query.speed);
    const paymentMethod = toStringParam(req.query.paymentMethod);
    const driverId = toStringParam(req.query.driverId);
    const clientId = toStringParam(req.query.clientId);
    const search = toStringParam(req.query.q);
    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);

    const where: Prisma.ParcelWhereInput = {
      ...(status ? { status } : {}),
      ...(zone ? { zone } : {}),
      ...(speed ? { speed } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { trackingCode: { contains: search } },
              { recipientName: { contains: search } },
              { recipientPhone: { contains: search } },
              { senderName: { contains: search } },
              { senderPhone: { contains: search } },
            ],
          }
        : {}),
    };

    if (req.user!.role === "CLIENT") {
      where.clientUserId = req.user!.id;
    } else if (req.user!.role === "DRIVER") {
      where.assignedDriverId = req.user!.id;
    } else {
      if (driverId) where.assignedDriverId = driverId;
      if (clientId) where.clientUserId = clientId;
    }

    const [parcels, total] = await Promise.all([
      prisma.parcel.findMany({
        where,
        include: listInclude,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.parcel.count({ where }),
    ]);

    res.json(paginated(parcels.map(serializeParcel), total, pagination));
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);
    res.json({ parcel: serializeParcel(parcel) });
  }),
);

const partyPatchSchema = partySchema.partial();

const updateParcelSchema = z.object({
  clientUserId: z.string().nullable().optional(),
  type: z.enum(PARCEL_TYPES).optional(),
  weightKg: z.number().positive().max(1000).optional(),
  sizeLabel: z.string().max(80).optional(),
  remarks: z.string().max(500).optional(),
  fragile: z.boolean().optional(),
  urgent: z.boolean().optional(),
  zone: z.enum(ZONES).optional(),
  speed: z.enum(DELIVERY_SPEEDS).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  isPaid: z.boolean().optional(),
  sender: partyPatchSchema.optional(),
  recipient: partyPatchSchema.optional(),
  expectedEta: z.coerce.date().nullable().optional(),
});

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);

    if (req.user!.role === "DRIVER") {
      throw ApiError.forbidden("Un livreur ne peut pas modifier la fiche d'un colis");
    }
    if (req.user!.role === "CLIENT" && parcel.status !== "ENREGISTRE") {
      throw ApiError.forbidden("Un client ne peut modifier un colis qu'avant sa prise en charge");
    }
    if (!["ENREGISTRE", "AFFECTE"].includes(parcel.status)) {
      throw ApiError.conflict("Le colis a deja ete collecte : modification impossible");
    }

    const data = updateParcelSchema.parse(req.body);
    const update: Record<string, unknown> = {};

    if (data.clientUserId !== undefined) update.clientUserId = data.clientUserId;
    if (data.type) update.type = data.type;
    if (data.sizeLabel !== undefined) update.sizeLabel = data.sizeLabel;
    if (data.remarks !== undefined) update.remarks = data.remarks;
    if (data.fragile !== undefined) update.fragile = data.fragile;
    if (data.urgent !== undefined) update.urgent = data.urgent;
    if (data.paymentMethod) update.paymentMethod = data.paymentMethod;
    if (data.isPaid !== undefined) update.isPaid = data.isPaid;
    if (data.expectedEta !== undefined) update.expectedEta = data.expectedEta;
    if (data.sender) {
      if (data.sender.name !== undefined) update.senderName = data.sender.name;
      if (data.sender.phone !== undefined) update.senderPhone = data.sender.phone;
      if (data.sender.secondaryPhone !== undefined)
        update.senderSecondaryPhone = data.sender.secondaryPhone;
      if (data.sender.address !== undefined) update.senderAddress = data.sender.address;
      if (data.sender.commune !== undefined) update.senderCommune = data.sender.commune;
    }
    if (data.recipient) {
      if (data.recipient.name !== undefined) update.recipientName = data.recipient.name;
      if (data.recipient.phone !== undefined) update.recipientPhone = data.recipient.phone;
      if (data.recipient.secondaryPhone !== undefined)
        update.recipientSecondaryPhone = data.recipient.secondaryPhone;
      if (data.recipient.address !== undefined) update.recipientAddress = data.recipient.address;
      if (data.recipient.commune !== undefined) update.recipientCommune = data.recipient.commune;
    }

    const zone = data.zone ?? parcel.zone;
    const speed = data.speed ?? parcel.speed;
    const weightKg = data.weightKg ?? parcel.weightKg;

    if (data.zone || data.speed || data.weightKg) {
      const rule = await prisma.pricingRule.findUnique({ where: { zone } });
      if (!rule) throw ApiError.badRequest(`Aucune grille tarifaire pour la zone ${zone}`);
      update.zone = zone;
      update.speed = speed;
      update.weightKg = weightKg;
      update.priceFcfa = computePrice(rule, weightKg, speed as "STANDARD" | "EXPRESS");
    }

    const updated = await prisma.parcel.update({
      where: { id: parcel.id },
      data: update,
      include: parcelInclude,
    });

    res.json({ parcel: serializeParcel(updated) });
  }),
);

router.delete(
  "/:id",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    await cancelParcel(req.params.id);
    res.status(204).send();
  }),
);

const assignSchema = z.object({ driverId: z.string().min(1) });

router.post(
  "/:id/assign",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const { driverId } = assignSchema.parse(req.body);
    const parcel = await assignParcel(req.params.id, driverId, req.user!);
    res.json({ parcel });
  }),
);

router.post(
  "/:id/reassign",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const { driverId } = assignSchema.parse(req.body);
    const parcel = await assignParcel(req.params.id, driverId, req.user!, { reassign: true });
    res.json({ parcel });
  }),
);

router.post(
  "/:id/auto-assign",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const parcel = await autoAssignParcel(req.params.id, req.user!);
    res.json({ parcel });
  }),
);

const gpsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().max(120).optional(),
});

const statusSchema = z.object({
  status: z.enum(PARCEL_STATUSES),
  note: z.string().max(500).optional(),
  gps: gpsSchema.optional(),
  synced: z.boolean().optional(),
  timestamp: z.string().optional(),
  force: z.boolean().optional(),
  eventId: z.string().optional(),
});

router.post(
  "/:id/status",
  authorize("ADMIN", "OPERATOR", "DRIVER"),
  asyncHandler(async (req, res) => {
    const data = statusSchema.parse(req.body);
    const result = await changeStatus(req.params.id, data.status, req.user!, data);
    res.json(result);
  }),
);

const rescheduleSchema = z.object({
  expectedEta: z.coerce.date(),
  note: z.string().max(500).optional(),
});

router.post(
  "/:id/reschedule",
  authorize("ADMIN", "OPERATOR", "DRIVER"),
  asyncHandler(async (req, res) => {
    const data = rescheduleSchema.parse(req.body);
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);
    if (!["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON"].includes(parcel.status)) {
      throw ApiError.conflict("Seul un colis en echec ou injoignable peut etre reprogramme");
    }

    await prisma.parcel.update({
      where: { id: parcel.id },
      data: { expectedEta: data.expectedEta },
    });

    const result = await changeStatus(parcel.id, "EN_COURS_LIVRAISON", req.user!, {
      note: data.note ?? "Livraison reprogrammee",
      force: true,
    });

    res.json(result);
  }),
);

router.post(
  "/:id/return",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const note = z.object({ note: z.string().max(500).optional() }).parse(req.body).note;
    const result = await changeStatus(req.params.id, "RETOURNE", req.user!, {
      note: note ?? "Retour a l'expediteur",
      force: true,
    });
    res.json(result);
  }),
);

router.get(
  "/:id/history",
  asyncHandler(async (req, res) => {
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);
    res.json({
      trackingCode: parcel.trackingCode,
      status: parcel.status,
      events: (parcel.statusEvents ?? []).map(serializeStatusEvent),
      attempts: (parcel.attempts ?? []).map(serializeAttempt),
      proofs: (parcel.proofs ?? []).map(serializeProof),
    });
  }),
);

router.get(
  "/:id/label",
  asyncHandler(async (req, res) => {
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);

    const trackingUrl = `${env.PUBLIC_BASE_URL}/api/tracking/${parcel.trackingCode}`;
    const qrDataUrl = await QRCode.toDataURL(trackingUrl, {
      width: 320,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    });

    res.json({
      trackingCode: parcel.trackingCode,
      accessToken: parcel.accessToken,
      trackingUrl,
      qrDataUrl,
      recipient: {
        name: parcel.recipientName,
        phone: parcel.recipientPhone,
        address: parcel.recipientAddress,
        commune: parcel.recipientCommune,
      },
      sender: { name: parcel.senderName, commune: parcel.senderCommune },
      zone: parcel.zone,
      speed: parcel.speed,
    });
  }),
);

router.get(
  "/:id/proof",
  asyncHandler(async (req, res) => {
    const parcel = await getParcelOrThrow(req.params.id);
    assertParcelAccess(parcel, req.user!);
    if (!parcel.proofs || parcel.proofs.length === 0) {
      throw ApiError.notFound("Aucune preuve de livraison pour ce colis");
    }
    res.json({ proof: serializeProof(parcel.proofs[0]) });
  }),
);

const proofSchema = z.object({
  method: z.enum(PROOF_METHODS),
  signatureDataUrl: z.string().max(2_000_000).optional(),
  photoUrl: z.string().max(2048).optional(),
  photoDataUrl: z.string().max(8_000_000).optional(),
  confirmationCode: z.string().max(20).optional(),
  recipientSignedName: z.string().max(120).optional(),
  gps: gpsSchema.optional(),
  notes: z.string().max(500).optional(),
});

router.post(
  "/:id/proof",
  authorize("ADMIN", "OPERATOR", "DRIVER"),
  asyncHandler(async (req, res) => {
    const data = proofSchema.parse(req.body);
    const result = await recordProof(req.params.id, req.user!, data);
    res.status(201).json(result);
  }),
);

const attemptSchema = z.object({
  reason: z.enum(FAILURE_REASONS),
  reasonDetail: z.string().max(500).optional(),
  photoUrl: z.string().max(2048).optional(),
  photoDataUrl: z.string().max(8_000_000).optional(),
  gps: gpsSchema.optional(),
});

router.post(
  "/:id/attempt",
  authorize("ADMIN", "OPERATOR", "DRIVER"),
  asyncHandler(async (req, res) => {
    const data = attemptSchema.parse(req.body);
    const result = await recordAttempt(req.params.id, req.user!, data);
    res.status(201).json(result);
  }),
);

export default router;

