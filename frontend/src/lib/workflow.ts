import type {
  DeliverySpeed,
  FailureReason,
  ParcelStatus,
  PaymentMethod,
  PricingRule,
  ZoneId,
} from "./types";

export const NOMINAL_STEPS: ParcelStatus[] = [
  "ENREGISTRE",
  "AFFECTE",
  "COLLECTE",
  "EN_TRANSIT",
  "EN_COURS_LIVRAISON",
  "LIVRE",
];

export const STATUS_META: Record<
  ParcelStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
    actor: string;
    badgeClass: string;
  }
> = {
  ENREGISTRE: {
    label: "Enregistré",
    shortLabel: "Enregistré",
    description: "Colis créé, en attente d'affectation.",
    actor: "Opérateur",
    badgeClass: "bg-slate-100 text-slate-800 border-slate-200",
  },
  AFFECTE: {
    label: "Affecté à un livreur",
    shortLabel: "Affecté",
    description: "Colis attribué à un livreur.",
    actor: "Opérateur",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  COLLECTE: {
    label: "Collecté",
    shortLabel: "Collecté",
    description: "Colis pris en charge par le livreur.",
    actor: "Livreur",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  EN_TRANSIT: {
    label: "En transit",
    shortLabel: "En transit",
    description: "Colis en cours d'acheminement.",
    actor: "Livreur",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  EN_COURS_LIVRAISON: {
    label: "En cours de livraison",
    shortLabel: "En livraison",
    description: "Livreur en route vers le destinataire.",
    actor: "Livreur",
    badgeClass: "bg-primary/15 text-primary border-primary/30",
  },
  LIVRE: {
    label: "Livré",
    shortLabel: "Livré",
    description: "Colis remis avec preuve de livraison.",
    actor: "Livreur",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  DESTINATAIRE_INJOIGNABLE: {
    label: "Destinataire injoignable",
    shortLabel: "Injoignable",
    description: "Aucun contact possible avec le destinataire.",
    actor: "Livreur",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
  },
  ECHEC_LIVRAISON: {
    label: "Échec de livraison",
    shortLabel: "Échec",
    description: "Livraison non réalisée (absent, adresse introuvable, refus, autre).",
    actor: "Livreur",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  RETOURNE: {
    label: "Retourné à l'expéditeur",
    shortLabel: "Retourné",
    description: "Colis renvoyé à son point de départ.",
    actor: "Opérateur / Livreur",
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-300",
  },
};

// Transitions conformes à l'Annexe A du Cahier des Charges
export const ALLOWED_TRANSITIONS: Record<ParcelStatus, ParcelStatus[]> = {
  ENREGISTRE: ["AFFECTE"],
  AFFECTE: ["COLLECTE"],
  COLLECTE: ["EN_TRANSIT"],
  EN_TRANSIT: ["EN_COURS_LIVRAISON"],
  EN_COURS_LIVRAISON: ["LIVRE", "DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON"],
  LIVRE: [],
  DESTINATAIRE_INJOIGNABLE: ["EN_COURS_LIVRAISON", "RETOURNE"],
  ECHEC_LIVRAISON: ["EN_COURS_LIVRAISON", "RETOURNE"],
  RETOURNE: [],
};

export function canTransition(from: ParcelStatus, to: ParcelStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function isConversationClosed(status: ParcelStatus): boolean {
  return status === "LIVRE" || status === "RETOURNE";
}

export function isActiveDelivery(status: ParcelStatus): boolean {
  return status !== "LIVRE" && status !== "RETOURNE";
}

export const FAILURE_REASON_LABELS: Record<FailureReason, string> = {
  ABSENT: "Destinataire absent",
  ADRESSE_INTROUVABLE: "Adresse introuvable",
  REFUS: "Refus du colis par le destinataire",
  INJOIGNABLE: "Téléphone injoignable / ne répond pas",
  AUTRE: "Autre motif",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  A_EXPEDITION: "À l'expédition (espèces)",
  A_LA_LIVRAISON: "À la livraison (espèces)",
  FACTURE_MENSUELLE: "Facture mensuelle (pro)",
  MOBILE_MONEY: "Mobile Money (à la remise)",
};

export function calculateTariff(
  zone: ZoneId,
  weightKg: number,
  speed: DeliverySpeed,
  rules: PricingRule[],
): number {
  const rule = rules.find((r) => r.zone === zone) ?? rules[0];
  if (!rule) return 1500;
  const billableExtraKg = Math.max(0, Math.ceil(weightKg) - 1);
  const weightFee = billableExtraKg * rule.perKgFcfa;
  const expressFee = speed === "EXPRESS" ? rule.expressSurchargeFcfa : 0;
  return rule.baseFcfa + weightFee + expressFee;
}

const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/**
 * BF-EN-03 : Génère un numéro de suivi unique et non prédictible.
 */
export function generateTrackingCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = `ASL-${randomChars(4)}-${randomChars(4)}`;
    if (!existingCodes.has(candidate)) return candidate;
  }
  return `ASL-${randomChars(4)}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function generateAccessToken(): string {
  return `tk_${randomChars(10).toLowerCase()}`;
}

export function generateConfirmationCode(): string {
  const digits = "0123456789";
  const bytes = new Uint8Array(4);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => digits[b % 10]).join("");
}

export const PRESET_DRIVER_MESSAGES = [
  "Bonjour, je suis en route avec votre colis.",
  "Je suis à environ 10 minutes de votre adresse.",
  "Je suis arrivé devant le point de repère. Pouvez-vous me retrouver ?",
  "Pouvez-vous me préciser un point de repère proche de chez vous ?",
  "J'ai essayé de vous joindre par téléphone sans réponse.",
];
