export type UserRole = "ADMIN" | "OPERATOR" | "DRIVER" | "CLIENT";

export type ClientType = "PARTICULIER" | "ECOMMERCE" | "ENTREPRISE";

export type DriverAccountStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

export type DriverContractType = "SALARIE" | "INDEPENDANT";

export type ParcelStatus =
  | "ENREGISTRE"
  | "AFFECTE"
  | "COLLECTE"
  | "EN_TRANSIT"
  | "EN_COURS_LIVRAISON"
  | "LIVRE"
  | "DESTINATAIRE_INJOIGNABLE"
  | "ECHEC_LIVRAISON"
  | "RETOURNE";

export type ParcelType = "COLIS" | "DOCUMENT";

export type DeliverySpeed = "STANDARD" | "EXPRESS";

export type ZoneId = "ZONE_1" | "ZONE_2" | "ZONE_3";

export type PaymentMethod =
  | "A_EXPEDITION"
  | "A_LA_LIVRAISON"
  | "FACTURE_MENSUELLE"
  | "MOBILE_MONEY";

export type FailureReason =
  | "ABSENT"
  | "ADRESSE_INTROUVABLE"
  | "REFUS"
  | "INJOIGNABLE"
  | "AUTRE";

export type ProofMethod = "SIGNATURE" | "PHOTO" | "CODE";

export interface GeoLocation {
  lat: number;
  lng: number;
  label?: string;
}

export interface ProofOfDelivery {
  id: string;
  method: ProofMethod;
  signatureDataUrl?: string;
  photoDataUrl?: string;
  confirmationCode?: string;
  recipientSignedName?: string;
  recordedAt: string;
  recordedById: string;
  recordedByName: string;
  gps?: GeoLocation;
  notes?: string;
}

export interface AttemptProof {
  id: string;
  reason: FailureReason;
  reasonDetail: string;
  photoDataUrl?: string;
  recordedAt: string;
  recordedByName: string;
  gps?: GeoLocation;
}

export interface NotificationLog {
  id: string;
  channel: "SMS" | "WHATSAPP";
  recipientPhone: string;
  message: string;
  sentAt: string;
}

export interface StatusEvent {
  id: string;
  status: ParcelStatus;
  timestamp: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole | "SYSTEM";
  note?: string;
  synced: boolean;
}

export interface PartyInfo {
  name: string;
  phone: string;
  secondaryPhone?: string;
  address: string;
  commune: string;
}

export interface Parcel {
  id: string;
  trackingCode: string;
  accessToken: string;
  clientUserId?: string;
  type: ParcelType;
  weightKg: number;
  sizeLabel: string;
  remarks: string;
  fragile: boolean;
  urgent: boolean;
  zone: ZoneId;
  speed: DeliverySpeed;
  priceFcfa: number;
  paymentMethod: PaymentMethod;
  isPaid: boolean;
  sender: PartyInfo;
  recipient: PartyInfo;
  status: ParcelStatus;
  assignedDriverId: string | null;
  assignedDriverName: string | null;
  expectedEta?: string;
  confirmationCodeExpected: string;
  createdAt: string;
  updatedAt: string;
  cancelled?: boolean;
  history: StatusEvent[];
  proofOfDelivery?: ProofOfDelivery;
  attemptProofs: AttemptProof[];
  notifications: NotificationLog[];
}

export interface PricingRule {
  zone: ZoneId;
  label: string;
  communes: string;
  standardDelay: string;
  expressDelay: string;
  baseFcfa: number;
  perKgFcfa: number;
  expressSurchargeFcfa: number;
}

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  fullName: string;
  phone: string;
  role: UserRole;
  status: DriverAccountStatus;
  // Client fields
  clientType?: ClientType;
  defaultAddress?: string;
  defaultCommune?: string;
  // Driver fields
  contractType?: DriverContractType;
  vehicleInfo?: string;
  zonePreference?: ZoneId;
  commissionPerDeliveryFcfa?: number;
  createdAt: string;
}

export type MessageSenderRole = "CLIENT" | "DRIVER";

export type MessageDeliveryState = "PENDING_OFFLINE" | "SENT" | "DELIVERED" | "READ";

export interface ChatMessage {
  id: string;
  parcelId: string;
  trackingCode: string;
  senderId: string;
  senderName: string;
  senderRole: MessageSenderRole;
  text: string;
  photoDataUrl?: string;
  createdAt: string;
  deliveryState: MessageDeliveryState;
}

export type SyncActionType =
  | "STATUS_UPDATE"
  | "DELIVERY_PROOF"
  | "ATTEMPT_PROOF"
  | "CHAT_MESSAGE";

export interface SyncQueueItem {
  id: string;
  actionType: SyncActionType;
  parcelId: string;
  trackingCode: string;
  summary: string;
  createdAt: string;
  payload: unknown;
}

export interface AppStateSnapshot {
  parcels: Parcel[];
  users: UserAccount[];
  pricingRules: PricingRule[];
  messages: ChatMessage[];
  syncQueue: SyncQueueItem[];
  currentUserId: string | null;
  simulatedOffline: boolean;
  driverPresenceByParcel: Record<string, boolean>;
}
