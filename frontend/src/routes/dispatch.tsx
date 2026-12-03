import { ThemeToggle } from "@/components/theme-toggle";
import { DEMO_MODE } from "@/lib/env";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Layers,
  LogOut,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Activity,
  AlertTriangle,
  Banknote,
  CheckCircle2 as CheckIcon,
  Clock3,
} from "lucide-react";
import { BatchImportModal, ParcelFormModal } from "@/components/dispatch-parcel-modal";
import { BarChart, DonutChart, HBar, KpiCard, Panel, ProgressBar, chart } from "@/components/charts";
import { Logo } from "@/components/logo";
import { buildAnalytics } from "@/lib/analytics";
import { ParcelLabelModal } from "@/components/parcel-label-modal";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import type { Parcel, PricingRule } from "@/lib/types";
import { formatCurrency, formatDateTime, isSameDay } from "@/lib/utils";
import {
  FAILURE_REASON_LABELS,
  PAYMENT_METHOD_LABELS,
  STATUS_META,
} from "@/lib/workflow";

export const Route = createFileRoute("/dispatch")({
  head: () => ({
    meta: [{ title: "Dispatch & Administration — AS Livraison" }],
  }),
  component: DispatchPage,
});

function DispatchPage() {
  const {
    state,
    currentUser,
    quickLogin,
    logout,
    assignDriver,
    autoAssignDriver,
    reprogramParcel,
    transitionParcelStatus,
    cancelParcelBeforePickup,
    approveDriver,
    toggleUserSuspension,
    updatePricingRule,
    resetDemoData,
  } = useAppStore();

  const [tab, setTab] = useState<"dashboard" | "parcels" | "drivers" | "settings">("dashboard");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [driverFilter, setDriverFilter] = useState<string>("ALL");
  const [dateFilter, setDateFilter] = useState<string>("");

  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(
    state.parcels[0]?.id ?? null,
  );
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingParcel, setEditingParcel] = useState<Parcel | null>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [labelParcel, setLabelParcel] = useState<Parcel | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const staffUsers = state.users.filter((u) => u.role === "ADMIN" || u.role === "OPERATOR");
  const drivers = state.users.filter((u) => u.role === "DRIVER");
  const activeDrivers = drivers.filter((d) => d.status === "ACTIVE");
  const pendingDrivers = drivers.filter((d) => d.status === "PENDING");

  const filteredParcels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.parcels.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (driverFilter !== "ALL" && p.assignedDriverId !== driverFilter) return false;
      if (dateFilter && !p.createdAt.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        p.trackingCode.toLowerCase().includes(q) ||
        p.sender.name.toLowerCase().includes(q) ||
        p.recipient.name.toLowerCase().includes(q) ||
        p.recipient.phone.toLowerCase().includes(q) ||
        p.recipient.commune.toLowerCase().includes(q)
      );
    });
  }, [state.parcels, search, statusFilter, driverFilter, dateFilter]);

  const selectedParcel =
    state.parcels.find((p) => p.id === selectedParcelId) ?? filteredParcels[0] ?? null;

  if (!currentUser || (currentUser.role !== "OPERATOR" && currentUser.role !== "ADMIN")) {
    return (
      <div className="min-h-dvh bg-background p-5">
        <div className="mx-auto max-w-md space-y-6 pt-10">
          <Logo />
          <div className="rounded-2xl border bg-card p-6 shadow-sm">
            <h1 className="font-display text-2xl font-bold">Espace Opérateur & Admin</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Connectez-vous avec un profil opérateur ou administrateur pour gérer les colis, les
              affectations et la grille tarifaire.
            </p>
            <div className="mt-5 space-y-2.5" hidden={!DEMO_MODE}>
              {staffUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => quickLogin(u.id)}
                  className="flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors hover:border-primary hover:bg-accent/50"
                >
                  <div>
                    <p className="font-semibold">{u.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {u.role === "ADMIN" ? "Administrateur / Responsable" : "Opérateur / Dispatcher"}
                    </p>
                  </div>
                  <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                    Entrer
                  </span>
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

  const isAdmin = currentUser.role === "ADMIN";

  // KPI du jour (BF-TB-02)
  const todayParcels = state.parcels.filter((p) => isSameDay(p.createdAt));
  const kpiRegistered = todayParcels.length;
  const kpiInProgress = state.parcels.filter((p) =>
    ["AFFECTE", "COLLECTE", "EN_TRANSIT", "EN_COURS_LIVRAISON"].includes(p.status),
  ).length;
  const kpiDelivered = state.parcels.filter((p) => p.status === "LIVRE").length;
  const kpiFailed = state.parcels.filter((p) =>
    ["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON"].includes(p.status),
  ).length;
  const kpiDelayed = state.parcels.filter(
    (p) =>
      p.status !== "LIVRE" &&
      p.status !== "RETOURNE" &&
      Date.now() - new Date(p.createdAt).getTime() > 4 * 3600_000,
  ).length;

  const analytics = buildAnalytics(state.parcels, activeDrivers, state.pricingRules, 7);

  const getDriverLoad = (driverId: string) =>
    state.parcels.filter(
      (p) =>
        p.assignedDriverId === driverId &&
        p.status !== "LIVRE" &&
        p.status !== "RETOURNE",
    ).length;

  const exportCsv = () => {
    const header = [
      "Code",
      "Date",
      "Statut",
      "Expediteur",
      "Destinataire",
      "Telephone",
      "Commune",
      "Livreur",
      "Montant_FCFA",
      "Paiement",
    ].join(";");
    const rows = filteredParcels.map((p) =>
      [
        p.trackingCode,
        p.createdAt,
        STATUS_META[p.status].label,
        p.sender.name,
        p.recipient.name,
        p.recipient.phone,
        p.recipient.commune,
        p.assignedDriverName ?? "Non affecté",
        p.priceFcfa,
        PAYMENT_METHOD_LABELS[p.paymentMethod],
      ].join(";"),
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `as-livraison-colis-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Export CSV téléchargé (BF-TB-05).");
  };

  const handleRuleChange = (rule: PricingRule, field: keyof PricingRule, val: string) => {
    const num = Number(val);
    if (Number.isNaN(num)) return;
    updatePricingRule({ ...rule, [field]: num });
  };

  return (
    <div className="min-h-dvh bg-background">
      <header className="no-print relative border-b bg-secondary text-secondary-foreground">
        <div className="tape absolute inset-x-0 bottom-0 h-1" aria-hidden="true" />
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-6">
            <Logo />
            <nav className="hidden items-center gap-1 md:flex">
              {[
                { id: "dashboard" as const, label: "Tableau de bord", icon: BarChart3 },
                { id: "parcels" as const, label: "Colis & Tournées", icon: Package },
                {
                  id: "drivers" as const,
                  label: `Livreurs${pendingDrivers.length ? ` (${pendingDrivers.length})` : ""}`,
                  icon: Users,
                },
                ...(isAdmin
                  ? [{ id: "settings" as const, label: "Tarifs & Comptes", icon: Settings }]
                  : []),
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === item.id
                      ? "bg-primary text-primary-foreground"
                      : "text-secondary-foreground/80 hover:bg-secondary-foreground/10"
                  }`}
                >
                  <item.icon className="size-4" />
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle className="text-secondary-foreground hover:bg-secondary-foreground/10" />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{currentUser.fullName}</p>
              <p className="text-[11px] text-secondary-foreground/70">
                {isAdmin ? "Administrateur" : "Opérateur / Dispatcher"}
              </p>
            </div>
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

        {/* Navigation mobile */}
        <div className="flex gap-1 overflow-x-auto border-t border-secondary-foreground/10 px-4 py-2 md:hidden">
          {[
            { id: "dashboard" as const, label: "Dashboard" },
            { id: "parcels" as const, label: "Colis" },
            { id: "drivers" as const, label: "Livreurs" },
            ...(isAdmin ? [{ id: "settings" as const, label: "Tarifs" }] : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                tab === item.id ? "bg-primary text-white" : "text-secondary-foreground/80"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {toast && (
        <div className="mx-auto mt-4 max-w-7xl px-5">
          <div className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white">
            {toast}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-5 py-6">
        {tab === "dashboard" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold">Tableau de bord du jour</h1>
                <p className="text-sm text-muted-foreground">
                  Suivi des livraisons en temps réel · AS Livraison Koumassi
                </p>
              </div>
              <div className="flex gap-2">
                <Button onClick={() => setShowNewModal(true)}>
                  <Plus className="size-4" /> Nouveau colis
                </Button>
                <Button variant="outline" onClick={() => setTab("parcels")}>
                  Voir tous les colis
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-6">
              <KpiCard label="Enregistrés (jour)" value={kpiRegistered} icon={<Package className="size-5" />} tone={3} spark={analytics.created} hint="7 derniers jours" />
              <KpiCard label="En cours" value={kpiInProgress} icon={<Truck className="size-5" />} tone={1} hint="Affectés → en livraison" />
              <KpiCard label="Livrés" value={kpiDelivered} icon={<CheckIcon className="size-5" />} tone={2} spark={analytics.delivered} hint={`${analytics.successRate}% de réussite`} />
              <KpiCard label="Échecs / injoignables" value={kpiFailed} icon={<AlertTriangle className="size-5" />} tone={5} hint="À reprogrammer" />
              <KpiCard label="Retards (> 4 h)" value={kpiDelayed} icon={<Clock3 className="size-5" />} tone={4} hint="Colis non livrés" />
              <KpiCard label="Chiffre d'affaires livré" value={<>{new Intl.NumberFormat("fr-CI").format(analytics.revenueDelivered)}<span className="ml-1 text-xs font-semibold text-muted-foreground">FCFA</span></>} icon={<Banknote className="size-5" />} tone={6} spark={analytics.revenueByDay} />
            </div>

            <div className="grid gap-4 lg:grid-cols-3 sm:gap-6">
              <Panel className="lg:col-span-2" title="Activité des 7 derniers jours" subtitle="Colis enregistrés et colis livrés par jour">
                <BarChart
                  height={190}
                  labels={analytics.labels}
                  series={[
                    { name: "Enregistrés", color: chart(3), values: analytics.created },
                    { name: "Livrés", color: chart(2), values: analytics.delivered },
                  ]}
                />
              </Panel>
              <Panel title="Répartition des colis" subtitle="Tous statuts confondus">
                <DonutChart data={analytics.statusSlices} centerLabel="colis" className="lg:flex-col xl:flex-col" />
              </Panel>
            </div>

            <div className="grid gap-4 lg:grid-cols-3 sm:gap-6">
              <Panel title="Charge des livreurs" subtitle="Courses livrées et courses actives (BF-AF-03)">
                <BarChart
                  height={230}
                  width={380}
                  labels={analytics.driverRows.map((d) => d.name)}
                  series={[
                    { name: "Livrées", color: chart(2), values: analytics.driverRows.map((d) => d.delivered) },
                    { name: "Actives", color: chart(1), values: analytics.driverRows.map((d) => d.active) },
                  ]}
                />
              </Panel>
              <Panel title="Colis par zone" subtitle="Volume par zone tarifaire">
                <HBar rows={analytics.zoneRows} />
                <div className="mt-6 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-1.5 font-medium"><Activity className="size-4 text-primary" /> Taux de réussite</span>
                    <span className="font-display text-lg font-extrabold">{analytics.successRate}%</span>
                  </div>
                  <ProgressBar value={analytics.successRate} tone={2} />
                </div>
              </Panel>
              <Panel title="Revenus par mode de paiement" subtitle="Montants facturés (FCFA)">
                <DonutChart data={analytics.paymentSlices} centerValue={<span className="text-xl">{new Intl.NumberFormat("fr-CI", { notation: "compact" }).format(analytics.paymentSlices.reduce((t, x) => t + x.value, 0))}</span>} centerLabel="FCFA" format={(n) => new Intl.NumberFormat("fr-CI", { notation: "compact" }).format(n)} className="lg:flex-col xl:flex-col" />
              </Panel>
            </div>

            <div className="grid gap-6">
              <section className="rounded-2xl border bg-card p-5">
                <h2 className="font-display text-lg font-bold">Colis nécessitant une action</h2>
                <div className="mt-4 space-y-2.5">
                  {state.parcels
                    .filter(
                      (p) =>
                        p.status === "ENREGISTRE" ||
                        p.status === "DESTINATAIRE_INJOIGNABLE" ||
                        p.status === "ECHEC_LIVRAISON",
                    )
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedParcelId(p.id);
                          setTab("parcels");
                        }}
                        className="flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors hover:border-primary"
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold">{p.trackingCode}</p>
                          <p className="text-sm font-medium">
                            {p.recipient.name} · {p.recipient.commune}
                          </p>
                        </div>
                        <StatusBadge status={p.status} short />
                      </button>
                    ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === "parcels" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => setShowNewModal(true)}>
                  <Plus className="size-4" /> Enregistrer un colis
                </Button>
                <Button variant="outline" onClick={() => setShowBatchModal(true)}>
                  <Layers className="size-4" /> Import lot (BF-EN-09)
                </Button>
                <Button variant="outline" onClick={exportCsv}>
                  <Download className="size-4" /> Export CSV
                </Button>
              </div>
              <span className="text-xs text-muted-foreground">
                {filteredParcels.length} colis affiché(s)
              </span>
            </div>

            {/* Barre recherche & filtres multicritères (BF-TB-01) */}
            <div className="grid gap-2 rounded-2xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Numéro, client, tél, commune..."
                  className="pl-9"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="ALL">Tous les statuts</option>
                {Object.entries(STATUS_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="h-10 rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="ALL">Tous les livreurs</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Liste colis */}
              <div className="space-y-2.5">
                {filteredParcels.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedParcelId(p.id)}
                    className={`w-full rounded-2xl border bg-card p-4 text-left transition-colors ${
                      selectedParcel?.id === p.id
                        ? "border-primary ring-1 ring-primary"
                        : "hover:border-primary/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold">{p.trackingCode}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>
                        <strong>{p.recipient.name}</strong> · {p.recipient.commune}
                      </span>
                      <span className="font-semibold text-primary">
                        {formatCurrency(p.priceFcfa)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between text-xs text-muted-foreground">
                      <span>Exp : {p.sender.name}</span>
                      <span>
                        Livreur : {p.assignedDriverName ?? "Non affecté"} ·{" "}
                        {formatDateTime(p.createdAt)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Détail colis */}
              {selectedParcel ? (
                <aside className="h-fit space-y-4 rounded-2xl border bg-card p-5">
                  <div className="flex items-start justify-between gap-2 border-b pb-3">
                    <div>
                      <p className="font-mono text-base font-bold">{selectedParcel.trackingCode}</p>
                      <p className="text-xs text-muted-foreground">
                        Créé le {formatDateTime(selectedParcel.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={selectedParcel.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-muted-foreground">Expéditeur</p>
                      <p className="mt-0.5 font-medium">{selectedParcel.sender.name}</p>
                      <p>{selectedParcel.sender.phone}</p>
                      <p>{selectedParcel.sender.commune}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-muted-foreground">Destinataire</p>
                      <p className="mt-0.5 font-medium">{selectedParcel.recipient.name}</p>
                      <p>{selectedParcel.recipient.phone}</p>
                      <p>
                        {selectedParcel.recipient.address}, {selectedParcel.recipient.commune}
                      </p>
                    </div>
                  </div>

                  {/* Affectation / Réaffectation (BF-AF-01 / BF-AF-04) */}
                  {selectedParcel.status !== "LIVRE" && selectedParcel.status !== "RETOURNE" && (
                    <div className="rounded-xl bg-muted/50 p-3">
                      <label className="flex items-center gap-1.5 text-xs font-semibold">
                        <Truck className="size-3.5 text-primary" />
                        {selectedParcel.assignedDriverId
                          ? "Réaffecter à un autre livreur (BF-AF-04)"
                          : "Affecter à un livreur (BF-AF-01)"}
                      </label>
                      <div className="mt-2 flex gap-2">
                        <select
                          value={selectedParcel.assignedDriverId ?? ""}
                          onChange={(e) => {
                            if (e.target.value) {
                              assignDriver(selectedParcel.id, e.target.value);
                              notify("Livreur affecté au colis.");
                            }
                          }}
                          className="h-9 flex-1 rounded-xl border border-input bg-card px-3 text-xs"
                        >
                          <option value="">Choisir un livreur…</option>
                          {activeDrivers.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName} — {getDriverLoad(d.id)} course(s)
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const res = autoAssignDriver(selectedParcel.id);
                            if (res.ok) {
                              notify(`Auto-affectation (BF-AF-06) : ${res.driverName}`);
                            }
                          }}
                          title="Affectation automatique par zone et disponibilité (BF-AF-06)"
                        >
                          <Sparkles className="size-3.5 text-primary" /> Auto
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Reprogrammation / Retour en cas d'échec (BF-SU-03) */}
                  {(selectedParcel.status === "DESTINATAIRE_INJOIGNABLE" ||
                    selectedParcel.status === "ECHEC_LIVRAISON") && (
                    <div className="space-y-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-950">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertCircle className="size-4 text-orange-600" /> Suite à donner (BF-SU-03)
                      </p>
                      {selectedParcel.attemptProofs.length > 0 && (
                        <p>
                          Dernier motif :{" "}
                          {
                            FAILURE_REASON_LABELS[
                              selectedParcel.attemptProofs[selectedParcel.attemptProofs.length - 1]
                                .reason
                            ]
                          }
                        </p>
                      )}
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => {
                            reprogramParcel(selectedParcel.id, "Reprogrammé par le dispatch.");
                            notify("Livraison reprogrammée.");
                          }}
                        >
                          <RefreshCw className="size-3.5" /> Reprogrammer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            transitionParcelStatus(selectedParcel.id, "RETOURNE", {
                              note: "Retour à l'expéditeur décidé par le dispatch.",
                            });
                            notify("Colis marqué Retourné à l'expéditeur.");
                          }}
                        >
                          <RotateCcw className="size-3.5" /> Retour expéditeur
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Preuve de livraison (BF-PR-03) */}
                  {selectedParcel.proofOfDelivery && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs">
                      <p className="font-semibold text-emerald-900">
                        Preuve enregistrée ({selectedParcel.proofOfDelivery.method})
                      </p>
                      {selectedParcel.proofOfDelivery.signatureDataUrl && (
                        <img
                          src={selectedParcel.proofOfDelivery.signatureDataUrl}
                          alt="Signature"
                          className="mt-2 h-20 rounded border bg-white object-contain"
                        />
                      )}
                      {selectedParcel.proofOfDelivery.photoDataUrl && (
                        <img
                          src={selectedParcel.proofOfDelivery.photoDataUrl}
                          alt="Photo preuve"
                          className="mt-2 h-28 w-full rounded object-cover"
                        />
                      )}
                      <p className="mt-1 text-emerald-800">
                        Par {selectedParcel.proofOfDelivery.recordedByName} le{" "}
                        {formatDateTime(selectedParcel.proofOfDelivery.recordedAt)}
                      </p>
                    </div>
                  )}

                  {/* Actions sur le colis */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setLabelParcel(selectedParcel)}
                    >
                      <QrCode className="size-3.5" /> Étiquette QR
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link
                        to="/suivi/$code"
                        params={{ code: selectedParcel.trackingCode }}
                        search={{ token: selectedParcel.accessToken }}
                      >
                        <ExternalLink className="size-3.5" /> Page client
                      </Link>
                    </Button>
                    {(selectedParcel.status === "ENREGISTRE" ||
                      selectedParcel.status === "AFFECTE") && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingParcel(selectedParcel)}
                        >
                          <Edit3 className="size-3.5" /> Modifier
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            const res = cancelParcelBeforePickup(selectedParcel.id);
                            if (res.ok) notify("Colis annulé avant collecte.");
                          }}
                        >
                          <Trash2 className="size-3.5" /> Annuler
                        </Button>
                      </>
                    )}
                  </div>
                </aside>
              ) : (
                <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
                  Sélectionnez un colis pour voir ses détails.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "drivers" && (
          <div className="space-y-6">
            {pendingDrivers.length > 0 && (
              <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
                <h2 className="font-display text-lg font-bold text-amber-950">
                  Nouvelles inscriptions livreurs à valider (Section 5)
                </h2>
                <div className="mt-3 space-y-2.5">
                  {pendingDrivers.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3.5"
                    >
                      <div>
                        <p className="font-semibold">{d.fullName}</p>
                        <p className="text-xs text-muted-foreground">
                          {d.phone} · {d.vehicleInfo} · {d.contractType}
                        </p>
                      </div>
                      {isAdmin ? (
                        <Button size="sm" onClick={() => approveDriver(d.id)}>
                          <UserCheck className="size-4" /> Valider le profil
                        </Button>
                      ) : (
                        <span className="text-xs text-amber-800">
                          Validation réservée à l'administrateur
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-2xl border bg-card p-6">
              <h2 className="font-display text-xl font-bold">
                Rapport de performance par livreur (BF-TB-04)
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-muted-foreground">
                      <th className="pb-3 pr-4">Livreur</th>
                      <th className="pb-3 pr-4">Statut</th>
                      <th className="pb-3 pr-4">Courses actives</th>
                      <th className="pb-3 pr-4">Livrés</th>
                      <th className="pb-3 pr-4">Échecs</th>
                      <th className="pb-3">Taux réussite</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {drivers.map((d) => {
                      const assigned = state.parcels.filter((p) => p.assignedDriverId === d.id);
                      const delivered = assigned.filter((p) => p.status === "LIVRE").length;
                      const failed = assigned.filter((p) =>
                        ["ECHEC_LIVRAISON", "DESTINATAIRE_INJOIGNABLE", "RETOURNE"].includes(
                          p.status,
                        ),
                      ).length;
                      const finished = delivered + failed;
                      const rate = finished > 0 ? Math.round((delivered / finished) * 100) : 100;

                      return (
                        <tr key={d.id}>
                          <td className="py-3 pr-4">
                            <p className="font-semibold">{d.fullName}</p>
                            <p className="text-xs text-muted-foreground">{d.vehicleInfo}</p>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                d.status === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : d.status === "PENDING"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-red-50 text-red-700"
                              }`}
                            >
                              {d.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-medium">{getDriverLoad(d.id)}</td>
                          <td className="py-3 pr-4 font-semibold text-emerald-700">{delivered}</td>
                          <td className="py-3 pr-4 text-red-600">{failed}</td>
                          <td className="py-3 font-semibold">{rate} %</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {tab === "settings" && isAdmin && (
          <div className="space-y-6">
            <section className="rounded-2xl border bg-card p-6">
              <h2 className="font-display text-xl font-bold">
                Grille tarifaire paramétrable (Annexe B · BF-EN-04)
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Les modifications s'appliquent immédiatement au calcul des nouveaux colis.
              </p>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-muted-foreground">
                      <th className="pb-3 pr-4">Zone & Communes</th>
                      <th className="pb-3 pr-4">Délai std / exp</th>
                      <th className="pb-3 pr-4">Base (FCFA)</th>
                      <th className="pb-3 pr-4">Complément / kg</th>
                      <th className="pb-3">Supplément Express</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {state.pricingRules.map((rule) => (
                      <tr key={rule.zone}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold">{rule.label}</p>
                          <p className="text-xs text-muted-foreground">{rule.communes}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">
                          {rule.standardDelay} / {rule.expressDelay}
                        </td>
                        <td className="py-3 pr-4">
                          <Input
                            type="number"
                            value={rule.baseFcfa}
                            onChange={(e) => handleRuleChange(rule, "baseFcfa", e.target.value)}
                            className="w-28 font-mono"
                          />
                        </td>
                        <td className="py-3 pr-4">
                          <Input
                            type="number"
                            value={rule.perKgFcfa}
                            onChange={(e) => handleRuleChange(rule, "perKgFcfa", e.target.value)}
                            className="w-28 font-mono"
                          />
                        </td>
                        <td className="py-3">
                          <Input
                            type="number"
                            value={rule.expressSurchargeFcfa}
                            onChange={(e) =>
                              handleRuleChange(rule, "expressSurchargeFcfa", e.target.value)
                            }
                            className="w-28 font-mono"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold">
                    Gestion des comptes utilisateurs (BF-TB-03)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Activez ou suspendez les accès opérateurs et livreurs.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  hidden={!DEMO_MODE}
                  className={DEMO_MODE ? "" : "hidden"}
                  onClick={() => {
                    resetDemoData();
                    notify("Données de démonstration réinitialisées.");
                  }}
                >
                  Réinitialiser la démo
                </Button>
              </div>
              <div className="mt-4 divide-y">
                {state.users.map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold">
                        {u.fullName}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          (@{u.username})
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {u.role} · {u.phone}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {u.status === "PENDING" ? (
                        <Button size="sm" onClick={() => approveDriver(u.id)}>
                          <CheckCircle2 className="size-4" /> Approuver
                        </Button>
                      ) : (
                        u.id !== currentUser.id && (
                          <Button
                            size="sm"
                            variant={u.status === "SUSPENDED" ? "default" : "outline"}
                            onClick={() => toggleUserSuspension(u.id)}
                          >
                            {u.status === "SUSPENDED" ? "Réactiver" : "Suspendre"}
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      {(showNewModal || editingParcel) && (
        <ParcelFormModal
          editingParcel={editingParcel}
          onClose={() => {
            setShowNewModal(false);
            setEditingParcel(null);
          }}
          onCreated={(created) => {
            setShowNewModal(false);
            setSelectedParcelId(created.id);
            setTab("parcels");
            notify(`Colis ${created.trackingCode} créé (${formatCurrency(created.priceFcfa)}).`);
          }}
        />
      )}

      {showBatchModal && (
        <BatchImportModal
          onClose={() => setShowBatchModal(false)}
          onImported={(count) => {
            setShowBatchModal(false);
            setTab("parcels");
            notify(`${count} colis importés avec succès.`);
          }}
        />
      )}

      {labelParcel && (
        <ParcelLabelModal parcel={labelParcel} onClose={() => setLabelParcel(null)} />
      )}
    </div>
  );
}
