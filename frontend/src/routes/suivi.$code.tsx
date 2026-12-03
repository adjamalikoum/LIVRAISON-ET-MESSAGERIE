import { ThemeToggle } from "@/components/theme-toggle";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Truck,
  Unlock,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ParcelChat } from "@/components/parcel-chat";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import { formatCurrency, formatDateTime, last4Digits } from "@/lib/utils";
import {
  FAILURE_REASON_LABELS,
  NOMINAL_STEPS,
  PAYMENT_METHOD_LABELS,
  STATUS_META,
} from "@/lib/workflow";

export const Route = createFileRoute("/suivi/$code")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" ? { token: search.token } : {},
  head: ({ params }) => ({
    meta: [{ title: `Suivi ${params.code} — AS Livraison` }],
  }),
  component: TrackingPage,
});

function TrackingPage() {
  const { code } = Route.useParams();
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const { state, currentUser } = useAppStore();

  const [searchInput, setSearchInput] = useState(code);
  const [phoneVerifyInput, setPhoneVerifyInput] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [unlockedManually, setUnlockedManually] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  const normalizedCode = code.trim().toUpperCase();
  const parcel = useMemo(
    () => state.parcels.find((p) => p.trackingCode.toUpperCase() === normalizedCode),
    [state.parcels, normalizedCode],
  );

  const expectedLast4 = parcel ? last4Digits(parcel.recipient.phone) : "";
  const isLoggedClientOwner = Boolean(
    parcel &&
      currentUser?.role === "CLIENT" &&
      (parcel.clientUserId === currentUser.id ||
        last4Digits(currentUser.phone) === expectedLast4),
  );
  const isChatUnlocked = Boolean(
    parcel &&
      ((token && token === parcel.accessToken) || unlockedManually || isLoggedClientOwner),
  );

  const handleUnlockChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parcel) return;
    if (Date.now() < lockedUntil) {
      setVerifyError("Trop de tentatives. Réessayez dans une minute.");
      return;
    }
    if (phoneVerifyInput.trim() === expectedLast4) {
      setUnlockedManually(true);
      setVerifyError("");
      setAttempts(0);
    } else {
      const next = attempts + 1;
      setAttempts(next);
      if (next >= 5) {
        setLockedUntil(Date.now() + 60_000);
        setAttempts(0);
        setVerifyError("Trop de tentatives. Réessayez dans une minute.");
      } else {
        setVerifyError(`Les 4 derniers chiffres ne correspondent pas (${5 - next} essai(s) restant(s)).`);
      }
    }
  };

  const currentNominalIdx = parcel ? NOMINAL_STEPS.indexOf(parcel.status) : -1;
  const isException =
    parcel &&
    (parcel.status === "DESTINATAIRE_INJOIGNABLE" ||
      parcel.status === "ECHEC_LIVRAISON" ||
      parcel.status === "RETOURNE");

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <Logo />
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <ThemeToggle />
            <form
              className="flex flex-1 items-center gap-2 sm:w-72"
              onSubmit={(e) => {
                e.preventDefault();
                const next = searchInput.trim().toUpperCase();
                if (next) {
                  setUnlockedManually(false);
                  navigate({ to: "/suivi/$code", params: { code: next } });
                }
              }}
            >
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="ASL-XXXX-XXXX"
                className="font-mono uppercase"
              />
              <Button type="submit" size="icon" aria-label="Rechercher">
                <Search className="size-4" />
              </Button>
            </form>
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link to="/client">Espace client</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="mb-6 flex items-center justify-between">
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft className="size-4" /> Accueil
            </Link>
          </Button>
          <span className="font-mono text-xs text-muted-foreground">Suivi sans compte (BF-SU-04)</span>
        </div>

        {!parcel ? (
          <div className="rounded-3xl border bg-card p-10 text-center shadow-sm">
            <Package className="mx-auto size-12 text-muted-foreground" />
            <h1 className="mt-4 font-display text-2xl font-bold">Colis introuvable</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Aucun colis ne correspond au numéro{" "}
              <span className="font-mono font-semibold text-foreground">{normalizedCode}</span>.
              Vérifiez le code saisi ou utilisez l'un des colis de démonstration :
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {["ASL-7K4Q-92XM", "ASL-3PR8-1VTA", "ASL-5TY6-8HQB", "ASL-4VBN-7QRT"].map(
                (sample) => (
                  <Button
                    key={sample}
                    variant="outline"
                    size="sm"
                    onClick={() => navigate({ to: "/suivi/$code", params: { code: sample } })}
                  >
                    {sample}
                  </Button>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-6">
              {/* Carte statut principal + itinéraire visuel */}
              <section className="rounded-3xl border bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold text-primary">
                      {parcel.trackingCode}
                    </p>
                    <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                      {STATUS_META[parcel.status].label}
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {STATUS_META[parcel.status].description}
                    </p>
                  </div>
                  <StatusBadge status={parcel.status} />
                </div>

                {/* Bandeau trajet */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-4 text-secondary-foreground">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-secondary-foreground/60">
                      Départ
                    </p>
                    <p className="font-semibold">{parcel.sender.commune}</p>
                    <p className="text-xs text-secondary-foreground/75">{parcel.sender.name}</p>
                  </div>
                  <div className="flex items-center gap-2 text-primary">
                    <span className="h-px w-8 bg-primary/50" />
                    <Truck className="size-5" />
                    <ArrowRight className="size-4" />
                    <span className="h-px w-8 bg-primary/50" />
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-secondary-foreground/60">
                      Destination
                    </p>
                    <p className="font-semibold">{parcel.recipient.commune}</p>
                    <p className="text-xs text-secondary-foreground/75">
                      {parcel.assignedDriverName ?? "Livreur en cours d'affectation"}
                    </p>
                  </div>
                </div>

                {/* Barre de progression des 6 étapes nominales */}
                <div className="mt-6">
                  <div className="grid grid-cols-6 gap-2">
                    {NOMINAL_STEPS.map((step, idx) => {
                      const reached =
                        parcel.status === "LIVRE"
                          ? true
                          : currentNominalIdx >= 0
                            ? idx <= currentNominalIdx
                            : idx <= 4;
                      return (
                        <div key={step} className="space-y-1.5">
                          <div
                            className={`h-2.5 rounded-full transition-colors ${
                              reached ? "bg-primary" : "bg-muted"
                            }`}
                          />
                          <p className="hidden text-[11px] font-medium leading-tight text-muted-foreground sm:block">
                            {STATUS_META[step].shortLabel}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {isException && (
                  <div className="mt-5 flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-orange-600" />
                    <div>
                      <p className="font-semibold">{STATUS_META[parcel.status].label}</p>
                      {parcel.attemptProofs.length > 0 && (
                        <p className="mt-1 text-xs">
                          Motif :{" "}
                          {
                            FAILURE_REASON_LABELS[
                              parcel.attemptProofs[parcel.attemptProofs.length - 1].reason
                            ]
                          }{" "}
                          — {parcel.attemptProofs[parcel.attemptProofs.length - 1].reasonDetail}
                        </p>
                      )}
                      {parcel.status !== "RETOURNE" && (
                        <p className="mt-1 text-xs">
                          Écrivez au livreur ci-contre pour convenir d'un nouveau passage.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-6 grid gap-3 rounded-2xl bg-muted/50 p-4 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Type & poids</p>
                    <p className="mt-0.5 font-medium">
                      {parcel.type} · {parcel.weightKg} kg
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Livreur affecté</p>
                    <p className="mt-0.5 flex items-center gap-1 font-medium">
                      <MapPin className="size-3.5 text-primary" />{" "}
                      {parcel.assignedDriverName ?? "En attente"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Montant ({parcel.speed})</p>
                    <p className="mt-0.5 font-medium">
                      {formatCurrency(parcel.priceFcfa)} ·{" "}
                      {parcel.isPaid ? "Réglé" : PAYMENT_METHOD_LABELS[parcel.paymentMethod]}
                    </p>
                  </div>
                </div>
              </section>

              {/* Preuve de livraison (BF-PR-03) */}
              {parcel.proofOfDelivery && (
                <section className="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-emerald-950">
                      <ShieldCheck className="size-5 text-emerald-600" /> Preuve de livraison
                    </h2>
                    <span className="text-xs text-emerald-800">
                      {formatDateTime(parcel.proofOfDelivery.recordedAt)}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {parcel.proofOfDelivery.signatureDataUrl && (
                      <div className="rounded-2xl border bg-white p-3">
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          Signature du destinataire
                        </p>
                        <img
                          src={parcel.proofOfDelivery.signatureDataUrl}
                          alt="Signature destinataire"
                          className="h-28 w-full object-contain"
                        />
                      </div>
                    )}
                    {parcel.proofOfDelivery.photoDataUrl && (
                      <div className="rounded-2xl border bg-white p-3">
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          Photo de remise
                        </p>
                        <img
                          src={parcel.proofOfDelivery.photoDataUrl}
                          alt="Photo preuve de livraison"
                          className="h-32 w-full rounded-xl object-cover"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5 text-xs text-emerald-950">
                      <p>
                        <span className="font-semibold">Méthode :</span>{" "}
                        {parcel.proofOfDelivery.method}
                      </p>
                      {parcel.proofOfDelivery.confirmationCode && (
                        <p>
                          <span className="font-semibold">Code validé :</span>{" "}
                          <span className="font-mono">{parcel.proofOfDelivery.confirmationCode}</span>
                        </p>
                      )}
                      <p>
                        <span className="font-semibold">Livré par :</span>{" "}
                        {parcel.proofOfDelivery.recordedByName}
                      </p>
                      {parcel.proofOfDelivery.gps && (
                        <p>
                          <span className="font-semibold">Position GPS :</span>{" "}
                          {parcel.proofOfDelivery.gps.label ??
                            `${parcel.proofOfDelivery.gps.lat.toFixed(4)}, ${parcel.proofOfDelivery.gps.lng.toFixed(4)}`}
                        </p>
                      )}
                      {parcel.proofOfDelivery.notes && <p>{parcel.proofOfDelivery.notes}</p>}
                    </div>
                  </div>
                </section>
              )}

              {/* Historique complet horodaté */}
              <section className="rounded-3xl border bg-card p-6 shadow-sm">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                  <Clock className="size-5 text-primary" /> Historique des étapes
                </h2>
                <ol className="mt-5 space-y-4">
                  {[...parcel.history].reverse().map((ev, index) => (
                    <li key={ev.id} className="flex gap-3">
                      <div className="flex flex-col items-center">
                        <CheckCircle2
                          className={`size-5 shrink-0 ${
                            index === 0 ? "text-primary" : "text-emerald-600"
                          }`}
                        />
                        {index < parcel.history.length - 1 && (
                          <div className="mt-1 h-full w-px bg-border" />
                        )}
                      </div>
                      <div className="pb-2">
                        <p className="text-sm font-semibold">{STATUS_META[ev.status].label}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(ev.timestamp)} · par {ev.authorName}
                        </p>
                        {ev.note && <p className="mt-1 text-xs text-foreground/80">{ev.note}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            {/* Messagerie & Notifications */}
            <aside className="space-y-4">
              <div className="rounded-3xl border bg-card p-5 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">Messagerie livreur</h2>
                  {isChatUnlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      <Unlock className="size-3" /> Vérifiée
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      <Lock className="size-3" /> Protégée
                    </span>
                  )}
                </div>

                {!isChatUnlocked ? (
                  <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Par confidentialité (7.6.4), confirmez les{" "}
                      <strong>4 derniers chiffres</strong> du téléphone destinataire ou
                      connectez-vous à votre espace client.
                    </p>
                    <form onSubmit={handleUnlockChat} className="space-y-3">
                      <Input
                        value={phoneVerifyInput}
                        onChange={(e) => setPhoneVerifyInput(e.target.value)}
                        maxLength={4}
                        placeholder="4 derniers chiffres (ex: 3321)"
                        className="font-mono"
                      />
                      {verifyError && <p className="text-xs text-destructive">{verifyError}</p>}
                      <Button type="submit" className="w-full">
                        Accéder à la conversation
                      </Button>
                    </form>
                    <div className="rounded-2xl bg-muted/60 p-3.5 text-xs text-muted-foreground">
                      <p>
                        <strong>Démo :</strong> les 4 derniers chiffres sont{" "}
                        <span className="font-mono font-semibold text-foreground">
                          {expectedLast4}
                        </span>
                        .
                      </p>
                      <button
                        type="button"
                        onClick={() => setUnlockedManually(true)}
                        className="mt-1.5 font-semibold text-primary underline"
                      >
                        Simuler l'ouverture depuis le lien SMS sécurisé
                      </button>
                    </div>
                  </div>
                ) : (
                  <ParcelChat parcel={parcel} viewerRole="CLIENT" />
                )}
              </div>

              {isChatUnlocked && (
                <div className="rounded-3xl border bg-card p-5 text-sm shadow-sm">
                  <p className="font-semibold">Détails destinataire</p>
                  <p className="mt-1 text-muted-foreground">{parcel.recipient.name}</p>
                  <p className="text-muted-foreground">
                    {parcel.recipient.address}, {parcel.recipient.commune}
                  </p>
                  {parcel.status !== "LIVRE" && (
                    <p className="mt-3 rounded-xl bg-accent p-3 text-xs text-accent-foreground">
                      Code de confirmation à communiquer au livreur si demandé :{" "}
                      <strong className="font-mono text-sm">{parcel.confirmationCodeExpected}</strong>
                    </p>
                  )}
                </div>
              )}

              {parcel.notifications.length > 0 && (
                <div className="rounded-3xl border bg-card p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold">
                    <Bell className="size-4 text-primary" /> Notifications envoyées (BF-SU-05)
                  </h3>
                  <div className="mt-3 space-y-2">
                    {parcel.notifications.map((n) => (
                      <div key={n.id} className="rounded-xl bg-muted/50 p-3 text-xs">
                        <p className="font-semibold">
                          {n.channel} · {formatDateTime(n.sentAt)}
                        </p>
                        <p className="mt-0.5 text-muted-foreground">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
