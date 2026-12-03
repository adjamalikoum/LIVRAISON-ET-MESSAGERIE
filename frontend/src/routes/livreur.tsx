import { ThemeToggle } from "@/components/theme-toggle";
import { DEMO_MODE } from "@/lib/env";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bike,
  Camera,
  CheckCircle2,
  History,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  PenTool,
  Phone,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ParcelChat } from "@/components/parcel-chat";
import { SignaturePad } from "@/components/signature-pad";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import type { FailureReason, GeoLocation, Parcel, ProofMethod } from "@/lib/types";
import { compressImageFile, formatCurrency, formatDateTime } from "@/lib/utils";
import {
  ALLOWED_TRANSITIONS,
  FAILURE_REASON_LABELS,
  STATUS_META,
} from "@/lib/workflow";

export const Route = createFileRoute("/livreur")({
  head: () => ({
    meta: [{ title: "Espace Livreur — AS Livraison" }],
  }),
  component: DriverPage,
});

function captureGps(): Promise<GeoLocation> {
  return new Promise((resolve) => {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: "Position GPS vérifiée",
          }),
        () => resolve({ lat: 5.2981, lng: -3.9631, label: "Koumassi, Abidjan (GPS réseau)" }),
        { timeout: 2500 },
      );
    } else {
      resolve({ lat: 5.2981, lng: -3.9631, label: "Koumassi, Abidjan" });
    }
  });
}

function DriverPage() {
  const {
    state,
    currentUser,
    isOnline,
    quickLogin,
    logout,
    toggleSimulatedOffline,
    flushSyncQueue,
    transitionParcelStatus,
  } = useAppStore();

  const [tab, setTab] = useState<"courses" | "historique" | "messages">("courses");
  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [proofParcel, setProofParcel] = useState<Parcel | null>(null);
  const [failureParcel, setFailureParcel] = useState<Parcel | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Proof modal state
  const [proofMethod, setProofMethod] = useState<ProofMethod>("SIGNATURE");
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>();
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [confirmCode, setConfirmCode] = useState("");
  const [proofNotes, setProofNotes] = useState("");
  const [modalError, setModalError] = useState("");

  // Failure modal state
  const [failureType, setFailureType] = useState<"DESTINATAIRE_INJOIGNABLE" | "ECHEC_LIVRAISON">(
    "DESTINATAIRE_INJOIGNABLE",
  );
  const [failureReason, setFailureReason] = useState<FailureReason>("INJOIGNABLE");
  const [failureDetail, setFailureDetail] = useState("");
  const [failurePhoto, setFailurePhoto] = useState<string | undefined>();

  const driverUsers = state.users.filter((u) => u.role === "DRIVER" && u.status === "ACTIVE");

  const myParcels = useMemo(() => {
    if (!currentUser || currentUser.role !== "DRIVER") return [];
    return state.parcels.filter((p) => p.assignedDriverId === currentUser.id);
  }, [state.parcels, currentUser]);

  const activeParcels = myParcels.filter(
    (p) => p.status !== "LIVRE" && p.status !== "RETOURNE",
  );
  const completedParcels = myParcels.filter(
    (p) => p.status === "LIVRE" || p.status === "RETOURNE",
  );
  const deliveredCount = myParcels.filter((p) => p.status === "LIVRE").length;
  const earningsFcfa = deliveredCount * (currentUser?.commissionPerDeliveryFcfa ?? 750);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  if (!currentUser || currentUser.role !== "DRIVER") {
    return (
      <div className="min-h-dvh bg-background p-5">
        <div className="mx-auto max-w-md space-y-6 pt-10">
          <Logo />
          <div className="rounded-2xl border bg-card p-6 shadow-sm">
            <h1 className="font-display text-2xl font-bold">Application Livreur</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Connectez-vous avec votre compte livreur pour voir vos courses du jour, mettre à jour
              les statuts et enregistrer les preuves de livraison.
            </p>
            <div className="mt-5 space-y-2.5" hidden={!DEMO_MODE}>
              {driverUsers.map((drv) => (
                <button
                  key={drv.id}
                  type="button"
                  onClick={() => quickLogin(drv.id)}
                  className="flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors hover:border-primary hover:bg-accent/50"
                >
                  <div>
                    <p className="font-semibold">{drv.fullName}</p>
                    <p className="text-xs text-muted-foreground">{drv.vehicleInfo}</p>
                  </div>
                  <Bike className="size-5 text-primary" />
                </button>
              ))}
            </div>
            <div className="mt-5 flex gap-2">
              <Button asChild className="flex-1">
                <Link to="/connexion">Page de connexion</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/">Accueil</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const chatParcel =
    myParcels.find((p) => p.id === selectedParcelId) ?? activeParcels[0] ?? myParcels[0];

  const handleAdvanceStatus = (parcel: Parcel) => {
    const nextMap: Partial<Record<Parcel["status"], Parcel["status"]>> = {
      AFFECTE: "COLLECTE",
      COLLECTE: "EN_TRANSIT",
      EN_TRANSIT: "EN_COURS_LIVRAISON",
    };
    const next = nextMap[parcel.status];
    if (!next) return;
    const res = transitionParcelStatus(parcel.id, next);
    if (res.ok) {
      notify(
        res.queued
          ? `Hors ligne : "${STATUS_META[next].label}" mis en file de synchronisation.`
          : `Statut mis à jour : ${STATUS_META[next].label}`,
      );
    }
  };

  const handleProofFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string | undefined) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageFile(file)
      .then((data) => setter(data))
      .catch(() => setModalError("Photo illisible, réessayez."));
  };

  const submitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofParcel) return;
    setModalError("");

    if (proofMethod === "SIGNATURE" && !signatureDataUrl) {
      setModalError("Veuillez faire signer le destinataire sur l'écran.");
      return;
    }
    if (proofMethod === "PHOTO" && !photoDataUrl) {
      setModalError("Veuillez prendre ou joindre une photo de livraison.");
      return;
    }
    if (proofMethod === "CODE") {
      if (!confirmCode.trim()) {
        setModalError("Saisissez le code de confirmation.");
        return;
      }
      if (confirmCode.trim() !== proofParcel.confirmationCodeExpected) {
        setModalError(
          `Code invalide (code attendu pour la démo : ${proofParcel.confirmationCodeExpected}).`,
        );
        return;
      }
    }

    const gps = await captureGps();
    const res = transitionParcelStatus(proofParcel.id, "LIVRE", {
      note: proofNotes || `Preuve enregistrée (${proofMethod}).`,
      proof: {
        method: proofMethod,
        signatureDataUrl: proofMethod === "SIGNATURE" ? signatureDataUrl : undefined,
        photoDataUrl: proofMethod === "PHOTO" ? photoDataUrl : undefined,
        confirmationCode: proofMethod === "CODE" ? confirmCode.trim() : undefined,
        recipientSignedName: proofParcel.recipient.name,
        gps,
        notes: proofNotes,
      },
    });

    if (res.ok) {
      notify(
        res.queued
          ? "Livraison + preuve enregistrées hors ligne (synchronisation automatique au retour du réseau)."
          : "Colis marqué comme Livré avec preuve enregistrée.",
      );
      setProofParcel(null);
      setSignatureDataUrl(undefined);
      setPhotoDataUrl(undefined);
      setConfirmCode("");
      setProofNotes("");
    }
  };

  const submitFailure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!failureParcel) return;
    const gps = await captureGps();
    const res = transitionParcelStatus(failureParcel.id, failureType, {
      failure: {
        reason: failureReason,
        detail: failureDetail.trim() || FAILURE_REASON_LABELS[failureReason],
        photoDataUrl: failurePhoto,
        gps,
      },
    });
    if (res.ok) {
      notify(
        res.queued
          ? "Incident enregistré hors ligne."
          : `Statut mis à jour : ${STATUS_META[failureType].label}`,
      );
      setFailureParcel(null);
      setFailureDetail("");
      setFailurePhoto(undefined);
    }
  };

  return (
    <div className="min-h-dvh bg-background pb-24">
      <header className="sticky top-0 z-30 border-b bg-secondary text-secondary-foreground">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <p className="font-display text-base font-bold">{currentUser.fullName}</p>
            <p className="text-xs text-secondary-foreground/70">{currentUser.vehicleInfo}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle className="text-secondary-foreground hover:bg-secondary-foreground/10" />
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
                isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500 text-slate-950"
              }`}
              title="Basculer le mode hors ligne (scénario SC-06)"
            >
              {isOnline ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
              {isOnline ? "En ligne" : "Hors ligne"}
            </button>
            <Button
              variant="ghost"
              size="icon"
              onClick={logout}
              className="text-secondary-foreground hover:bg-secondary-foreground/10"
              aria-label="Déconnexion"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="mx-auto mt-3 max-w-2xl px-4">
          <div className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-sm">
            {toast}
          </div>
        </div>
      )}

      {state.syncQueue.length > 0 && isOnline && (
        <div className="mx-auto mt-3 max-w-2xl px-4">
          <Button onClick={flushSyncQueue} className="w-full">
            <RefreshCw className="size-4" /> Synchroniser {state.syncQueue.length} action(s) en
            attente
          </Button>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 py-5">
        {tab === "courses" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="font-display text-xl font-bold">
                Mes courses du jour ({activeParcels.length})
              </h1>
              <Link to="/" className="text-xs text-primary underline">
                Accueil
              </Link>
            </div>

            {activeParcels.length === 0 ? (
              <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
                Aucune course active pour le moment.
              </div>
            ) : (
              activeParcels.map((parcel) => {
                const allowed = ALLOWED_TRANSITIONS[parcel.status];
                const canCollect = allowed.includes("COLLECTE");
                const canTransit = allowed.includes("EN_TRANSIT");
                const canDeliverStep = allowed.includes("EN_COURS_LIVRAISON");
                const canDeliverProof = allowed.includes("LIVRE");

                return (
                  <article key={parcel.id} className="rounded-2xl border bg-card p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-muted-foreground">
                          {parcel.trackingCode}
                        </span>
                        <h2 className="mt-0.5 text-lg font-bold">{parcel.recipient.name}</h2>
                      </div>
                      <StatusBadge status={parcel.status} short />
                    </div>

                    <div className="mt-3 space-y-1.5 text-sm">
                      <p className="flex items-start gap-2 text-foreground">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                        <span>
                          <strong>{parcel.recipient.commune}</strong> — {parcel.recipient.address}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Expéditeur : {parcel.sender.name} ({parcel.sender.commune})
                      </p>
                      {parcel.remarks && (
                        <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                          Note : {parcel.remarks}
                        </p>
                      )}
                      {!parcel.isPaid && (
                        <p className="text-xs font-semibold text-primary">
                          À encaisser : {formatCurrency(parcel.priceFcfa)}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button asChild variant="outline" size="lg" className="flex-1">
                        <a href={`tel:${parcel.recipient.phone.replace(/\s+/g, "")}`}>
                          <Phone className="size-4" /> Appeler
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => {
                          setSelectedParcelId(parcel.id);
                          setTab("messages");
                        }}
                      >
                        <MessageCircle className="size-4" /> Chat
                      </Button>
                    </div>

                    <div className="mt-3 grid gap-2">
                      {(canCollect || canTransit || canDeliverStep) && (
                        <Button
                          type="button"
                          size="lg"
                          className="h-12 w-full text-base"
                          onClick={() => handleAdvanceStatus(parcel)}
                        >
                          <Navigation className="size-5" />
                          {canCollect && "Confirmer la collecte"}
                          {canTransit && "Passer en transit"}
                          {canDeliverStep &&
                            (parcel.status === "EN_TRANSIT"
                              ? "Démarrer la livraison"
                              : "Reprendre la livraison")}
                        </Button>
                      )}

                      {canDeliverProof && (
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            size="lg"
                            className="h-12 bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={() => {
                              setProofParcel(parcel);
                              setModalError("");
                            }}
                          >
                            <CheckCircle2 className="size-5" /> Livrer (preuve)
                          </Button>
                          <Button
                            type="button"
                            size="lg"
                            variant="destructive"
                            className="h-12"
                            onClick={() => {
                              setFailureParcel(parcel);
                              setFailureType("DESTINATAIRE_INJOIGNABLE");
                              setFailureReason("INJOIGNABLE");
                            }}
                          >
                            <AlertTriangle className="size-5" /> Incident
                          </Button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {tab === "historique" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-xs text-muted-foreground">Colis livrés</p>
                <p className="mt-1 font-display text-2xl font-bold">{deliveredCount}</p>
              </div>
              <div className="rounded-2xl border bg-card p-4">
                <p className="text-xs text-muted-foreground">Gains estimés</p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">
                  {formatCurrency(earningsFcfa)}
                </p>
              </div>
            </div>

            <h2 className="font-display text-lg font-bold">Historique des courses (BF-AF-05)</h2>
            {completedParcels.length === 0 ? (
              <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
                Aucune course terminée pour le moment.
              </p>
            ) : (
              completedParcels.map((p) => (
                <div key={p.id} className="rounded-2xl border bg-card p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-muted-foreground">{p.trackingCode}</span>
                    <StatusBadge status={p.status} short />
                  </div>
                  <p className="mt-1 font-semibold">
                    {p.recipient.name} · {p.recipient.commune}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(p.updatedAt)}</p>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "messages" && (
          <div className="space-y-4">
            <h1 className="font-display text-xl font-bold">Messagerie clients</h1>
            {myParcels.length === 0 ? (
              <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
                Aucune conversation associée à vos courses.
              </p>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {myParcels.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedParcelId(p.id)}
                      className={`shrink-0 rounded-xl border px-3 py-2 text-left text-xs ${
                        chatParcel?.id === p.id
                          ? "border-primary bg-accent text-accent-foreground"
                          : "bg-card"
                      }`}
                    >
                      <p className="font-mono font-semibold">{p.trackingCode}</p>
                      <p className="text-muted-foreground">{p.recipient.name}</p>
                    </button>
                  ))}
                </div>
                {chatParcel && <ParcelChat parcel={chatParcel} viewerRole="DRIVER" />}
              </>
            )}
          </div>
        )}
      </main>

      {/* Barre de navigation basse mobile (ergonomie livreur Section 8) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-2xl grid-cols-3">
          {[
            { id: "courses" as const, label: "Courses", icon: Bike, count: activeParcels.length },
            { id: "messages" as const, label: "Messages", icon: MessageCircle },
            { id: "historique" as const, label: "Historique", icon: History },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-1 py-3 text-xs font-medium ${
                tab === item.id ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <div className="relative">
                <item.icon className="size-5" />
                {item.count !== undefined && item.count > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 grid size-4 place-items-center rounded-full bg-primary text-[11px] text-white">
                    {item.count}
                  </span>
                )}
              </div>
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Modale Preuve de livraison (BF-PR-01 & BF-PR-02) */}
      {proofParcel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={submitProof}
            className="w-full max-w-lg rounded-t-3xl bg-card p-6 shadow-elegant sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Preuve de livraison</h3>
                <p className="font-mono text-xs text-muted-foreground">
                  {proofParcel.trackingCode} · {proofParcel.recipient.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofParcel(null)}
                className="rounded-lg p-1.5 hover:bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { id: "SIGNATURE" as const, label: "Signature", icon: PenTool },
                { id: "PHOTO" as const, label: "Photo", icon: Camera },
                { id: "CODE" as const, label: "Code SMS", icon: KeyRound },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setProofMethod(m.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-medium ${
                    proofMethod === m.id
                      ? "border-primary bg-accent text-accent-foreground"
                      : "bg-background"
                  }`}
                >
                  <m.icon className="size-4" />
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              {proofMethod === "SIGNATURE" && <SignaturePad onChange={setSignatureDataUrl} />}

              {proofMethod === "PHOTO" && (
                <div className="space-y-3">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center hover:bg-muted/40">
                    <Camera className="size-8 text-primary" />
                    <span className="mt-2 text-sm font-medium">
                      Prendre ou choisir une photo du colis remis
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => handleProofFile(e, setPhotoDataUrl)}
                    />
                  </label>
                  {photoDataUrl && (
                    <img
                      src={photoDataUrl}
                      alt="Aperçu preuve"
                      className="h-40 w-full rounded-xl object-cover"
                    />
                  )}
                </div>
              )}

              {proofMethod === "CODE" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Code de confirmation du destinataire
                  </label>
                  <Input
                    value={confirmCode}
                    onChange={(e) => setConfirmCode(e.target.value)}
                    placeholder="4 chiffres (ex: 4829)"
                    className="font-mono text-lg"
                  />
                  <p className="text-xs text-muted-foreground">
                    Astuce démo : le code généré pour ce colis est{" "}
                    <strong className="font-mono">{proofParcel.confirmationCodeExpected}</strong>
                  </p>
                </div>
              )}
            </div>

            <div className="mt-3">
              <Input
                value={proofNotes}
                onChange={(e) => setProofNotes(e.target.value)}
                placeholder="Remarque optionnelle (ex: remis à l'accueil)"
              />
            </div>

            {modalError && <p className="mt-2 text-xs text-destructive">{modalError}</p>}

            <Button
              type="submit"
              size="lg"
              className="mt-4 h-12 w-full bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Valider la livraison + GPS
            </Button>
          </form>
        </div>
      )}

      {/* Modale Incident / Échec (BF-SU-03 & BF-PR-05) */}
      {failureParcel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={submitFailure}
            className="w-full max-w-lg rounded-t-3xl bg-card p-6 shadow-elegant sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Signaler un incident</h3>
              <button
                type="button"
                onClick={() => setFailureParcel(null)}
                className="rounded-lg p-1.5 hover:bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setFailureType("DESTINATAIRE_INJOIGNABLE");
                  setFailureReason("INJOIGNABLE");
                }}
                className={`rounded-xl border p-3 text-xs font-semibold ${
                  failureType === "DESTINATAIRE_INJOIGNABLE"
                    ? "border-orange-500 bg-orange-50 text-orange-900"
                    : ""
                }`}
              >
                Destinataire injoignable
              </button>
              <button
                type="button"
                onClick={() => {
                  setFailureType("ECHEC_LIVRAISON");
                  setFailureReason("ABSENT");
                }}
                className={`rounded-xl border p-3 text-xs font-semibold ${
                  failureType === "ECHEC_LIVRAISON"
                    ? "border-red-500 bg-red-50 text-red-900"
                    : ""
                }`}
              >
                Échec de livraison
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium">Motif</label>
                <select
                  value={failureReason}
                  onChange={(e) => setFailureReason(e.target.value as FailureReason)}
                  className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                >
                  {Object.entries(FAILURE_REASON_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium">Détails constatés</label>
                <Input
                  value={failureDetail}
                  onChange={(e) => setFailureDetail(e.target.value)}
                  placeholder="Ex: 3 appels sans réponse devant le portail"
                />
              </div>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground hover:bg-muted/40">
                <Camera className="size-4" />
                {failurePhoto ? "Photo jointe (changer)" : "Photo du lieu (preuve de tentative BF-PR-05)"}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleProofFile(e, setFailurePhoto)}
                />
              </label>
            </div>

            <Button type="submit" variant="destructive" size="lg" className="mt-4 h-12 w-full">
              Enregistrer le motif
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
