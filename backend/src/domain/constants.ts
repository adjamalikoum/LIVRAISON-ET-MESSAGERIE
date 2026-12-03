export const ROLES = ["ADMIN", "OPERATOR", "DRIVER", "CLIENT"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "PENDING", "SUSPENDED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const CLIENT_TYPES = ["PARTICULIER", "ECOMMERCE", "ENTREPRISE"] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const DRIVER_CONTRACT_TYPES = ["SALARIE", "INDEPENDANT"] as const;
export type DriverContractType = (typeof DRIVER_CONTRACT_TYPES)[number];

export const PARCEL_STATUSES = [
  "ENREGISTRE",
  "AFFECTE",
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
  "LIVRE",
  "DESTINATAIRE_INJOIGNABLE",
  "ECHEC_LIVRAISON",
  "RETOURNE",
] as const;
export type ParcelStatus = (typeof PARCEL_STATUSES)[number];

export const NOMINAL_STEPS: ParcelStatus[] = [
  "ENREGISTRE",
  "AFFECTE",
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
  "LIVRE",
];

export const PARCEL_TYPES = ["COLIS", "DOCUMENT"] as const;
export type ParcelType = (typeof PARCEL_TYPES)[number];

export const DELIVERY_SPEEDS = ["STANDARD", "EXPRESS"] as const;
export type DeliverySpeed = (typeof DELIVERY_SPEEDS)[number];

export const ZONES = ["ZONE_1", "ZONE_2", "ZONE_3"] as const;
export type ZoneId = (typeof ZONES)[number];

export const PAYMENT_METHODS = [
  "A_EXPEDITION",
  "A_LA_LIVRAISON",
  "FACTURE_MENSUELLE",
  "MOBILE_MONEY",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const FAILURE_REASONS = [
  "ABSENT",
  "ADRESSE_INTROUVABLE",
  "REFUS",
  "INJOIGNABLE",
  "AUTRE",
] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

export const PROOF_METHODS = ["SIGNATURE", "PHOTO", "CODE"] as const;
export type ProofMethod = (typeof PROOF_METHODS)[number];

export const NOTIFICATION_CHANNELS = ["SMS", "WHATSAPP"] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/**
 * Transitions autorisees du cycle de vie d'un colis (Annexe A).
 * L'administrateur peut forcer une transition avec l'option `force`.
 */
export const STATUS_TRANSITIONS: Record<ParcelStatus, ParcelStatus[]> = {
  ENREGISTRE: ["AFFECTE"],
  AFFECTE: ["COLLECTE", "ENREGISTRE"],
  COLLECTE: ["EN_TRANSIT", "EN_COURS_LIVRAISON", "ECHEC_LIVRAISON", "DESTINATAIRE_INJOIGNABLE"],
  EN_TRANSIT: ["EN_COURS_LIVRAISON", "ECHEC_LIVRAISON", "DESTINATAIRE_INJOIGNABLE"],
  EN_COURS_LIVRAISON: ["LIVRE", "ECHEC_LIVRAISON", "DESTINATAIRE_INJOIGNABLE"],
  LIVRE: [],
  DESTINATAIRE_INJOIGNABLE: ["EN_COURS_LIVRAISON", "RETOURNE"],
  ECHEC_LIVRAISON: ["EN_COURS_LIVRAISON", "RETOURNE"],
  RETOURNE: [],
};

export const STATUS_LABELS: Record<ParcelStatus, string> = {
  ENREGISTRE: "Enregistre",
  AFFECTE: "Affecte a un livreur",
  COLLECTE: "Collecte",
  EN_TRANSIT: "En transit",
  EN_COURS_LIVRAISON: "En cours de livraison",
  LIVRE: "Livre",
  DESTINATAIRE_INJOIGNABLE: "Destinataire injoignable",
  ECHEC_LIVRAISON: "Echec de livraison",
  RETOURNE: "Retourne a l'expediteur",
};

/** Statuts qui declenchent une notification automatique au destinataire. */
export const NOTIFIABLE_STATUSES: ParcelStatus[] = [
  "EN_COURS_LIVRAISON",
  "LIVRE",
  "DESTINATAIRE_INJOIGNABLE",
  "ECHEC_LIVRAISON",
];

export const ACTIVE_LOAD_STATUSES: ParcelStatus[] = [
  "AFFECTE",
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
];
