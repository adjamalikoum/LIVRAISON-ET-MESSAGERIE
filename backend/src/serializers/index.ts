import type {
  AttemptProof,
  ChatMessage,
  NotificationLog,
  Parcel,
  PricingRule,
  ProofOfDelivery,
  StatusEvent,
  User,
} from "@prisma/client";

type DriverSummary = Pick<
  User,
  "id" | "fullName" | "phone" | "zone" | "vehicleType" | "isOnline" | "rating"
>;

export type ParcelWithRelations = Parcel & {
  assignedDriver?: DriverSummary | null;
  statusEvents?: StatusEvent[];
  proofs?: ProofOfDelivery[];
  attempts?: AttemptProof[];
};

export function serializeUser(user: User) {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export function serializeParcel(parcel: ParcelWithRelations) {
  const {
    senderName,
    senderPhone,
    senderSecondaryPhone,
    senderAddress,
    senderCommune,
    recipientName,
    recipientPhone,
    recipientSecondaryPhone,
    recipientAddress,
    recipientCommune,
    assignedDriver,
    statusEvents,
    proofs,
    attempts,
    ...rest
  } = parcel;

  return {
    ...rest,
    sender: {
      name: senderName,
      phone: senderPhone,
      secondaryPhone: senderSecondaryPhone,
      address: senderAddress,
      commune: senderCommune,
    },
    recipient: {
      name: recipientName,
      phone: recipientPhone,
      secondaryPhone: recipientSecondaryPhone,
      address: recipientAddress,
      commune: recipientCommune,
    },
    assignedDriver: assignedDriver
      ? {
          id: assignedDriver.id,
          fullName: assignedDriver.fullName,
          phone: assignedDriver.phone,
          zone: assignedDriver.zone,
          vehicleType: assignedDriver.vehicleType,
          isOnline: assignedDriver.isOnline,
          rating: assignedDriver.rating,
        }
      : null,
    assignedDriverName: assignedDriver?.fullName ?? null,
    statusHistory: statusEvents?.map(serializeStatusEvent),
    proofs: proofs?.map(serializeProof),
    attempts: attempts?.map(serializeAttempt),
  };
}

export function serializeStatusEvent(event: StatusEvent) {
  return {
    id: event.id,
    status: event.status,
    timestamp: event.timestamp,
    authorId: event.authorId,
    authorName: event.authorName,
    authorRole: event.authorRole,
    note: event.note,
    synced: event.synced,
  };
}

export function serializeProof(proof: ProofOfDelivery) {
  return {
    id: proof.id,
    method: proof.method,
    signatureDataUrl: proof.signatureDataUrl,
    photoUrl: proof.photoUrl ?? proof.photoDataUrl,
    confirmationCode: proof.confirmationCode,
    recipientSignedName: proof.recipientSignedName,
    recordedAt: proof.recordedAt,
    recordedById: proof.recordedById,
    recordedByName: proof.recordedByName,
    gps:
      proof.gpsLat != null && proof.gpsLng != null
        ? { lat: proof.gpsLat, lng: proof.gpsLng, label: proof.gpsLabel ?? undefined }
        : null,
    notes: proof.notes,
  };
}

export function serializeAttempt(attempt: AttemptProof) {
  return {
    id: attempt.id,
    reason: attempt.reason,
    reasonDetail: attempt.reasonDetail,
    photoUrl: attempt.photoUrl ?? attempt.photoDataUrl,
    recordedAt: attempt.recordedAt,
    recordedByName: attempt.recordedByName,
    gps:
      attempt.gpsLat != null && attempt.gpsLng != null
        ? { lat: attempt.gpsLat, lng: attempt.gpsLng, label: attempt.gpsLabel ?? undefined }
        : null,
  };
}

export function serializeMessage(message: ChatMessage) {
  return {
    id: message.id,
    parcelId: message.parcelId,
    senderId: message.senderId,
    senderName: message.senderName,
    senderRole: message.senderRole,
    body: message.body,
    createdAt: message.createdAt,
    readAt: message.readAt,
  };
}

export function serializeNotification(notification: NotificationLog) {
  return {
    id: notification.id,
    parcelId: notification.parcelId,
    channel: notification.channel,
    recipientPhone: notification.recipientPhone,
    message: notification.message,
    status: notification.status,
    sentAt: notification.sentAt,
  };
}

export function serializePricing(rule: PricingRule) {
  return {
    id: rule.id,
    zone: rule.zone,
    label: rule.label,
    communes: rule.communes,
    standardDelay: rule.standardDelay,
    expressDelay: rule.expressDelay,
    baseFcfa: rule.baseFcfa,
    perKgFcfa: rule.perKgFcfa,
    expressSurchargeFcfa: rule.expressSurchargeFcfa,
    updatedAt: rule.updatedAt,
  };
}

/** Version publique (sans compte) : masque les informations personnelles sensibles. */
export function serializePublicTracking(parcel: ParcelWithRelations) {
  return {
    trackingCode: parcel.trackingCode,
    type: parcel.type,
    zone: parcel.zone,
    speed: parcel.speed,
    status: parcel.status,
    priceFcfa: parcel.priceFcfa,
    sender: { name: maskName(parcel.senderName), commune: parcel.senderCommune },
    recipient: {
      name: maskName(parcel.recipientName),
      commune: parcel.recipientCommune,
      phone: maskPhone(parcel.recipientPhone),
    },
    assignedDriverName: parcel.assignedDriver?.fullName ?? null,
    expectedEta: parcel.expectedEta,
    deliveredAt: parcel.deliveredAt,
    createdAt: parcel.createdAt,
    statusHistory: (parcel.statusEvents ?? []).map(serializeStatusEvent),
    proof: parcel.proofs && parcel.proofs.length > 0 ? serializeProof(parcel.proofs[0]) : null,
  };
}

function maskName(name: string): string {
  if (!name) return name;
  const parts = name.trim().split(/\s+/);
  return parts
    .map((part) => (part.length <= 2 ? part : `${part[0]}${"*".repeat(part.length - 2)}${part[part.length - 1]}`))
    .join(" ");
}

function maskPhone(phone: string): string {
  if (!phone) return phone;
  const visible = phone.slice(-2);
  return `${phone.slice(0, Math.max(0, phone.length - 4))}**${visible}`;
}
