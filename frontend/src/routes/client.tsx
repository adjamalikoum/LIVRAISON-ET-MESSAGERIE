import { ThemeToggle } from "@/components/theme-toggle";
import { DEMO_MODE } from "@/lib/env";
import { cn } from "@/lib/utils";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ChevronLeft,
  LayoutDashboard,
  MessageCircle,
  Wallet,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LogOut,
  MapPin,
  Package,
  PackagePlus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { BarChart, DonutChart, HBar, KpiCard, Panel, ProgressBar, chart } from "@/components/charts";
import { lastDays } from "@/lib/analytics";
import { Logo } from "@/components/logo";
import { ParcelChat } from "@/components/parcel-chat";
import { ParcelLabelModal } from "@/components/parcel-label-modal";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import type { ClientType, DeliverySpeed, Parcel, ParcelType, PaymentMethod, ZoneId } from "@/lib/types";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { calculateTariff, PAYMENT_METHOD_LABELS, STATUS_META, NOMINAL_STEPS } from "@/lib/workflow";

export const Route = createFileRoute("/client")({
  head: () => ({
    meta: [{ title: "Espace Client — AS Livraison" }],
  }),
  component: ClientPortalPage,
});

const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  PARTICULIER: "Particulier",
  ECOMMERCE: "E-commerçant",
  ENTREPRISE: "Entreprise",
};

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(-8);
}

function ClientPortalPage() {
  const {
    state,
    currentUser,
    login,
    quickLogin,
    logout,
    registerClient,
    createParcel,
    cancelParcelBeforePickup,
  } = useAppStore();

  // Auth gate states
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("+225 ");
  const [regType, setRegType] = useState<ClientType>("PARTICULIER");
  const [regCommune, setRegCommune] = useState("Koumassi");
  const [regAddress, setRegAddress] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // Portal states
  const [scopeFilter, setScopeFilter] = useState<"all" | "sent" | "received">("all");
  const [search, setSearch] = useState("");
  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [labelParcel, setLabelParcel] = useState<Parcel | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<"overview" | "parcels" | "messages">("overview");
  const [chatParcelId, setChatParcelId] = useState<string | null>(null);

  // Create shipment modal state
  const [recName, setRecName] = useState("");
  const [recPhone, setRecPhone] = useState("+225 ");
  const [recPhone2, setRecPhone2] = useState("");
  const [recCommune, setRecCommune] = useState("Koumassi");
  const [recAddress, setRecAddress] = useState("");
  const [type, setType] = useState<ParcelType>("COLIS");
  const [weightKg, setWeightKg] = useState("1.5");
  const [zone, setZone] = useState<ZoneId>("ZONE_1");
  const [speed, setSpeed] = useState<DeliverySpeed>("STANDARD");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("A_LA_LIVRAISON");
  const [remarks, setRemarks] = useState("");
  const [fragile, setFragile] = useState(false);
  const [urgent, setUrgent] = useState(false);
  const [formError, setFormError] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const clientAccounts = state.users.filter((u) => u.role === "CLIENT");

  const myParcels = useMemo(() => {
    if (!currentUser || currentUser.role !== "CLIENT") return [];
    const myPhoneTail = normalizePhone(currentUser.phone);
    return state.parcels.filter((p) => {
      const isOwner = p.clientUserId === currentUser.id;
      const isSender = myPhoneTail && normalizePhone(p.sender.phone) === myPhoneTail;
      const isRecipient = myPhoneTail && normalizePhone(p.recipient.phone) === myPhoneTail;
      if (scopeFilter === "sent") return isOwner || isSender;
      if (scopeFilter === "received") return isRecipient;
      return isOwner || isSender || isRecipient;
    });
  }, [state.parcels, currentUser, scopeFilter]);

  const filteredParcels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return myParcels;
    return myParcels.filter(
      (p) =>
        p.trackingCode.toLowerCase().includes(q) ||
        p.recipient.name.toLowerCase().includes(q) ||
        p.recipient.commune.toLowerCase().includes(q) ||
        p.sender.name.toLowerCase().includes(q),
    );
  }, [myParcels, search]);

  const selectedParcel =
    myParcels.find((p) => p.id === selectedParcelId) ?? filteredParcels[0] ?? null;

  const estimatedPrice = calculateTariff(
    zone,
    Math.max(0.1, Number(weightKg) || 1),
    speed,
    state.pricingRules,
  );

  // Écran Connexion / Création de compte Client
  if (!currentUser || currentUser.role !== "CLIENT") {
    const handleRegister = (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError("");
      const res = registerClient({
        fullName: regName,
        phone: regPhone,
        clientType: regType,
        defaultCommune: regCommune,
        defaultAddress: regAddress,
        username: regUsername,
        password: regPassword,
      });
      if (!res.ok) setAuthError(res.error ?? "Impossible de créer le compte.");
    };

    const handleLogin = (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError("");
      const res = login(loginUser, loginPass);
      if (!res.ok) {
        setAuthError(res.error ?? "Connexion impossible.");
        return;
      }
      if (res.user && res.user.role !== "CLIENT") {
        setAuthError("Ce compte appartient à l'équipe interne (/dispatch ou /livreur).");
      }
    };

    return (
      <div className="min-h-dvh bg-background">
        <header className="border-b bg-card/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
            <Logo />
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm">
                <Link to="/">
                  <ArrowLeft className="size-4" /> Accueil
                </Link>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1.15fr_0.85fr]">
          <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
            <div className="mb-6 flex rounded-2xl bg-muted p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
                  authMode === "register"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                <UserPlus className="size-4" /> Créer un compte client
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
                  authMode === "login"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                <User className="size-4" /> J'ai déjà un compte
              </button>
            </div>

            {authMode === "register" ? (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-bold">
                    Ouvrez votre espace expéditeur & client
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Commandez vos livraisons à Abidjan en 30 secondes, suivez tous vos colis et
                    échangez en direct avec vos livreurs.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "PARTICULIER" as const, label: "Particulier", icon: User },
                    { id: "ECOMMERCE" as const, label: "E-commerçant", icon: ShoppingBag },
                    { id: "ENTREPRISE" as const, label: "Entreprise", icon: Building2 },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRegType(item.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-semibold transition-all ${
                        regType === item.id
                          ? "border-primary bg-accent text-accent-foreground shadow-sm"
                          : "bg-background text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      <item.icon className="size-4" />
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">
                      {regType === "PARTICULIER" ? "Nom complet *" : "Nom de la boutique / société *"}
                    </label>
                    <Input
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Ex: Kouassi Shop"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Téléphone *</label>
                    <Input
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+225 07..."
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Commune habituelle</label>
                    <Input
                      value={regCommune}
                      onChange={(e) => setRegCommune(e.target.value)}
                      placeholder="Koumassi, Marcory, Cocody..."
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Adresse de collecte</label>
                    <Input
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Quartier, rue, repère"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Identifiant de connexion *</label>
                    <Input
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="ex: kouassi.shop"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Mot de passe *</label>
                    <Input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 3 caractères"
                    />
                  </div>
                </div>

                {authError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {authError}
                  </div>
                )}

                <Button type="submit" size="lg" className="w-full shadow-glow">
                  Créer mon compte et accéder à l'espace client
                </Button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-bold">Connexion client</h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Retrouvez tous vos envois, factures, preuves et discussions livreurs.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Identifiant</label>
                  <Input
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="abidjanchic, mariam, ivoireconseil..."
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Mot de passe</label>
                  <Input
                    type="password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••"
                  />
                </div>

                {authError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {authError}
                  </div>
                )}

                <Button type="submit" size="lg" className="w-full">
                  Se connecter
                </Button>
              </form>
            )}
          </section>

          <aside className="space-y-4">
            <div className={cn("rounded-3xl border bg-card p-6 shadow-sm", !DEMO_MODE && "hidden")} hidden={!DEMO_MODE}>
              <h2 className="font-display text-lg font-bold">Comptes clients de démonstration</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Testez immédiatement l'espace client avec des données pré-remplies (mot de passe{" "}
                <code className="rounded bg-muted px-1">123</code>) :
              </p>
              <div className="mt-4 space-y-2.5">
                {clientAccounts.map((cli) => {
                  const count = state.parcels.filter(
                    (p) =>
                      p.clientUserId === cli.id ||
                      normalizePhone(p.recipient.phone) === normalizePhone(cli.phone),
                  ).length;
                  return (
                    <button
                      key={cli.id}
                      type="button"
                      onClick={() => quickLogin(cli.id)}
                      className="flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition-all hover:border-primary hover:bg-accent/50"
                    >
                      <div>
                        <p className="text-sm font-semibold">{cli.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {cli.clientType ? CLIENT_TYPE_LABELS[cli.clientType] : "Client"} ·{" "}
                          {cli.defaultCommune} · {count} colis
                        </p>
                      </div>
                      <span className="rounded-xl bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                        Ouvrir
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl bg-secondary p-6 text-secondary-foreground">
              <p className="text-xs uppercase tracking-wider text-secondary-foreground/60">
                Suivi express sans compte
              </p>
              <p className="mt-1 font-display text-lg font-bold">
                Vous avez déjà un numéro ASL-XXXX-XXXX ?
              </p>
              <p className="mt-1 text-xs text-secondary-foreground/75">
                Consultez l'avancement d'un colis instantanément sans inscription.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-4 border-white/20 bg-white/10 text-white hover:bg-white/20">
                <Link to="/suivi/$code" params={{ code: "ASL-7K4Q-92XM" }}>
                  Voir la démo de suivi
                </Link>
              </Button>
            </div>
          </aside>
        </main>
      </div>
    );
  }

  const activeCount = myParcels.filter(
    (p) => p.status !== "LIVRE" && p.status !== "RETOURNE",
  ).length;
  const deliveredCount = myParcels.filter((p) => p.status === "LIVRE").length;
  const totalSpent = myParcels.reduce((sum, p) => sum + p.priceFcfa, 0);

  const handleCreateShipment = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!recName.trim() || !recPhone.trim() || !recAddress.trim() || !recCommune.trim()) {
      setFormError("Renseignez le nom, le téléphone, la commune et l'adresse du destinataire.");
      return;
    }

    const created = createParcel({
      type,
      weightKg: Math.max(0.1, Number(weightKg) || 1),
      sizeLabel: type === "DOCUMENT" ? "Enveloppe A4" : "Colis standard",
      remarks: remarks.trim(),
      fragile,
      urgent,
      zone,
      speed,
      paymentMethod,
      isPaid: false,
      sender: {
        name: currentUser.fullName,
        phone: currentUser.phone,
        address: currentUser.defaultAddress ?? "Abidjan",
        commune: currentUser.defaultCommune ?? "Koumassi",
      },
      recipient: {
        name: recName.trim(),
        phone: recPhone.trim(),
        secondaryPhone: recPhone2.trim() || undefined,
        address: recAddress.trim(),
        commune: recCommune.trim(),
      },
    });

    setShowCreateModal(false);
    setSelectedParcelId(created.id);
    setRecName("");
    setRecPhone("+225 ");
    setRecPhone2("");
    setRecAddress("");
    setRemarks("");
    notify(`Demande d'envoi ${created.trackingCode} transmise au dispatch !`);
  };

  const copyTrackingLink = (parcel: Parcel) => {
    const url = `${window.location.origin}/suivi/${parcel.trackingCode}?token=${parcel.accessToken}`;
    navigator.clipboard?.writeText(url);
    setCopiedCode(parcel.trackingCode);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const tenDaysRange = lastDays(10);
  const tenDays = {
    labels: tenDaysRange.map((d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "")),
    values: tenDaysRange.map((d) => myParcels.filter((p) => new Date(p.createdAt).toDateString() === d.toDateString()).length),
  };
  const failedCount = myParcels.filter((p) => ["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON", "RETOURNE"].includes(p.status)).length;
  const successRate = deliveredCount + failedCount ? Math.round((deliveredCount / (deliveredCount + failedCount)) * 100) : 100;
  const statusSlices = [
    { label: "En cours", value: activeCount - myParcels.filter((p) => ["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON", "ENREGISTRE"].includes(p.status)).length, color: chart(1) },
    { label: "À affecter", value: myParcels.filter((p) => p.status === "ENREGISTRE").length, color: chart(4) },
    { label: "Livrés", value: deliveredCount, color: chart(2) },
    { label: "Incidents", value: myParcels.filter((p) => ["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON"].includes(p.status)).length, color: chart(5) },
    { label: "Retournés", value: myParcels.filter((p) => p.status === "RETOURNE").length, color: chart(6) },
  ].map((x) => ({ ...x, value: Math.max(0, x.value) }));
  const paymentRows = Object.entries(PAYMENT_METHOD_LABELS).map(([k, label], i) => ({
    label: label.replace(/ \(.*\)/, ""),
    value: myParcels.filter((p) => p.paymentMethod === k).length,
    color: chart(((i % 6) + 1) as 1),
  }));
  const nextActive = myParcels.find((p) => !["LIVRE", "RETOURNE"].includes(p.status));
  const convParcels = myParcels.filter((p) => p.assignedDriverId);
  const activeChat = convParcels.find((p) => p.id === chatParcelId) ?? (typeof window !== "undefined" && window.innerWidth >= 1024 ? convParcels[0] : undefined);
  const unreadTotal = state.messages.filter((m) => convParcels.some((p) => p.id === m.parcelId) && m.senderRole === "DRIVER" && m.deliveryState !== "READ").length;
  const navItems = [
    { id: "overview" as const, label: "Aperçu", shortLabel: "Aperçu", icon: LayoutDashboard, badge: 0 },
    { id: "parcels" as const, label: "Mes colis", shortLabel: "Colis", icon: Package, badge: activeCount },
    { id: "messages" as const, label: "Messages", shortLabel: "Messages", icon: MessageCircle, badge: unreadTotal },
  ];

  return (
    <div className="min-h-dvh bg-background">
      <header className="no-print sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="hidden rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground sm:inline-flex">
              {currentUser.clientType ? CLIENT_TYPE_LABELS[currentUser.clientType] : "Client"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button onClick={() => setShowCreateModal(true)} size="sm" className="shadow-glow">
              <PackagePlus className="size-4" /> <span className="hidden sm:inline">Demander une livraison</span><span className="sm:hidden">Envoyer</span>
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/">Accueil</Link>
            </Button>
            <Button variant="outline" size="sm" onClick={logout} aria-label="Déconnexion">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Déconnexion</span>
            </Button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="mx-auto mt-4 max-w-7xl px-5">
          <div className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-sm">
            {toast}
          </div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Menu latéral (bureau) */}
        <aside className="no-print sticky top-[69px] hidden h-[calc(100dvh-69px)] w-64 shrink-0 flex-col justify-between border-r bg-card/50 p-4 lg:flex">
          <div className="space-y-5">
            <div className="rounded-2xl bg-hero p-4 text-secondary-foreground">
              <p className="text-xs text-secondary-foreground/70">Connecté en tant que</p>
              <p className="mt-0.5 font-display text-lg font-bold leading-tight">{currentUser.fullName}</p>
              <p className="mt-1 text-xs text-secondary-foreground/70">{currentUser.defaultCommune} · {currentUser.phone}</p>
            </div>
            <nav className="space-y-1" aria-label="Navigation espace client">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  aria-current={view === item.id ? "page" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                    view === item.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <item.icon className="size-[18px]" />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge ? (
                    <span className={cn("grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold", view === item.id ? "bg-white/25" : "bg-primary text-primary-foreground")}>{item.badge}</span>
                  ) : null}
                </button>
              ))}
            </nav>
          </div>
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link to="/suivi/$code" params={{ code: "ASL-7K4Q-92XM" }}><Search className="size-4" /> Suivi sans compte</Link>
          </Button>
        </aside>

        <main className="min-w-0 flex-1 space-y-5 px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:pb-8">
          {view === "overview" && (
            <>
              <section className="relative overflow-hidden rounded-3xl bg-hero p-6 text-secondary-foreground sm:p-8">
                <div className="pointer-events-none absolute inset-0 bg-grid opacity-30" />
                <div className="tape absolute inset-x-0 bottom-0" aria-hidden="true" />
                <div className="relative flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-extrabold sm:text-4xl">Bonjour, {currentUser.fullName.split(" ")[0]}</h1>
                    <p className="mt-1.5 text-sm text-secondary-foreground/75">
                      {nextActive ? `Votre prochain colis (${nextActive.trackingCode}) : ${STATUS_META[nextActive.status].label.toLowerCase()}.` : "Aucune livraison en cours pour le moment."}
                    </p>
                  </div>
                  <Button onClick={() => setShowCreateModal(true)} size="lg" className="shadow-glow">
                    <PackagePlus className="size-5" /> Demander une livraison
                  </Button>
                </div>
              </section>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <KpiCard label="En cours" value={activeCount} icon={<Truck className="size-5" />} tone={1} hint="Livraisons actives" />
                <KpiCard label="Livrés" value={deliveredCount} icon={<CheckCircle2 className="size-5" />} tone={2} hint={`${successRate}% de réussite`} />
                <KpiCard label="Montant total" value={<>{new Intl.NumberFormat("fr-CI").format(totalSpent)}<span className="ml-1 text-xs font-semibold text-muted-foreground">FCFA</span></>} icon={<Wallet className="size-5" />} tone={6} hint="Tous vos envois" />
                <KpiCard label="Messages non lus" value={unreadTotal} icon={<MessageCircle className="size-5" />} tone={3} hint="De vos livreurs" />
              </div>

              <div className="grid gap-4 xl:grid-cols-3 sm:gap-6">
                <Panel className="xl:col-span-2" title="Vos envois sur 10 jours" subtitle="Nombre de colis créés par jour">
                  <BarChart height={170} labels={tenDays.labels} series={[{ name: "Envois", color: chart(1), values: tenDays.values }]} />
                </Panel>
                <Panel title="Statut de vos colis" subtitle="Répartition actuelle">
                  <DonutChart data={statusSlices} centerLabel="colis" className="xl:flex-col" />
                </Panel>
              </div>

              <div className="grid gap-4 xl:grid-cols-3 sm:gap-6">
                <Panel className="xl:col-span-2" title="Colis récents" action={<Button variant="ghost" size="sm" onClick={() => setView("parcels")}>Tout voir</Button>}>
                  <ul className="divide-y">
                    {myParcels.slice(0, 5).map((p) => {
                      const idx = NOMINAL_STEPS.indexOf(p.status);
                      return (
                        <li key={p.id}>
                          <button type="button" onClick={() => { setSelectedParcelId(p.id); setView("parcels"); }} className="flex w-full flex-col gap-2 py-3 text-left transition-colors hover:bg-muted/40 sm:px-2">
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-mono text-sm font-bold">{p.trackingCode}</span>
                              <StatusBadge status={p.status} short />
                            </div>
                            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                              <span className="truncate">{p.recipient.name} · {p.recipient.commune}</span>
                              <span className="font-semibold text-foreground">{formatCurrency(p.priceFcfa)}</span>
                            </div>
                            {idx >= 0 && <ProgressBar value={((idx + 1) / NOMINAL_STEPS.length) * 100} tone={idx === 5 ? 2 : 1} />}
                          </button>
                        </li>
                      );
                    })}
                    {myParcels.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">Aucun colis pour le moment.</li>}
                  </ul>
                </Panel>
                <Panel title="Modes de paiement" subtitle="Nombre d'envois">
                  <HBar rows={paymentRows} />
                  <div className="mt-6 flex items-center gap-2 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                    <Activity className="size-4 shrink-0 text-primary" /> Suivez chaque colis en temps réel et discutez avec le livreur depuis « Messages ».
                  </div>
                </Panel>
              </div>
            </>
          )}

          {view === "parcels" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">Mes colis</h1>
                  <p className="text-sm text-muted-foreground">{filteredParcels.length} colis</p>
                </div>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                  <div className="flex rounded-xl bg-muted p-1">
                    {[
                      { id: "all" as const, label: "Tous" },
                      { id: "sent" as const, label: "Envois" },
                      { id: "received" as const, label: "Réceptions" },
                    ].map((item) => (
                      <button key={item.id} type="button" onClick={() => setScopeFilter(item.id)} className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${scopeFilter === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
                    <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground sm:top-3" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un code, un nom…" className="pl-9" aria-label="Rechercher un colis" />
                  </div>
                </div>
              </div>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
                <div className="space-y-3 xl:max-h-[calc(100dvh-12rem)] xl:overflow-y-auto xl:pr-1">
                  {filteredParcels.length === 0 ? (
                    <div className="rounded-3xl border bg-card p-10 text-center">
                      <Package className="mx-auto size-10 text-muted-foreground" />
                      <p className="mt-3 font-display text-lg font-bold">Aucun colis trouvé</p>
                      <p className="mt-1 text-sm text-muted-foreground">Créez votre première demande de livraison.</p>
                      <Button onClick={() => setShowCreateModal(true)} className="mt-5"><PackagePlus className="size-4" /> Créer un envoi</Button>
                    </div>
                  ) : (
                    filteredParcels.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedParcelId(p.id);
                          if (window.innerWidth < 1280) document.getElementById("colis-detail")?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className={`w-full rounded-2xl border bg-card p-4 text-left transition-all ${selectedParcel?.id === p.id ? "border-primary shadow-sm ring-1 ring-primary" : "hover:border-primary/40"}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold">{p.trackingCode}</span>
                          <StatusBadge status={p.status} />
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 text-sm">
                          <span className="flex min-w-0 items-center gap-1.5 font-medium"><MapPin className="size-3.5 shrink-0 text-primary" /><span className="truncate">{p.recipient.name} · {p.recipient.commune}</span></span>
                          <span className="shrink-0 font-semibold text-primary">{formatCurrency(p.priceFcfa)}</span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>{p.type} · {p.weightKg} kg ({p.speed})</span>
                          <span className="truncate">{p.assignedDriverName ? `Livreur : ${p.assignedDriverName}` : "En attente de livreur"}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {selectedParcel && (
                  <div id="colis-detail" className="space-y-4 xl:sticky xl:top-[85px] xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto">
                    <div className="rounded-3xl border bg-card p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-4">
                  <div>
                    <p className="font-mono text-sm font-bold text-primary">
                      {selectedParcel.trackingCode}
                    </p>
                    <h2 className="mt-0.5 font-display text-xl font-bold">
                      {STATUS_META[selectedParcel.status].label}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Créé le {formatDateTime(selectedParcel.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={selectedParcel.status} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-muted/40 p-3.5 text-xs">
                  <div>
                    <p className="text-muted-foreground">Expéditeur</p>
                    <p className="mt-0.5 font-semibold">{selectedParcel.sender.name}</p>
                    <p>{selectedParcel.sender.commune}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Destinataire</p>
                    <p className="mt-0.5 font-semibold">{selectedParcel.recipient.name}</p>
                    <p>
                      {selectedParcel.recipient.address}, {selectedParcel.recipient.commune}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Truck className="size-4 text-primary" />
                    {selectedParcel.assignedDriverName ?? "Affectation au dispatch en cours"}
                  </span>
                  <span className="font-semibold">
                    {formatCurrency(selectedParcel.priceFcfa)} ·{" "}
                    {PAYMENT_METHOD_LABELS[selectedParcel.paymentMethod]}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyTrackingLink(selectedParcel)}
                  >
                    {copiedCode === selectedParcel.trackingCode ? (
                      <>
                        <Check className="size-3.5 text-emerald-600" /> Lien copié
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" /> Partager le suivi
                      </>
                    )}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setLabelParcel(selectedParcel)}>
                    <QrCode className="size-3.5" /> Étiquette QR
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to="/suivi/$code"
                      params={{ code: selectedParcel.trackingCode }}
                      search={{ token: selectedParcel.accessToken }}
                    >
                      <ExternalLink className="size-3.5" /> Page publique
                    </Link>
                  </Button>
                  {(selectedParcel.status === "ENREGISTRE" ||
                    selectedParcel.status === "AFFECTE") && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        const res = cancelParcelBeforePickup(selectedParcel.id);
                        if (res.ok) notify("Demande d'envoi annulée avant collecte.");
                      }}
                    >
                      <Trash2 className="size-3.5" /> Annuler
                    </Button>
                  )}
                </div>

                {selectedParcel.proofOfDelivery && (
                  <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-emerald-900">
                      <ShieldCheck className="size-4 text-emerald-600" /> Preuve de livraison (
                      {selectedParcel.proofOfDelivery.method})
                    </p>
                    {selectedParcel.proofOfDelivery.signatureDataUrl && (
                      <img
                        src={selectedParcel.proofOfDelivery.signatureDataUrl}
                        alt="Signature"
                        className="mt-2 h-20 rounded-xl border bg-white object-contain"
                      />
                    )}
                    {selectedParcel.proofOfDelivery.photoDataUrl && (
                      <img
                        src={selectedParcel.proofOfDelivery.photoDataUrl}
                        alt="Photo preuve"
                        className="mt-2 h-32 w-full rounded-xl object-cover"
                      />
                    )}
                  </div>
                )}

                <div className="mt-5 border-t pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Dernières étapes
                  </p>
                  <div className="space-y-2">
                    {[...selectedParcel.history]
                      .reverse()
                      .slice(0, 4)
                      .map((ev) => (
                        <div key={ev.id} className="flex items-start gap-2 text-xs">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                          <div>
                            <span className="font-semibold">{STATUS_META[ev.status].label}</span> ·{" "}
                            <span className="text-muted-foreground">
                              {formatDateTime(ev.timestamp)}
                            </span>
                            {ev.note && <p className="text-muted-foreground">{ev.note}</p>}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
                    {selectedParcel.assignedDriverId && (
                      <Button className="w-full" size="lg" onClick={() => { setChatParcelId(selectedParcel.id); setView("messages"); }}>
                        <MessageCircle className="size-5" /> Discuter avec {selectedParcel.assignedDriverName}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {view === "messages" && (
            <div className="flex h-[calc(100dvh-16.5rem)] min-h-[420px] flex-col gap-3 lg:h-[calc(100dvh-8rem)]">
              <div>
                <h1 className="font-display text-2xl font-extrabold">Messages</h1>
                <p className="text-sm text-muted-foreground">Échangez avec le livreur de chacun de vos colis.</p>
              </div>
              <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
                <div className={cn("min-h-0 flex-col overflow-hidden rounded-2xl border bg-card", chatParcelId ? "hidden lg:flex" : "flex")}>
                  <div className="border-b px-4 py-3 text-sm font-semibold">Conversations ({convParcels.length})</div>
                  <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
                    {convParcels.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Aucun livreur affecté pour l'instant.</li>}
                    {convParcels.map((p) => {
                      const last = [...state.messages].reverse().find((m) => m.parcelId === p.id);
                      const unread = state.messages.filter((m) => m.parcelId === p.id && m.senderRole === "DRIVER" && m.deliveryState !== "READ").length;
                      return (
                        <li key={p.id}>
                          <button type="button" onClick={() => setChatParcelId(p.id)} className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50", activeChat?.id === p.id && "bg-accent/60")}>
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary font-display text-sm font-bold text-secondary-foreground">
                              {(p.assignedDriverName ?? "L").split(" ").map((w) => w[0]).slice(0, 2).join("")}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-semibold">{p.assignedDriverName}</span>
                                {unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">{unread}</span>}
                              </span>
                              <span className="block font-mono text-[11px] text-muted-foreground">{p.trackingCode}</span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{last ? (last.text || "📷 Photo") : "Aucun message"}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className={cn("min-h-0 flex-col gap-2", chatParcelId ? "flex" : "hidden lg:flex")}>
                  <Button variant="ghost" size="sm" className="self-start lg:hidden" onClick={() => setChatParcelId(null)}>
                    <ChevronLeft className="size-4" /> Conversations
                  </Button>
                  {activeChat ? (
                    <div className="min-h-0 flex-1"><ParcelChat key={activeChat.id} parcel={activeChat} viewerRole="CLIENT" fill /></div>
                  ) : (
                    <div className="grid flex-1 place-items-center rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">Sélectionnez une conversation.</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Navigation basse (mobile) */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Navigation espace client">
        <div className="mx-auto grid max-w-md grid-cols-3">
          {navItems.map((item) => (
            <button key={item.id} type="button" onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1 py-2.5 text-xs font-medium", view === item.id ? "text-primary" : "text-muted-foreground")}>
              <item.icon className="size-5" />
              {item.shortLabel}
              {item.badge ? <span className="absolute right-[28%] top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{item.badge}</span> : null}
            </button>
          ))}
        </div>
      </nav>

      {/* Modale Demander une livraison (BF-EN-10) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateShipment}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-card p-6 shadow-elegant"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-display text-xl font-bold">Nouvelle demande d'envoi</h3>
                <p className="text-xs text-muted-foreground">
                  Expéditeur : {currentUser.fullName} ({currentUser.defaultCommune})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 hover:bg-muted"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="space-y-3 rounded-2xl border p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Destinataire
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    value={recName}
                    onChange={(e) => setRecName(e.target.value)}
                    placeholder="Nom du destinataire *"
                  />
                  <Input
                    value={recPhone}
                    onChange={(e) => setRecPhone(e.target.value)}
                    placeholder="Téléphone *"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    value={recCommune}
                    onChange={(e) => setRecCommune(e.target.value)}
                    placeholder="Commune (Koumassi, Cocody...) *"
                  />
                  <Input
                    value={recPhone2}
                    onChange={(e) => setRecPhone2(e.target.value)}
                    placeholder="2e téléphone (optionnel)"
                  />
                </div>
                <Input
                  value={recAddress}
                  onChange={(e) => setRecAddress(e.target.value)}
                  placeholder="Adresse précise / point de repère *"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-medium">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ParcelType)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="COLIS">Colis</option>
                    <option value="DOCUMENT">Document</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Poids (kg)</label>
                  <Input
                    type="number"
                    step="0.5"
                    min="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Délai</label>
                  <select
                    value={speed}
                    onChange={(e) => setSpeed(e.target.value as DeliverySpeed)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="STANDARD">Standard</option>
                    <option value="EXPRESS">Express</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium">Zone de livraison</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value as ZoneId)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    {state.pricingRules.map((r) => (
                      <option key={r.zone} value={r.zone}>
                        {r.label} ({r.communes})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Paiement (hors ligne)</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Instructions au livreur (fragile, appeler avant...)"
              />

              <div className="flex gap-5 text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={fragile}
                    onChange={(e) => setFragile(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Fragile
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={urgent}
                    onChange={(e) => setUrgent(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Urgent
                </label>
              </div>

              {formError && <p className="text-xs text-destructive">{formError}</p>}

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Tarif estimé automatiquement</p>
                  <p className="font-display text-2xl font-bold text-primary">
                    {formatCurrency(estimatedPrice)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>
                    Annuler
                  </Button>
                  <Button type="submit" className="shadow-glow">
                    Confirmer la demande
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {labelParcel && (
        <ParcelLabelModal parcel={labelParcel} onClose={() => setLabelParcel(null)} />
      )}
    </div>
  );
}
