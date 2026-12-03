import type { Parcel } from "@prisma/client";
import { prisma } from "../db/prisma";
import {
  NOTIFIABLE_STATUSES,
  type NotificationChannel,
  type ParcelStatus,
} from "../domain/constants";

export function buildStatusMessage(parcel: Parcel, status: ParcelStatus): string {
  switch (status) {
    case "EN_COURS_LIVRAISON":
      return `AS LIVRAISON : votre colis ${parcel.trackingCode} est en cours de livraison. Le livreur vous contactera au ${parcel.recipientPhone}.`;
    case "LIVRE":
      return `AS LIVRAISON : votre colis ${parcel.trackingCode} a ete livre. Merci de votre confiance.`;
    case "DESTINATAIRE_INJOIGNABLE":
      return `AS LIVRAISON : le livreur n'a pas pu vous joindre pour le colis ${parcel.trackingCode}. Merci de rappeler AS LIVRAISON.`;
    case "ECHEC_LIVRAISON":
      return `AS LIVRAISON : la livraison du colis ${parcel.trackingCode} a echoue. Le colis sera reprogramme ou retourne a l'expediteur.`;
    default:
      return `AS LIVRAISON : le statut du colis ${parcel.trackingCode} a ete mis a jour (${status}).`;
  }
}

export async function logNotification(
  parcel: Parcel | null,
  channel: NotificationChannel,
  recipientPhone: string,
  message: string,
) {
  return prisma.notificationLog.create({
    data: {
      parcelId: parcel?.id ?? null,
      channel,
      recipientPhone,
      message,
      status: "SENT",
    },
  });
}

/**
 * Journalise et "envoie" (simulation) une notification au destinataire.
 * En production, brancher ici un fournisseur SMS / WhatsApp Business.
 */
export async function notifyParcelStatus(
  parcel: Parcel,
  status: ParcelStatus,
  channel: NotificationChannel = "WHATSAPP",
) {
  if (!NOTIFIABLE_STATUSES.includes(status)) return null;
  const message = buildStatusMessage(parcel, status);
  try {
    return await logNotification(parcel, channel, parcel.recipientPhone, message);
  } catch (error) {
    console.error("[notifications] echec d'enregistrement :", error);
    return null;
  }
}
