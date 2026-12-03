import { ThemeToggle } from "@/components/theme-toggle";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight,
  Bike,
  CheckCircle2,
  Clock,
  LogIn,
  MapPin,
  MessageCircle,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import { formatCurrency } from "@/lib/utils";
import { STATUS_META } from "@/lib/workflow";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AS Livraison — Suivez votre colis à Abidjan" },
      {
        name: "description",
        content:
          "Suivi en temps réel, messagerie avec votre livreur et preuve de livraison. AS Livraison, Koumassi – Abidjan.",
      },
      { property: "og:title", content: "AS Livraison — Suivez votre colis à Abidjan" },
      {
        property: "og:description",
        content: "Suivi en temps réel, messagerie avec votre livreur et preuve de livraison.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const steps = ["Enregistré", "Affecté", "Collecté", "En transit", "En livraison", "Livré"];

function Index() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { state, currentUser } = useAppStore();

  const heroParcel =
    state.parcels.find((p) => p.trackingCode === "ASL-7K4Q-92XM") ?? state.parcels[0];
  const activeFleetCount = state.users.filter(
    (u) => u.role === "DRIVER" && u.status === "ACTIVE",
  ).length;
  const deliveredCount = state.parcels.filter((p) => p.status === "LIVRE").length;

  const goToTracking = (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      setError("Veuillez saisir un numéro de suivi (ex : ASL-7K4Q-92XM).");
      return;
    }
    setError("");
    navigate({ to: "/suivi/$code", params: { code: cleaned } });
  };

  const dashboardRoute =
    currentUser?.role === "DRIVER"
      ? "/livreur"
      : currentUser?.role === "CLIENT"
        ? "/client"
        : "/dispatch";

  return (
    <div className="min-h-dvh bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden bg-hero text-secondary-foreground">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-45" />
        <div className="pointer-events-none absolute -right-40 -top-40 size-[540px] rounded-full bg-brand/25 blur-3xl" />
        <div className="tape absolute inset-x-0 bottom-0" aria-hidden="true" />

        <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <Logo />
          <nav className="flex items-center gap-2">
            <ThemeToggle className="text-white hover:bg-white/10 hover:text-white" />
            <Button
              asChild
              variant="ghost"
              className="hidden text-secondary-foreground hover:bg-white/10 hover:text-white md:inline-flex"
            >
              <Link to="/client">Espace client</Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              className="hidden text-secondary-foreground hover:bg-white/10 hover:text-white sm:inline-flex"
            >
              <Link to="/livreur">Espace livreur</Link>
            </Button>
            <Button asChild className="shadow-glow">
              <Link to="/dispatch">Espace pro</Link>
            </Button>
            {currentUser ? (
              <Button
                asChild
                variant="outline"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <Link to={dashboardRoute}>
                  <User className="size-4" />
                  <span className="hidden sm:inline">{currentUser.fullName.split(" ")[0]}</span>
                </Link>
              </Button>
            ) : (
              <Button
                asChild
                variant="outline"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <Link to="/connexion">
                  <LogIn className="size-4" />
                  <span className="hidden sm:inline">Connexion</span>
                </Link>
              </Button>
            )}
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-24 pt-8 lg:grid-cols-[1.12fr_0.98fr] lg:pt-14">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-secondary-foreground/90 backdrop-blur">
              <span className="size-2 animate-pulse rounded-full bg-primary" />
              Livraison express & e-commerce à Abidjan · Koumassi
            </span>

            <h1 className="mt-6 font-display text-[2.75rem] font-extrabold leading-[1.02] sm:text-6xl md:text-7xl">
              Où est mon <span className="text-primary">colis</span>&nbsp;?
            </h1>

            <p className="mt-5 max-w-lg text-lg leading-relaxed text-secondary-foreground/75">
              Suivez votre livraison étape par étape, discutez en direct avec votre livreur et
              consultez la preuve de remise — sans compte, ou depuis votre espace client.
            </p>

            <form
              className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl bg-card p-2 shadow-elegant focus-within:ring-2 focus-within:ring-brand sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                goToTracking(code);
              }}
            >
              <div className="flex flex-1 items-center gap-2 px-3">
                <Search className="size-5 shrink-0 text-muted-foreground" />
                <Input
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="Code de suivi ASL-XXXX-XXXX"
                  aria-label="Numéro de suivi"
                  className="border-0 bg-transparent font-mono text-sm uppercase placeholder:normal-case text-card-foreground shadow-none focus-visible:ring-0"
                />
              </div>
              <Button type="submit" size="lg" className="shadow-glow">
                Suivre <ArrowRight className="size-4" />
              </Button>
            </form>
            {error && <p className="mt-2 text-xs font-medium text-amber-300">{error}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-secondary-foreground/70">
              <span>Colis démo en direct :</span>
              {["ASL-7K4Q-92XM", "ASL-3PR8-1VTA", "ASL-5TY6-8HQB", "ASL-9M2W-4KNP"].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => goToTracking(sample)}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono transition-all hover:border-primary hover:bg-primary/15 hover:text-white"
                  >
                    {sample}
                  </button>
                ),
              )}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20">
                <Link to="/client">
                  <Sparkles className="size-4 text-primary" /> Créer un compte client & envoyer un colis
                </Link>
              </Button>
            </div>

            <div className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <p className="font-display text-2xl font-bold text-white">{activeFleetCount}</p>
                <p className="text-xs text-secondary-foreground/65">Livreurs actifs</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-primary">
                  {state.parcels.length}
                </p>
                <p className="text-xs text-secondary-foreground/65">Colis suivis (démo)</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-emerald-400">
                  {deliveredCount} / 100%
                </p>
                <p className="text-xs text-secondary-foreground/65">Preuves archivées</p>
              </div>
            </div>
          </div>

          {/* Aperçu interactif branché sur les vraies données démo */}
          {heroParcel && (
            <div className="relative hidden lg:block">
              <Link
                to="/suivi/$code"
                params={{ code: heroParcel.trackingCode }}
                className="block rotate-1 rounded-3xl border border-white/10 bg-card p-6 text-card-foreground shadow-elegant transition-transform duration-300 hover:rotate-0"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-semibold text-muted-foreground">
                    {heroParcel.trackingCode}
                  </span>
                  <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                    {STATUS_META[heroParcel.status].label}
                  </span>
                </div>
                <p className="mt-4 font-display text-3xl font-bold">
                  {heroParcel.expectedEta ? `Arrivée vers ${heroParcel.expectedEta}` : heroParcel.recipient.name}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="size-4 text-primary" /> {heroParcel.recipient.address},{" "}
                  {heroParcel.recipient.commune}
                </p>

                <div className="mt-6 flex items-center gap-1.5">
                  {steps.map((s, i) => (
                    <div
                      key={s}
                      className={"h-2 flex-1 rounded-full " + (i < 5 ? "bg-primary" : "bg-muted")}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] font-medium text-muted-foreground">
                  {steps.map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>

                <div className="mt-6 flex items-center gap-3 rounded-2xl bg-muted/70 p-3.5">
                  <div className="grid size-10 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">
                    KY
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {heroParcel.assignedDriverName ?? "Koffi Yao"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      « Je suis à 10 min de chez vous, vers la pharmacie Remblais. »
                    </p>
                  </div>
                  <MessageCircle className="size-5 text-primary" />
                </div>
              </Link>

              <Link
                to="/suivi/$code"
                params={{ code: "ASL-3PR8-1VTA" }}
                className="absolute -bottom-7 -left-8 -rotate-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-elegant transition-transform hover:rotate-0"
              >
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <PackageCheck className="size-5 text-success" /> Livré · signature reçue
                </p>
                <p className="mt-1 text-xs text-muted-foreground">ASL-3PR8-1VTA · Plateau</p>
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Avantages */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Conçu pour le terrain à Abidjan
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold md:text-4xl">
            Fini les appels sans fin et les colis sans trace
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Clock,
              t: "Chaque étape, en direct",
              d: "Du dépôt à la remise, les 9 statuts et incidents sont horodatés avec historique complet.",
            },
            {
              icon: MessageCircle,
              t: "Messagerie instantanée",
              d: "Client et livreur échangent en temps réel avec photos et repères sans partager leur vie privée.",
            },
            {
              icon: ShieldCheck,
              t: "Preuve de livraison 100%",
              d: "Signature tactile sur écran, photo ou code SMS de confirmation + coordonnées GPS.",
            },
          ].map((f) => (
            <div
              key={f.t}
              className="rounded-3xl border bg-card p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-accent text-primary">
                <f.icon className="size-6" />
              </span>
              <h3 className="mt-5 font-display text-lg font-bold">{f.t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Grille tarifaire transparente en direct du store (Annexe B) */}
      <section className="border-y bg-muted/35 py-16">
        <div className="mx-auto max-w-6xl px-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-primary">
                Tarification transparente
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold">Nos zones à Abidjan</h2>
            </div>
            <Button asChild variant="outline">
              <Link to="/client">
                Estimer & commander un envoi <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {state.pricingRules.map((rule, idx) => (
              <div
                key={rule.zone}
                className={`rounded-3xl border bg-card p-6 shadow-sm ${
                  idx === 0 ? "border-primary/40 ring-1 ring-primary/20" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                    {rule.label}
                  </span>
                  <Zap className="size-4 text-primary" />
                </div>
                <p className="mt-4 font-display text-3xl font-bold">
                  {formatCurrency(rule.baseFcfa)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Base jusqu'à 1 kg · +{formatCurrency(rule.perKgFcfa)} / kg sup.
                </p>
                <p className="mt-4 text-sm font-medium">{rule.communes}</p>
                <div className="mt-4 space-y-1.5 border-t pt-4 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                    Standard : {rule.standardDelay}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Zap className="size-3.5 text-primary" />
                    Express (+{formatCurrency(rule.expressSurchargeFcfa)}) : {rule.expressDelay}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3 Portails */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-5 lg:grid-cols-3">
          <Link
            to="/client"
            className="group rounded-3xl border bg-card p-7 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-accent text-primary">
              <Package className="size-5" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Particuliers & E-commerçants
            </p>
            <p className="mt-1 font-display text-2xl font-bold">Espace Client</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Créez votre compte, commandez des courses et suivez tous vos envois au même endroit.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">
              Accéder à l'espace client{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            to="/dispatch"
            className="group rounded-3xl bg-secondary p-7 text-secondary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-elegant"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-white/10 text-primary">
              <ShieldCheck className="size-5" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-secondary-foreground/60">
              Opérateurs & Administrateurs
            </p>
            <p className="mt-1 font-display text-2xl font-bold">Dispatch & Gestion</p>
            <p className="mt-2 text-sm text-secondary-foreground/75">
              Enregistrement des colis, affectation intelligente, tarifs et rapports de tournées.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">
              Ouvrir le dispatch{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            to="/livreur"
            className="group rounded-3xl bg-primary p-7 text-primary-foreground shadow-glow transition-all hover:-translate-y-0.5"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-white/20 text-white">
              <Bike className="size-5" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-primary-foreground/80">
              Livreurs (mode hors ligne)
            </p>
            <p className="mt-1 font-display text-2xl font-bold">Mes courses du jour</p>
            <p className="mt-2 text-sm text-primary-foreground/85">
              Mettez à jour vos statuts sans réseau, signez les preuves et discutez avec le client.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">
              Ouvrir l'application{" "}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </section>

      <footer className="border-t bg-card py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            AS LIVRAISON SARL · Koumassi, Abidjan (Côte d'Ivoire)
          </p>
          <div className="flex flex-wrap gap-4 text-xs">
            <Link to="/client" className="hover:text-primary">
              Espace client
            </Link>
            <Link to="/connexion" className="hover:text-primary">
              Créer un compte
            </Link>
            <Link to="/dispatch" className="hover:text-primary">
              Dispatch
            </Link>
            <Link to="/livreur" className="hover:text-primary">
              App Livreur
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
