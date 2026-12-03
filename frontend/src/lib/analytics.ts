import { chart } from "@/components/charts";
import type { Parcel, PricingRule, UserAccount } from "./types";
import { PAYMENT_METHOD_LABELS } from "./workflow";

const dayKey = (d: Date) => d.toDateString();

export function lastDays(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - (n - 1 - i));
    return d;
  });
}

const deliveredAt = (p: Parcel) => p.history.find((h) => h.status === "LIVRE")?.timestamp;

export function buildAnalytics(parcels: Parcel[], drivers: UserAccount[], rules: PricingRule[], days = 7) {
  const range = lastDays(days);
  const labels = range.map((d) => d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" }).replace(".", ""));
  const created = range.map((d) => parcels.filter((p) => dayKey(new Date(p.createdAt)) === dayKey(d)).length);
  const delivered = range.map(
    (d) => parcels.filter((p) => { const t = deliveredAt(p); return t && dayKey(new Date(t)) === dayKey(d); }).length,
  );
  const revenueByDay = range.map((d) =>
    parcels.filter((p) => { const t = deliveredAt(p); return t && dayKey(new Date(t)) === dayKey(d); }).reduce((s, p) => s + p.priceFcfa, 0),
  );

  const count = (f: (p: Parcel) => boolean) => parcels.filter(f).length;
  const inProgress = ["AFFECTE", "COLLECTE", "EN_TRANSIT", "EN_COURS_LIVRAISON"];
  const statusSlices = [
    { label: "À affecter", value: count((p) => p.status === "ENREGISTRE"), color: chart(4) },
    { label: "En cours", value: count((p) => inProgress.includes(p.status)), color: chart(1) },
    { label: "Livrés", value: count((p) => p.status === "LIVRE"), color: chart(2) },
    { label: "Incidents", value: count((p) => ["DESTINATAIRE_INJOIGNABLE", "ECHEC_LIVRAISON"].includes(p.status)), color: chart(5) },
    { label: "Retournés", value: count((p) => p.status === "RETOURNE"), color: chart(6) },
  ];

  const done = statusSlices[2].value;
  const failed = statusSlices[3].value + statusSlices[4].value;
  const successRate = done + failed ? Math.round((done / (done + failed)) * 100) : 100;
  const revenueDelivered = parcels.filter((p) => p.status === "LIVRE").reduce((s, p) => s + p.priceFcfa, 0);

  const zoneRows = rules.map((r, i) => ({
    label: r.label,
    value: parcels.filter((p) => p.zone === r.zone).length,
    color: chart(((i % 3) + 1) as 1),
  }));

  const paymentSlices = (Object.keys(PAYMENT_METHOD_LABELS) as (keyof typeof PAYMENT_METHOD_LABELS)[]).map((k, i) => ({
    label: PAYMENT_METHOD_LABELS[k].replace(/ \(.*\)/, ""),
    value: parcels.filter((p) => p.paymentMethod === k).reduce((s, p) => s + p.priceFcfa, 0),
    color: chart(((i % 6) + 1) as 1),
  }));

  const driverRows = drivers.map((d) => ({
    name: d.fullName.split(" ")[0],
    delivered: count((p) => p.assignedDriverId === d.id && p.status === "LIVRE"),
    active: count((p) => p.assignedDriverId === d.id && p.status !== "LIVRE" && p.status !== "RETOURNE"),
  }));

  return { labels, created, delivered, revenueByDay, statusSlices, successRate, revenueDelivered, zoneRows, paymentSlices, driverRows };
}
