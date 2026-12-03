import { Printer, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { Parcel } from "@/lib/types";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { PAYMENT_METHOD_LABELS } from "@/lib/workflow";
import { Button } from "./ui/button";

export function ParcelLabelModal({
  parcel,
  onClose,
}: {
  parcel: Parcel;
  onClose: () => void;
}) {
  const trackingUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/suivi/${parcel.trackingCode}?token=${parcel.accessToken}`
      : `/suivi/${parcel.trackingCode}`;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-card p-6 shadow-elegant">
        <div className="no-print mb-4 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold">Étiquette colis (BF-EN-08)</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="rounded-xl border-2 border-dashed border-slate-400 bg-white p-5 text-slate-900">
          <div className="flex items-start justify-between border-b border-slate-200 pb-4">
            <div>
              <p className="font-display text-lg font-bold">AS LIVRAISON SARL</p>
              <p className="text-xs text-slate-500">Koumassi, Abidjan · {parcel.speed}</p>
              <p className="mt-2 font-mono text-xl font-bold tracking-wider">
                {parcel.trackingCode}
              </p>
            </div>
            <div className="rounded-lg border p-1.5">
              <QRCodeSVG value={trackingUrl} size={84} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold uppercase text-slate-500">Expéditeur</p>
              <p className="mt-1 font-semibold">{parcel.sender.name}</p>
              <p>{parcel.sender.commune}</p>
              <p>{parcel.sender.phone}</p>
            </div>
            <div>
              <p className="font-semibold uppercase text-slate-500">Destinataire</p>
              <p className="mt-1 font-semibold">{parcel.recipient.name}</p>
              <p>
                {parcel.recipient.address}, {parcel.recipient.commune}
              </p>
              <p>{parcel.recipient.phone}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
            <span>
              {parcel.type} · {parcel.weightKg} kg {parcel.fragile ? "· FRAGILE" : ""}{" "}
              {parcel.urgent ? "· URGENT" : ""}
            </span>
            <span className="font-semibold">
              {formatCurrency(parcel.priceFcfa)} ({PAYMENT_METHOD_LABELS[parcel.paymentMethod]})
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            Créé le {formatDateTime(parcel.createdAt)} · Code remise : {parcel.confirmationCodeExpected}
          </p>
        </div>

        <div className="no-print mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="size-4" /> Imprimer l'étiquette
          </Button>
        </div>
      </div>
    </div>
  );
}
