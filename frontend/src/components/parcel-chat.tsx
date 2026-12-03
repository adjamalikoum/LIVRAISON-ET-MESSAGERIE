import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Clock3, ImagePlus, Lock, Send, Wifi, WifiOff } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { MessageDeliveryState, Parcel } from "@/lib/types";
import { compressImageFile, formatTime } from "@/lib/utils";
import { isConversationClosed, PRESET_DRIVER_MESSAGES } from "@/lib/workflow";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

function DeliveryStateIcon({ state }: { state: MessageDeliveryState }) {
  if (state === "PENDING_OFFLINE") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-amber-200">
        <Clock3 className="size-3" /> En attente
      </span>
    );
  }
  if (state === "READ") {
    return <CheckCheck className="size-3.5 text-sky-300" aria-label="Lu" />;
  }
  if (state === "DELIVERED") {
    return <CheckCheck className="size-3.5 opacity-75" aria-label="Reçu" />;
  }
  return <Check className="size-3.5 opacity-75" aria-label="Envoyé" />;
}

export function ParcelChat({
  parcel,
  viewerRole,
  fill = false,
}: {
  parcel: Parcel;
  viewerRole: "CLIENT" | "DRIVER";
  fill?: boolean;
}) {
  const { state, isOnline, sendChatMessage, markConversationRead } = useAppStore();
  const [text, setText] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const conversationMessages = state.messages.filter((m) => m.parcelId === parcel.id);
  const closed = isConversationClosed(parcel.status);
  const counterpartOnline =
    viewerRole === "CLIENT"
      ? Boolean(parcel.assignedDriverId) && (state.driverPresenceByParcel[parcel.id] ?? true) && isOnline
      : isOnline;

  useEffect(() => {
    markConversationRead(parcel.id, viewerRole);
  }, [parcel.id, viewerRole, conversationMessages.length, markConversationRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversationMessages.length]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    compressImageFile(file).then(setPhotoPreview).catch(() => setError("Photo illisible, réessayez."));
  };

  const handleSend = (msgText: string) => {
    setError(null);
    const res = sendChatMessage(parcel.id, viewerRole, msgText, {
      photoDataUrl: photoPreview,
    });
    if (!res.ok) {
      setError(res.error ?? "Impossible d'envoyer le message.");
      return;
    }
    setText("");
    setPhotoPreview(undefined);
  };

  if (!parcel.assignedDriverId) {
    return (
      <div className="rounded-2xl border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        La messagerie s'activera automatiquement dès qu'un livreur sera affecté à ce colis.
      </div>
    );
  }

  return (
    <div className={`flex flex-col overflow-hidden rounded-2xl border bg-card ${fill ? "h-full min-h-0" : ""}`}>
      <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
        <div>
          <p className="text-sm font-semibold">
            {viewerRole === "CLIENT"
              ? `Livreur : ${parcel.assignedDriverName}`
              : `Client : ${parcel.recipient.name}`}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {counterpartOnline ? (
              <>
                <Wifi className="size-3 text-emerald-600" />
                Canal temps réel actif (WSS)
              </>
            ) : (
              <>
                <WifiOff className="size-3 text-amber-600" />
                Hors ligne — synchronisation automatique au retour du réseau
              </>
            )}
          </p>
        </div>
        {closed && (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <Lock className="size-3" /> Conversation clôturée
          </span>
        )}
      </div>

      <div className={`space-y-3 overflow-y-auto bg-background/50 p-4 ${fill ? "min-h-0 flex-1 sm:p-6" : "max-h-80 min-h-[220px]"}`}>
        {conversationMessages.length === 0 && (
          <p className="py-8 text-center text-xs text-muted-foreground">
            Aucun message pour le moment. Écrivez pour préciser un point de repère ou une disponibilité.
          </p>
        )}

        {conversationMessages.map((msg) => {
          const isMine = msg.senderRole === viewerRole;
          return (
            <div key={msg.id} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
              <span className="mb-1 text-[11px] text-muted-foreground">
                {msg.senderName} · {formatTime(msg.createdAt)}
              </span>
              <div
                className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                  isMine
                    ? "rounded-br-sm bg-secondary text-secondary-foreground"
                    : "rounded-bl-sm border bg-card text-card-foreground"
                }`}
              >
                {msg.photoDataUrl && (
                  <img
                    src={msg.photoDataUrl}
                    alt="Pièce jointe"
                    className="mb-2 max-h-44 rounded-xl object-cover"
                  />
                )}
                {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                {isMine && (
                  <div className="mt-1 flex justify-end">
                    <DeliveryStateIcon state={msg.deliveryState} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {!closed && viewerRole === "DRIVER" && (
        <div className="flex gap-1.5 overflow-x-auto border-t bg-muted/20 px-3 py-2">
          {PRESET_DRIVER_MESSAGES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleSend(preset)}
              className="shrink-0 rounded-full border bg-card px-2.5 py-1 text-xs text-foreground transition-colors hover:border-primary hover:text-primary"
            >
              {preset}
            </button>
          ))}
        </div>
      )}

      {photoPreview && (
        <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2">
          <div className="flex items-center gap-2">
            <img src={photoPreview} alt="Aperçu" className="size-10 rounded-lg object-cover" />
            <span className="text-xs text-muted-foreground">Photo prête à l'envoi</span>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPhotoPreview(undefined)}>
            Retirer
          </Button>
        </div>
      )}

      {error && <p className="px-4 pt-2 text-xs text-destructive">{error}</p>}

      {!closed && (
        <form
          className="flex items-center gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(text);
          }}
        >
          <label className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border bg-card text-muted-foreground hover:bg-muted hover:text-foreground">
            <ImagePlus className="size-4" />
            <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </label>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              isOnline
                ? "Écrire un message..."
                : "Hors ligne : le message sera mis en file d'attente..."
            }
          />
          <Button type="submit" size="icon" aria-label="Envoyer">
            <Send className="size-4" />
          </Button>
        </form>
      )}
    </div>
  );
}
