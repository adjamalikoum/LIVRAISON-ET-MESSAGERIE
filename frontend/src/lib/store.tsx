import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createInitialSnapshot } from "./seed";
import { DEMO_MODE } from "./env";
import type {
  AppStateSnapshot,
  AttemptProof,
  ChatMessage,
  ClientType,
  DeliverySpeed,
  DriverContractType,
  FailureReason,
  GeoLocation,
  NotificationLog,
  Parcel,
  ParcelStatus,
  ParcelType,
  PartyInfo,
  PaymentMethod,
  PricingRule,
  ProofOfDelivery,
  SyncQueueItem,
  UserAccount,
  UserRole,
  ZoneId,
} from "./types";
import {
  calculateTariff,
  canTransition,
  generateAccessToken,
  generateConfirmationCode,
  generateTrackingCode,
  isConversationClosed,
  STATUS_META,
} from "./workflow";

const STORAGE_KEY = "as_livraison_state_v2";
const CHANNEL_NAME = "as_livraison_realtime_v2";

function loadSnapshot(): AppStateSnapshot {
  if (typeof window === "undefined") return createInitialSnapshot();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSnapshot();
    const parsed = JSON.parse(raw) as Partial<AppStateSnapshot>;
    const fallback = createInitialSnapshot();
    return {
      parcels: parsed.parcels ?? fallback.parcels,
      users: parsed.users ?? fallback.users,
      pricingRules: parsed.pricingRules ?? fallback.pricingRules,
      messages: parsed.messages ?? fallback.messages,
      syncQueue: parsed.syncQueue ?? [],
      currentUserId: parsed.currentUserId ?? null,
      simulatedOffline: parsed.simulatedOffline ?? false,
      driverPresenceByParcel: parsed.driverPresenceByParcel ?? fallback.driverPresenceByParcel,
    };
  } catch {
    return createInitialSnapshot();
  }
}

export interface CreateParcelInput {
  type: ParcelType;
  weightKg: number;
  sizeLabel: string;
  remarks: string;
  fragile: boolean;
  urgent: boolean;
  zone: ZoneId;
  speed: DeliverySpeed;
  paymentMethod: PaymentMethod;
  isPaid: boolean;
  sender: PartyInfo;
  recipient: PartyInfo;
  assignedDriverId?: string | null;
}

export interface RegisterDriverInput {
  fullName: string;
  username: string;
  password: string;
  phone: string;
  contractType: DriverContractType;
  vehicleInfo: string;
  zonePreference: ZoneId;
}

export interface RegisterClientInput {
  fullName: string;
  username: string;
  password: string;
  phone: string;
  clientType: ClientType;
  defaultAddress: string;
  defaultCommune: string;
}

interface AppContextValue {
  state: AppStateSnapshot;
  currentUser: UserAccount | null;
  isOnline: boolean;
  login: (username: string, password: string) => { ok: boolean; error?: string; user?: UserAccount };
  quickLogin: (userId: string) => void;
  logout: () => void;
  registerClient: (input: RegisterClientInput) => { ok: boolean; error?: string; user?: UserAccount };
  registerDriver: (input: RegisterDriverInput) => { ok: boolean; error?: string };
  approveDriver: (userId: string) => void;
  toggleUserSuspension: (userId: string) => void;
  toggleSimulatedOffline: () => void;
  flushSyncQueue: () => number;
  createParcel: (input: CreateParcelInput) => Parcel;
  importParcelsBatch: (rows: CreateParcelInput[]) => Parcel[];
  updateParcelBeforePickup: (
    parcelId: string,
    patch: Partial<
      Pick<
        Parcel,
        "remarks" | "fragile" | "urgent" | "weightKg" | "zone" | "speed" | "paymentMethod" | "recipient" | "sender"
      >
    >,
  ) => { ok: boolean; error?: string };
  cancelParcelBeforePickup: (parcelId: string) => { ok: boolean; error?: string };
  assignDriver: (parcelId: string, driverId: string) => void;
  autoAssignDriver: (parcelId: string) => { ok: boolean; driverName?: string; error?: string };
  transitionParcelStatus: (
    parcelId: string,
    nextStatus: ParcelStatus,
    options?: {
      note?: string;
      proof?: Omit<ProofOfDelivery, "id" | "recordedAt" | "recordedById" | "recordedByName">;
      failure?: { reason: FailureReason; detail: string; photoDataUrl?: string; gps?: GeoLocation };
    },
  ) => { ok: boolean; error?: string; queued?: boolean };
  reprogramParcel: (parcelId: string, note: string) => void;
  sendChatMessage: (
    parcelId: string,
    senderRole: "CLIENT" | "DRIVER",
    text: string,
    options?: { senderName?: string; photoDataUrl?: string },
  ) => { ok: boolean; error?: string };
  markConversationRead: (parcelId: string, viewerRole: "CLIENT" | "DRIVER") => void;
  updatePricingRule: (rule: PricingRule) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function buildAutoNotification(
  parcel: Parcel,
  nextStatus: ParcelStatus,
  now: string,
): NotificationLog | null {
  if (nextStatus === "EN_COURS_LIVRAISON") {
    return {
      id: makeId("notif"),
      channel: "WHATSAPP",
      recipientPhone: parcel.recipient.phone,
      message: `AS Livraison : votre colis ${parcel.trackingCode} est en cours de livraison${parcel.assignedDriverName ? ` par ${parcel.assignedDriverName}` : ""}.`,
      sentAt: now,
    };
  }
  if (nextStatus === "LIVRE") {
    return {
      id: makeId("notif"),
      channel: "SMS",
      recipientPhone: parcel.recipient.phone,
      message: `AS Livraison : votre colis ${parcel.trackingCode} a été livré avec preuve de remise.`,
      sentAt: now,
    };
  }
  if (nextStatus === "DESTINATAIRE_INJOIGNABLE" || nextStatus === "ECHEC_LIVRAISON") {
    return {
      id: makeId("notif"),
      channel: "SMS",
      recipientPhone: parcel.recipient.phone,
      message: `AS Livraison : incident sur votre colis ${parcel.trackingCode} (${STATUS_META[nextStatus].label}). Consultez votre lien de suivi.`,
      sentAt: now,
    };
  }
  return null;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppStateSnapshot>(loadSnapshot);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  const isOnline = browserOnline && !state.simulatedOffline;

  const persistAndBroadcast = useCallback((next: AppStateSnapshot) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: "STATE_SYNC", state: next });
      ch.close();
    } catch (err) {
      // Quota plein : on prévient l'utilisateur au lieu de perdre les données en silence
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("asl:storage-error", { detail: String(err) }));
      }
    }
  }, []);

  const updateState = useCallback(
    (updater: (prev: AppStateSnapshot) => AppStateSnapshot) => {
      setState((prev) => {
        const next = updater(prev);
        persistAndBroadcast(next);
        return next;
      });
    },
    [persistAndBroadcast],
  );

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(JSON.parse(e.newValue) as AppStateSnapshot);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("storage", onStorage);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev) => {
        if (ev.data?.type === "STATE_SYNC" && ev.data.state) {
          setState(ev.data.state as AppStateSnapshot);
        }
      };
    } catch {
      channel = null;
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("storage", onStorage);
      channel?.close();
    };
  }, []);

  const flushSyncQueue = useCallback(() => {
    let flushedCount = 0;
    updateState((prev) => {
      if (prev.syncQueue.length === 0) return prev;
      flushedCount = prev.syncQueue.length;
      const queuedIds = new Set(prev.syncQueue.map((q) => q.id));

      const parcels = prev.parcels.map((p) => ({
        ...p,
        history: p.history.map((h) => ({ ...h, synced: true })),
      }));

      const messages = prev.messages.map((m) =>
        m.deliveryState === "PENDING_OFFLINE" || queuedIds.has(m.id)
          ? { ...m, deliveryState: "DELIVERED" as const }
          : m,
      );

      return {
        ...prev,
        parcels,
        messages,
        syncQueue: [],
      };
    });
    return flushedCount;
  }, [updateState]);

  useEffect(() => {
    if (isOnline && state.syncQueue.length > 0) {
      const timer = window.setTimeout(() => {
        flushSyncQueue();
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline, state.syncQueue.length, flushSyncQueue]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );

  const login = useCallback(
    (username: string, password: string) => {
      const normalized = username.trim().toLowerCase();
      const user = state.users.find(
        (u) => u.username.toLowerCase() === normalized && u.password === password,
      );
      if (!user) {
        return { ok: false, error: "Identifiant ou mot de passe incorrect." };
      }
      if (user.status === "PENDING") {
        return {
          ok: false,
          error: "Votre compte livreur est en attente de validation par l'administrateur.",
        };
      }
      if (user.status === "SUSPENDED") {
        return { ok: false, error: "Ce compte a été désactivé par l'administrateur." };
      }
      updateState((prev) => ({ ...prev, currentUserId: user.id }));
      return { ok: true, user };
    },
    [state.users, updateState],
  );

  const quickLogin = useCallback(
    (userId: string) => {
      if (!DEMO_MODE) return;
      updateState((prev) => ({ ...prev, currentUserId: userId }));
    },
    [updateState],
  );

  const logout = useCallback(() => {
    updateState((prev) => ({ ...prev, currentUserId: null }));
  }, [updateState]);

  const registerClient = useCallback(
    (input: RegisterClientInput) => {
      const cleanUsername = input.username.trim().toLowerCase();
      if (!input.fullName.trim() || !cleanUsername || !input.password.trim() || !input.phone.trim()) {
        return { ok: false, error: "Tous les champs marqués * sont obligatoires." };
      }
      if (input.password.length < 8) {
        return { ok: false, error: "Le mot de passe doit contenir au moins 8 caractères." };
      }
      const exists = state.users.some((u) => u.username.toLowerCase() === cleanUsername);
      if (exists) {
        return { ok: false, error: "Cet identifiant est déjà utilisé. Choisissez-en un autre." };
      }
      const newClient: UserAccount = {
        id: makeId("usr-cli"),
        username: cleanUsername,
        password: input.password,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        role: "CLIENT",
        status: "ACTIVE",
        clientType: input.clientType,
        defaultAddress: input.defaultAddress.trim() || "Abidjan",
        defaultCommune: input.defaultCommune.trim() || "Koumassi",
        createdAt: new Date().toISOString(),
      };
      updateState((prev) => ({
        ...prev,
        users: [newClient, ...prev.users],
        currentUserId: newClient.id,
      }));
      return { ok: true, user: newClient };
    },
    [state.users, updateState],
  );

  const registerDriver = useCallback(
    (input: RegisterDriverInput) => {
      if (input.password.length < 8) {
        return { ok: false, error: "Le mot de passe doit contenir au moins 8 caractères." };
      }
      const exists = state.users.some(
        (u) => u.username.toLowerCase() === input.username.trim().toLowerCase(),
      );
      if (exists) {
        return { ok: false, error: "Cet identifiant est déjà utilisé." };
      }
      const newDriver: UserAccount = {
        id: makeId("usr-drv"),
        username: input.username.trim(),
        password: input.password,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        role: "DRIVER",
        status: "PENDING",
        contractType: input.contractType,
        vehicleInfo: input.vehicleInfo.trim(),
        zonePreference: input.zonePreference,
        commissionPerDeliveryFcfa: input.contractType === "INDEPENDANT" ? 1000 : 750,
        createdAt: new Date().toISOString(),
      };
      updateState((prev) => ({ ...prev, users: [newDriver, ...prev.users] }));
      return { ok: true };
    },
    [state.users, updateState],
  );

  const approveDriver = useCallback(
    (userId: string) => {
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, status: "ACTIVE" } : u)),
      }));
    },
    [updateState],
  );

  const toggleUserSuspension = useCallback(
    (userId: string) => {
      updateState((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== userId) return u;
          return { ...u, status: u.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED" };
        }),
      }));
    },
    [updateState],
  );

  const toggleSimulatedOffline = useCallback(() => {
    updateState((prev) => ({ ...prev, simulatedOffline: !prev.simulatedOffline }));
  }, [updateState]);

  const buildParcel = useCallback(
    (
      input: CreateParcelInput,
      existingCodes: Set<string>,
      users: UserAccount[],
      pricingRules: PricingRule[],
    ): Parcel => {
      const now = new Date().toISOString();
      const trackingCode = generateTrackingCode(existingCodes);
      existingCodes.add(trackingCode);

      const driver = input.assignedDriverId
        ? users.find((u) => u.id === input.assignedDriverId) ?? null
        : null;

      const actorName = currentUser?.fullName ?? "Serge Bamba";
      const actorId = currentUser?.id ?? "usr-op-1";
      const actorRole: UserRole = currentUser?.role ?? "OPERATOR";

      const history = [
        {
          id: makeId("ev"),
          status: "ENREGISTRE" as ParcelStatus,
          timestamp: now,
          authorId: actorId,
          authorName: actorName,
          authorRole: actorRole,
          note:
            actorRole === "CLIENT"
              ? "Demande d'envoi créée depuis l'espace client."
              : "Colis enregistré par l'opérateur.",
          synced: true,
        },
      ];

      if (driver) {
        history.push({
          id: makeId("ev"),
          status: "AFFECTE",
          timestamp: now,
          authorId: actorId,
          authorName: actorName,
          authorRole: actorRole,
          note: `Affecté à ${driver.fullName}.`,
          synced: true,
        });
      }

      return {
        id: makeId("pcl"),
        trackingCode,
        accessToken: generateAccessToken(),
        clientUserId: currentUser?.role === "CLIENT" ? currentUser.id : undefined,
        type: input.type,
        weightKg: input.weightKg,
        sizeLabel: input.sizeLabel,
        remarks: input.remarks,
        fragile: input.fragile,
        urgent: input.urgent,
        zone: input.zone,
        speed: input.speed,
        priceFcfa: calculateTariff(input.zone, input.weightKg, input.speed, pricingRules),
        paymentMethod: input.paymentMethod,
        isPaid: input.isPaid,
        sender: input.sender,
        recipient: input.recipient,
        status: driver ? "AFFECTE" : "ENREGISTRE",
        assignedDriverId: driver?.id ?? null,
        assignedDriverName: driver?.fullName ?? null,
        confirmationCodeExpected: generateConfirmationCode(),
        createdAt: now,
        updatedAt: now,
        history,
        attemptProofs: [],
        notifications: [],
      };
    },
    [currentUser],
  );

  const createParcel = useCallback(
    (input: CreateParcelInput) => {
      let created!: Parcel;
      updateState((prev) => {
        const codes = new Set(prev.parcels.map((p) => p.trackingCode));
        created = buildParcel(input, codes, prev.users, prev.pricingRules);
        return { ...prev, parcels: [created, ...prev.parcels] };
      });
      return created;
    },
    [buildParcel, updateState],
  );

  const importParcelsBatch = useCallback(
    (rows: CreateParcelInput[]) => {
      const createdList: Parcel[] = [];
      updateState((prev) => {
        const codes = new Set(prev.parcels.map((p) => p.trackingCode));
        for (const row of rows) {
          createdList.push(buildParcel(row, codes, prev.users, prev.pricingRules));
        }
        return { ...prev, parcels: [...createdList, ...prev.parcels] };
      });
      return createdList;
    },
    [buildParcel, updateState],
  );

  const updateParcelBeforePickup = useCallback(
    (
      parcelId: string,
      patch: Partial<
        Pick<
          Parcel,
          "remarks" | "fragile" | "urgent" | "weightKg" | "zone" | "speed" | "paymentMethod" | "recipient" | "sender"
        >
      >,
    ) => {
      const target = state.parcels.find((p) => p.id === parcelId);
      if (!target) return { ok: false, error: "Colis introuvable." };
      if (target.status !== "ENREGISTRE" && target.status !== "AFFECTE") {
        return {
          ok: false,
          error: "Modification impossible : le colis a déjà été collecté (BF-EN-06).",
        };
      }
      updateState((prev) => ({
        ...prev,
        parcels: prev.parcels.map((p) => {
          if (p.id !== parcelId) return p;
          const nextZone = patch.zone ?? p.zone;
          const nextWeight = patch.weightKg ?? p.weightKg;
          const nextSpeed = patch.speed ?? p.speed;
          return {
            ...p,
            ...patch,
            priceFcfa: calculateTariff(nextZone, nextWeight, nextSpeed, prev.pricingRules),
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
      return { ok: true };
    },
    [state.parcels, updateState],
  );

  const cancelParcelBeforePickup = useCallback(
    (parcelId: string) => {
      const target = state.parcels.find((p) => p.id === parcelId);
      if (!target) return { ok: false, error: "Colis introuvable." };
      if (target.status !== "ENREGISTRE" && target.status !== "AFFECTE") {
        return {
          ok: false,
          error: "Annulation impossible : le colis a déjà été collecté (BF-EN-06).",
        };
      }
      updateState((prev) => ({
        ...prev,
        parcels: prev.parcels.filter((p) => p.id !== parcelId),
      }));
      return { ok: true };
    },
    [state.parcels, updateState],
  );

  const assignDriver = useCallback(
    (parcelId: string, driverId: string) => {
      updateState((prev) => {
        const driver = prev.users.find((u) => u.id === driverId);
        if (!driver) return prev;
        const now = new Date().toISOString();
        const actor = prev.users.find((u) => u.id === prev.currentUserId);
        return {
          ...prev,
          parcels: prev.parcels.map((p) => {
            if (p.id !== parcelId) return p;
            const isReassign = Boolean(p.assignedDriverId);
            const nextStatus: ParcelStatus = p.status === "ENREGISTRE" ? "AFFECTE" : p.status;
            return {
              ...p,
              status: nextStatus,
              assignedDriverId: driver.id,
              assignedDriverName: driver.fullName,
              updatedAt: now,
              history: [
                ...p.history,
                {
                  id: makeId("ev"),
                  status: nextStatus,
                  timestamp: now,
                  authorId: actor?.id ?? "usr-op-1",
                  authorName: actor?.fullName ?? "Opérateur",
                  authorRole: actor?.role ?? "OPERATOR",
                  note: isReassign
                    ? `Réaffecté à ${driver.fullName} (historique conservé).`
                    : `Affecté à ${driver.fullName}.`,
                  synced: true,
                },
              ],
            };
          }),
        };
      });
    },
    [updateState],
  );

  // BF-AF-06 : Affectation automatique intelligente par zone et charge la plus faible
  const autoAssignDriver = useCallback(
    (parcelId: string) => {
      const parcel = state.parcels.find((p) => p.id === parcelId);
      if (!parcel) return { ok: false, error: "Colis introuvable." };
      const activeDrivers = state.users.filter((u) => u.role === "DRIVER" && u.status === "ACTIVE");
      if (activeDrivers.length === 0) {
        return { ok: false, error: "Aucun livreur actif disponible." };
      }

      const loadByDriver = new Map<string, number>();
      for (const d of activeDrivers) {
        const load = state.parcels.filter(
          (p) =>
            p.assignedDriverId === d.id &&
            p.status !== "LIVRE" &&
            p.status !== "RETOURNE",
        ).length;
        loadByDriver.set(d.id, load);
      }

      const sorted = [...activeDrivers].sort((a, b) => {
        const aZoneBonus = a.zonePreference === parcel.zone ? 0 : 1;
        const bZoneBonus = b.zonePreference === parcel.zone ? 0 : 1;
        if (aZoneBonus !== bZoneBonus) return aZoneBonus - bZoneBonus;
        return (loadByDriver.get(a.id) ?? 0) - (loadByDriver.get(b.id) ?? 0);
      });

      const chosen = sorted[0];
      assignDriver(parcel.id, chosen.id);
      return { ok: true, driverName: chosen.fullName };
    },
    [assignDriver, state.parcels, state.users],
  );

  const transitionParcelStatus = useCallback(
    (
      parcelId: string,
      nextStatus: ParcelStatus,
      options?: {
        note?: string;
        proof?: Omit<ProofOfDelivery, "id" | "recordedAt" | "recordedById" | "recordedByName">;
        failure?: { reason: FailureReason; detail: string; photoDataUrl?: string; gps?: GeoLocation };
      },
    ) => {
      const parcel = state.parcels.find((p) => p.id === parcelId);
      if (!parcel) return { ok: false, error: "Colis introuvable." };
      if (!canTransition(parcel.status, nextStatus)) {
        return {
          ok: false,
          error: `Transition non autorisée (${parcel.status} → ${nextStatus}).`,
        };
      }
      if (nextStatus === "LIVRE" && !options?.proof) {
        return {
          ok: false,
          error: "Une preuve de livraison (signature, photo ou code) est obligatoire (BF-PR-01).",
        };
      }
      if (
        (nextStatus === "ECHEC_LIVRAISON" || nextStatus === "DESTINATAIRE_INJOIGNABLE") &&
        !options?.failure?.reason
      ) {
        return { ok: false, error: "Veuillez indiquer le motif de l'échec." };
      }

      const now = new Date().toISOString();
      const actor = currentUser;
      const synced = isOnline;

      updateState((prev) => {
        const syncItems: SyncQueueItem[] = [...prev.syncQueue];
        if (!synced) {
          syncItems.push({
            id: makeId("sync"),
            actionType: nextStatus === "LIVRE" ? "DELIVERY_PROOF" : "STATUS_UPDATE",
            parcelId: parcel.id,
            trackingCode: parcel.trackingCode,
            summary: `${parcel.trackingCode} → ${nextStatus}`,
            createdAt: now,
            payload: { nextStatus, note: options?.note },
          });
        }

        const parcels = prev.parcels.map((p) => {
          if (p.id !== parcelId) return p;

          let proofOfDelivery = p.proofOfDelivery;
          if (nextStatus === "LIVRE" && options?.proof) {
            proofOfDelivery = {
              ...options.proof,
              id: makeId("pod"),
              recordedAt: now,
              recordedById: actor?.id ?? p.assignedDriverId ?? "usr-drv",
              recordedByName: actor?.fullName ?? p.assignedDriverName ?? "Livreur",
            };
          }

          let attemptProofs = p.attemptProofs;
          if (options?.failure) {
            const newAttempt: AttemptProof = {
              id: makeId("att"),
              reason: options.failure.reason,
              reasonDetail: options.failure.detail,
              photoDataUrl: options.failure.photoDataUrl,
              recordedAt: now,
              recordedByName: actor?.fullName ?? p.assignedDriverName ?? "Livreur",
              gps: options.failure.gps,
            };
            attemptProofs = [...p.attemptProofs, newAttempt];
          }

          const autoNotif = buildAutoNotification(p, nextStatus, now);

          return {
            ...p,
            status: nextStatus,
            updatedAt: now,
            isPaid: nextStatus === "LIVRE" ? true : p.isPaid,
            proofOfDelivery,
            attemptProofs,
            notifications: autoNotif ? [...p.notifications, autoNotif] : p.notifications,
            history: [
              ...p.history,
              {
                id: makeId("ev"),
                status: nextStatus,
                timestamp: now,
                authorId: actor?.id ?? "usr-drv",
                authorName: actor?.fullName ?? "Livreur",
                authorRole: actor?.role ?? "DRIVER",
                note: options?.note || options?.failure?.detail,
                synced,
              },
            ],
          };
        });

        return {
          ...prev,
          parcels,
          syncQueue: syncItems,
        };
      });

      return { ok: true, queued: !synced };
    },
    [currentUser, isOnline, state.parcels, updateState],
  );

  const reprogramParcel = useCallback(
    (parcelId: string, note: string) => {
      transitionParcelStatus(parcelId, "EN_COURS_LIVRAISON", {
        note: note || "Livraison reprogrammée par le dispatch.",
      });
    },
    [transitionParcelStatus],
  );

  const sendChatMessage = useCallback(
    (
      parcelId: string,
      senderRole: "CLIENT" | "DRIVER",
      text: string,
      options?: { senderName?: string; photoDataUrl?: string },
    ) => {
      const parcel = state.parcels.find((p) => p.id === parcelId);
      if (!parcel) return { ok: false, error: "Colis introuvable." };
      if (!parcel.assignedDriverId) {
        return {
          ok: false,
          error: "Aucun livreur n'est encore affecté à ce colis (règle 7.6.4).",
        };
      }
      if (isConversationClosed(parcel.status)) {
        return {
          ok: false,
          error: "La conversation est clôturée car le colis est livré ou retourné (7.6.4).",
        };
      }
      if (!text.trim() && !options?.photoDataUrl) {
        return { ok: false, error: "Message vide." };
      }

      const now = new Date().toISOString();
      const msgId = makeId("msg");
      const queuedOffline = !isOnline;

      const msg: ChatMessage = {
        id: msgId,
        parcelId: parcel.id,
        trackingCode: parcel.trackingCode,
        senderId:
          senderRole === "DRIVER"
            ? currentUser?.id ?? parcel.assignedDriverId
            : currentUser?.role === "CLIENT"
              ? currentUser.id
              : `client-${parcel.id}`,
        senderName:
          options?.senderName ??
          (senderRole === "DRIVER"
            ? currentUser?.fullName ?? parcel.assignedDriverName ?? "Livreur"
            : currentUser?.role === "CLIENT"
              ? currentUser.fullName
              : parcel.recipient.name),
        senderRole,
        text: text.trim(),
        photoDataUrl: options?.photoDataUrl,
        createdAt: now,
        deliveryState: queuedOffline ? "PENDING_OFFLINE" : "DELIVERED",
      };

      updateState((prev) => ({
        ...prev,
        messages: [...prev.messages, msg],
        syncQueue: queuedOffline
          ? [
              ...prev.syncQueue,
              {
                id: msgId,
                actionType: "CHAT_MESSAGE",
                parcelId: parcel.id,
                trackingCode: parcel.trackingCode,
                summary: `Message (${parcel.trackingCode})`,
                createdAt: now,
                payload: msg,
              },
            ]
          : prev.syncQueue,
      }));

      return { ok: true };
    },
    [currentUser, isOnline, state.parcels, updateState],
  );

  const markConversationRead = useCallback(
    (parcelId: string, viewerRole: "CLIENT" | "DRIVER") => {
      const hasUnread = state.messages.some(
        (m) =>
          m.parcelId === parcelId &&
          m.senderRole !== viewerRole &&
          m.deliveryState !== "READ" &&
          m.deliveryState !== "PENDING_OFFLINE",
      );
      if (!hasUnread) return;
      updateState((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.parcelId === parcelId &&
          m.senderRole !== viewerRole &&
          m.deliveryState !== "PENDING_OFFLINE"
            ? { ...m, deliveryState: "READ" }
            : m,
        ),
      }));
    },
    [state.messages, updateState],
  );

  const updatePricingRule = useCallback(
    (rule: PricingRule) => {
      updateState((prev) => ({
        ...prev,
        pricingRules: prev.pricingRules.map((r) => (r.zone === rule.zone ? rule : r)),
      }));
    },
    [updateState],
  );

  const resetDemoData = useCallback(() => {
    if (!DEMO_MODE) return;
    const fresh = createInitialSnapshot();
    persistAndBroadcast(fresh);
    setState(fresh);
  }, [persistAndBroadcast]);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      currentUser,
      isOnline,
      login,
      quickLogin,
      logout,
      registerClient,
      registerDriver,
      approveDriver,
      toggleUserSuspension,
      toggleSimulatedOffline,
      flushSyncQueue,
      createParcel,
      importParcelsBatch,
      updateParcelBeforePickup,
      cancelParcelBeforePickup,
      assignDriver,
      autoAssignDriver,
      transitionParcelStatus,
      reprogramParcel,
      sendChatMessage,
      markConversationRead,
      updatePricingRule,
      resetDemoData,
    }),
    [
      state,
      currentUser,
      isOnline,
      login,
      quickLogin,
      logout,
      registerClient,
      registerDriver,
      approveDriver,
      toggleUserSuspension,
      toggleSimulatedOffline,
      flushSyncQueue,
      createParcel,
      importParcelsBatch,
      updateParcelBeforePickup,
      cancelParcelBeforePickup,
      assignDriver,
      autoAssignDriver,
      transitionParcelStatus,
      reprogramParcel,
      sendChatMessage,
      markConversationRead,
      updatePricingRule,
      resetDemoData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppProvider");
  return ctx;
}
