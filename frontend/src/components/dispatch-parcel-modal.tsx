import { useEffect, useState } from "react";
import { Upload, X } from "lucide-react";
import { useAppStore, type CreateParcelInput } from "@/lib/store";
import type { DeliverySpeed, Parcel, ParcelType, PaymentMethod, ZoneId } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { calculateTariff, PAYMENT_METHOD_LABELS } from "@/lib/workflow";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ParcelFormModal({
  editingParcel,
  onClose,
  onCreated,
}: {
  editingParcel: Parcel | null;
  onClose: () => void;
  onCreated: (parcel: Parcel) => void;
}) {
  const { state, createParcel, updateParcelBeforePickup } = useAppStore();
  const activeDrivers = state.users.filter((u) => u.role === "DRIVER" && u.status === "ACTIVE");

  const [type, setType] = useState<ParcelType>(editingParcel?.type ?? "COLIS");
  const [weightKg, setWeightKg] = useState(String(editingParcel?.weightKg ?? 1.5));
  const [sizeLabel, setSizeLabel] = useState(editingParcel?.sizeLabel ?? "Moyen");
  const [zone, setZone] = useState<ZoneId>(editingParcel?.zone ?? "ZONE_1");
  const [speed, setSpeed] = useState<DeliverySpeed>(editingParcel?.speed ?? "STANDARD");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingParcel?.paymentMethod ?? "A_LA_LIVRAISON",
  );
  const [isPaid, setIsPaid] = useState(editingParcel?.isPaid ?? false);
  const [fragile, setFragile] = useState(editingParcel?.fragile ?? false);
  const [urgent, setUrgent] = useState(editingParcel?.urgent ?? false);
  const [remarks, setRemarks] = useState(editingParcel?.remarks ?? "");
  const [driverId, setDriverId] = useState<string>(editingParcel?.assignedDriverId ?? "");

  const [senderName, setSenderName] = useState(editingParcel?.sender.name ?? "");
  const [senderPhone, setSenderPhone] = useState(editingParcel?.sender.phone ?? "+225 ");
  const [senderAddress, setSenderAddress] = useState(editingParcel?.sender.address ?? "");
  const [senderCommune, setSenderCommune] = useState(editingParcel?.sender.commune ?? "Koumassi");

  const [recName, setRecName] = useState(editingParcel?.recipient.name ?? "");
  const [recPhone, setRecPhone] = useState(editingParcel?.recipient.phone ?? "+225 ");
  const [recPhone2, setRecPhone2] = useState(editingParcel?.recipient.secondaryPhone ?? "");
  const [recAddress, setRecAddress] = useState(editingParcel?.recipient.address ?? "");
  const [recCommune, setRecCommune] = useState(editingParcel?.recipient.commune ?? "Koumassi");
  const [error, setError] = useState("");

  useEffect(() => {
    if (paymentMethod === "A_EXPEDITION") setIsPaid(true);
  }, [paymentMethod]);

  const numericWeight = Math.max(0.1, Number(weightKg) || 1);
  const calculatedPrice = calculateTariff(zone, numericWeight, speed, state.pricingRules);

  const driverLoad = (id: string) =>
    state.parcels.filter(
      (p) => p.assignedDriverId === id && p.status !== "LIVRE" && p.status !== "RETOURNE",
    ).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!senderName.trim() || !senderPhone.trim() || !recName.trim() || !recPhone.trim() || !recAddress.trim()) {
      setError("Veuillez remplir les champs obligatoires de l'expéditeur et du destinataire.");
      return;
    }

    if (editingParcel) {
      const res = updateParcelBeforePickup(editingParcel.id, {
        weightKg: numericWeight,
        zone,
        speed,
        paymentMethod,
        fragile,
        urgent,
        remarks,
        sender: {
          name: senderName.trim(),
          phone: senderPhone.trim(),
          address: senderAddress.trim(),
          commune: senderCommune.trim(),
        },
        recipient: {
          name: recName.trim(),
          phone: recPhone.trim(),
          secondaryPhone: recPhone2.trim() || undefined,
          address: recAddress.trim(),
          commune: recCommune.trim(),
        },
      });
      if (!res.ok) {
        setError(res.error ?? "Modification impossible.");
        return;
      }
      onClose();
      return;
    }

    const created = createParcel({
      type,
      weightKg: numericWeight,
      sizeLabel,
      remarks,
      fragile,
      urgent,
      zone,
      speed,
      paymentMethod,
      isPaid,
      sender: {
        name: senderName.trim(),
        phone: senderPhone.trim(),
        address: senderAddress.trim() || "Koumassi",
        commune: senderCommune.trim(),
      },
      recipient: {
        name: recName.trim(),
        phone: recPhone.trim(),
        secondaryPhone: recPhone2.trim() || undefined,
        address: recAddress.trim(),
        commune: recCommune.trim(),
      },
      assignedDriverId: driverId || null,
    });
    onCreated(created);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-card p-6 shadow-elegant"
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-display text-xl font-bold">
            {editingParcel
              ? `Modifier ${editingParcel.trackingCode}`
              : "Enregistrer un nouveau colis"}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="space-y-3 rounded-xl border p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Expéditeur (BF-EN-01)
            </p>
            <Input
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Nom / Boutique *"
            />
            <Input
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="Téléphone *"
            />
            <Input
              value={senderCommune}
              onChange={(e) => setSenderCommune(e.target.value)}
              placeholder="Commune (ex: Marcory)"
            />
            <Input
              value={senderAddress}
              onChange={(e) => setSenderAddress(e.target.value)}
              placeholder="Adresse / repère"
            />
          </div>

          <div className="space-y-3 rounded-xl border p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Destinataire (BF-EN-01 / 07)
            </p>
            <Input
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              placeholder="Nom complet *"
            />
            <Input
              value={recPhone}
              onChange={(e) => setRecPhone(e.target.value)}
              placeholder="Téléphone principal *"
            />
            <Input
              value={recPhone2}
              onChange={(e) => setRecPhone2(e.target.value)}
              placeholder="2e téléphone (optionnel)"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={recCommune}
                onChange={(e) => setRecCommune(e.target.value)}
                placeholder="Commune *"
              />
              <Input
                value={recAddress}
                onChange={(e) => setRecAddress(e.target.value)}
                placeholder="Adresse / repère *"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div>
            <label className="text-xs font-medium">Type (BF-EN-02)</label>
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
            <label className="text-xs font-medium">Zone tarifaire</label>
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value as ZoneId)}
              className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
            >
              {state.pricingRules.map((r) => (
                <option key={r.zone} value={r.zone}>
                  {r.label}
                </option>
              ))}
            </select>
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

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium">Mode de paiement (BF-EN-05, hors ligne)</label>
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
          {!editingParcel && (
            <div>
              <label className="text-xs font-medium">Affecter un livreur (optionnel)</label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-input bg-card px-3 text-sm"
              >
                <option value="">— Laisser en attente —</option>
                {activeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({driverLoad(d.id)} course(s) active(s))
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Input
            value={sizeLabel}
            onChange={(e) => setSizeLabel(e.target.value)}
            placeholder="Taille (Petit, Moyen, Enveloppe A4...)"
          />
          <Input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Remarques (repère, instructions...)"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-5 text-sm">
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
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isPaid}
              onChange={(e) => setIsPaid(e.target.checked)}
              className="size-4 accent-primary"
            />
            Déjà réglé
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted p-4">
          <div>
            <p className="text-xs text-muted-foreground">Tarif calculé automatiquement (BF-EN-04)</p>
            <p className="font-display text-2xl font-bold text-primary">
              {formatCurrency(calculatedPrice)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit">
              {editingParcel ? "Enregistrer les modifications" : "Créer & générer le code"}
            </Button>
          </div>
        </div>

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
      </form>
    </div>
  );
}

export function BatchImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const { importParcelsBatch } = useAppStore();
  const [rawText, setRawText] = useState(
    "Boutique Yopougon;+22507001122;Awa Koné;+22505443322;Koumassi;ZONE_1;2;EXPRESS\nIvoire E-Shop;+22501223344;Paul Kouadio;+22507889900;Cocody;ZONE_2;1;STANDARD",
  );

  const handleImport = () => {
    const lines = rawText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const rows: CreateParcelInput[] = lines.map((line) => {
      const [senderName, senderPhone, recName, recPhone, recCommune, zoneRaw, weightRaw, speedRaw] =
        line.split(";").map((s) => s?.trim() ?? "");
      const zone: ZoneId =
        zoneRaw === "ZONE_2" || zoneRaw === "ZONE_3" ? zoneRaw : "ZONE_1";
      const speed: DeliverySpeed = speedRaw === "EXPRESS" ? "EXPRESS" : "STANDARD";
      return {
        type: "COLIS",
        weightKg: Number(weightRaw) || 1,
        sizeLabel: "Standard",
        remarks: "Import en lot e-commerce",
        fragile: false,
        urgent: speed === "EXPRESS",
        zone,
        speed,
        paymentMethod: "A_LA_LIVRAISON",
        isPaid: false,
        sender: {
          name: senderName || "Client Pro",
          phone: senderPhone || "+225 07 00 00 00",
          address: "Abidjan",
          commune: "Marcory",
        },
        recipient: {
          name: recName || "Destinataire",
          phone: recPhone || "+225 05 00 00 00",
          address: recCommune || "Abidjan",
          commune: recCommune || "Koumassi",
        },
      };
    });

    const created = importParcelsBatch(rows);
    onImported(created.length);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-card p-6 shadow-elegant">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold">
            <Upload className="size-5 text-primary" /> Enregistrement en lot (BF-EN-09)
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Collez une ligne par colis au format :{" "}
          <code>Expéditeur;TélExp;Destinataire;TélDest;Commune;ZONE_1|ZONE_2|ZONE_3;PoidsKg;STANDARD|EXPRESS</code>
        </p>
        <textarea
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          rows={6}
          className="mt-3 w-full rounded-xl border border-input bg-background p-3 font-mono text-xs"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="button" onClick={handleImport}>
            Importer les colis
          </Button>
        </div>
      </div>
    </div>
  );
}
