import { ThemeToggle } from "@/components/theme-toggle";
import { DEMO_MODE } from "@/lib/env";
import { cn } from "@/lib/utils";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  Bike,
  Building2,
  CheckCircle2,
  Shield,
  ShoppingBag,
  User,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import type { ClientType, DriverContractType, UserRole, ZoneId } from "@/lib/types";

export const Route = createFileRoute("/connexion")({
  head: () => ({
    meta: [{ title: "Connexion & Inscription — AS Livraison" }],
  }),
  component: ConnexionPage,
});

function ConnexionPage() {
  const { state, login, quickLogin, registerClient, registerDriver } = useAppStore();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"login" | "client" | "driver">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  // Client registration
  const [cliName, setCliName] = useState("");
  const [cliPhone, setCliPhone] = useState("+225 ");
  const [cliType, setCliType] = useState<ClientType>("PARTICULIER");
  const [cliCommune, setCliCommune] = useState("Koumassi");
  const [cliAddress, setCliAddress] = useState("");
  const [cliUsername, setCliUsername] = useState("");
  const [cliPassword, setCliPassword] = useState("");

  // Driver registration
  const [fullName, setFullName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [phone, setPhone] = useState("+225 ");
  const [contractType, setContractType] = useState<DriverContractType>("INDEPENDANT");
  const [vehicleInfo, setVehicleInfo] = useState("");
  const [zonePreference, setZonePreference] = useState<ZoneId>("ZONE_1");
  const [registerSuccess, setRegisterSuccess] = useState(false);

  const redirectForRole = (role: UserRole) => {
    if (role === "DRIVER") navigate({ to: "/livreur" });
    else if (role === "CLIENT") navigate({ to: "/client" });
    else navigate({ to: "/dispatch" });
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = login(username, password);
    if (!res.ok) {
      setError(res.error ?? "Connexion impossible.");
      return;
    }
    redirectForRole(res.user?.role ?? "CLIENT");
  };

  const handleQuickLogin = (userId: string, role: UserRole) => {
    quickLogin(userId);
    redirectForRole(role);
  };

  const handleClientRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const res = registerClient({
      fullName: cliName,
      phone: cliPhone,
      clientType: cliType,
      defaultCommune: cliCommune,
      defaultAddress: cliAddress,
      username: cliUsername,
      password: cliPassword,
    });
    if (!res.ok) {
      setError(res.error ?? "Inscription client impossible.");
      return;
    }
    navigate({ to: "/client" });
  };

  const handleDriverRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!fullName.trim() || !regUsername.trim() || !regPassword.trim() || !phone.trim()) {
      setError("Veuillez renseigner tous les champs obligatoires.");
      return;
    }
    const res = registerDriver({
      fullName,
      username: regUsername,
      password: regPassword,
      phone,
      contractType,
      vehicleInfo: vehicleInfo || "Moto personnelle",
      zonePreference,
    });
    if (!res.ok) {
      setError(res.error ?? "Inscription impossible.");
      return;
    }
    setRegisterSuccess(true);
    setFullName("");
    setRegUsername("");
    setRegPassword("");
    setVehicleInfo("");
  };

  const clientAccounts = state.users.filter((u) => u.role === "CLIENT" && u.status === "ACTIVE");
  const staffAccounts = state.users.filter((u) => u.role === "ADMIN" || u.role === "OPERATOR");
  const driverAccounts = state.users
    .filter((u) => u.role === "DRIVER" && u.status === "ACTIVE")
    .slice(0, 3);

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b bg-card/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link to="/">
                <ArrowLeft className="size-4" /> <span className="hidden sm:inline">Retour à l'accueil</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          <div className="mb-6 grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
            {[
              { id: "login" as const, label: "Connexion", icon: UserCheck },
              { id: "client" as const, label: "Compte Client", icon: UserPlus },
              { id: "driver" as const, label: "Devenir Livreur", icon: Bike },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError("");
                  setRegisterSuccess(false);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  tab === item.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                }`}
              >
                <item.icon className="size-4" />
                {item.label}
              </button>
            ))}
          </div>

          {tab === "login" && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold">Connexion à AS Livraison</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Accédez à votre espace Client, Opérateur, Administrateur ou Livreur.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Identifiant</label>
                <Input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex: abidjanchic, mariam, dispatch, admin, koffi"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Mot de passe</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full shadow-glow">
                Se connecter
              </Button>
            </form>
          )}

          {tab === "client" && (
            <form onSubmit={handleClientRegister} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold">Créer un compte Client</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Commandez des livraisons en ligne, suivez tous vos colis et discutez avec vos
                  livreurs.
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
                    onClick={() => setCliType(item.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border p-3 text-xs font-semibold ${
                      cliType === item.id
                        ? "border-primary bg-accent text-accent-foreground"
                        : "bg-background text-muted-foreground"
                    }`}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Nom complet / Boutique *</label>
                  <Input
                    value={cliName}
                    onChange={(e) => setCliName(e.target.value)}
                    placeholder="Ex: Ma Boutique Abidjan"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Téléphone *</label>
                  <Input
                    value={cliPhone}
                    onChange={(e) => setCliPhone(e.target.value)}
                    placeholder="+225 07..."
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Commune</label>
                  <Input
                    value={cliCommune}
                    onChange={(e) => setCliCommune(e.target.value)}
                    placeholder="Koumassi, Cocody..."
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Adresse par défaut</label>
                  <Input
                    value={cliAddress}
                    onChange={(e) => setCliAddress(e.target.value)}
                    placeholder="Rue, point de repère"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Identifiant *</label>
                  <Input
                    value={cliUsername}
                    onChange={(e) => setCliUsername(e.target.value)}
                    placeholder="ex: maboutique"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Mot de passe *</label>
                  <Input
                    type="password"
                    value={cliPassword}
                    onChange={(e) => setCliPassword(e.target.value)}
                    placeholder="Minimum 3 caractères"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full shadow-glow">
                Créer mon compte client
              </Button>
            </form>
          )}

          {tab === "driver" && (
            <form onSubmit={handleDriverRegister} className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-bold">Inscription Livreur</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Votre profil sera activé après validation par le responsable (Section 5).
                </p>
              </div>

              {registerSuccess && (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                  <div>
                    <p className="font-semibold">Demande enregistrée</p>
                    <p className="text-xs">
                      Connectez-vous en tant qu'Administrateur dans l'espace Dispatch pour valider ce
                      nouveau compte livreur.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Nom complet *</label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Konan Jean"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Téléphone *</label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+225 07..."
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Identifiant *</label>
                  <Input
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="jean.konan"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Mot de passe *</label>
                  <Input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Créer un mot de passe"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Statut</label>
                  <select
                    value={contractType}
                    onChange={(e) => setContractType(e.target.value as DriverContractType)}
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="INDEPENDANT">Particulier indépendant</option>
                    <option value="SALARIE">Salarié AS Livraison</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Zone habituelle</label>
                  <select
                    value={zonePreference}
                    onChange={(e) => setZonePreference(e.target.value as ZoneId)}
                    className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
                  >
                    <option value="ZONE_1">Zone 1 (Koumassi / Marcory)</option>
                    <option value="ZONE_2">Zone 2 (Plateau / Cocody)</option>
                    <option value="ZONE_3">Zone 3 (Yopougon / Abobo)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Véhicule / immatriculation</label>
                <Input
                  value={vehicleInfo}
                  onChange={(e) => setVehicleInfo(e.target.value)}
                  placeholder="Moto Yamaha · Plaque AA-000-CI"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" size="lg" className="w-full">
                Envoyer ma demande
              </Button>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          <div className={cn("rounded-3xl border bg-card p-6 shadow-sm", !DEMO_MODE && "hidden")} hidden={!DEMO_MODE}>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <Shield className="size-5 text-primary" /> Accès rapide (Démonstration)
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Mot de passe par défaut : <code className="rounded bg-muted px-1 py-0.5">123</code>.
              Testez immédiatement chaque interface :
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Clients
                </p>
                <div className="space-y-2">
                  {clientAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleQuickLogin(acc.id, acc.role)}
                      className="flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition-colors hover:border-primary hover:bg-accent/50"
                    >
                      <div>
                        <p className="font-semibold">{acc.fullName}</p>
                        <p className="text-muted-foreground">
                          @{acc.username} · {acc.clientType}
                        </p>
                      </div>
                      <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-semibold text-primary">
                        Espace client
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Dispatch & Administration
                </p>
                <div className="space-y-2">
                  {staffAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleQuickLogin(acc.id, acc.role)}
                      className="flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition-colors hover:border-primary hover:bg-accent/50"
                    >
                      <div>
                        <p className="font-semibold">{acc.fullName}</p>
                        <p className="text-muted-foreground">
                          @{acc.username} · {acc.role === "ADMIN" ? "Administrateur" : "Opérateur"}
                        </p>
                      </div>
                      <span className="rounded-lg bg-secondary px-2.5 py-1 font-semibold text-secondary-foreground">
                        Dispatch
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Livreurs
                </p>
                <div className="space-y-2">
                  {driverAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleQuickLogin(acc.id, acc.role)}
                      className="flex w-full items-center justify-between rounded-xl border p-2.5 text-left text-xs transition-colors hover:border-primary hover:bg-accent/50"
                    >
                      <div>
                        <p className="font-semibold">{acc.fullName}</p>
                        <p className="text-muted-foreground">
                          @{acc.username} · {acc.vehicleInfo}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2.5 py-1 font-semibold">
                        <Bike className="size-3.5" /> App
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
