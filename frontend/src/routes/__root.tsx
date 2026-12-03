import { HeadContent, Outlet, createRootRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { AppProvider, useAppStore } from "@/lib/store";

function GlobalNetworkBar() {
  const { isOnline, state, flushSyncQueue, toggleSimulatedOffline } = useAppStore();

  if (isOnline && state.syncQueue.length === 0) return null;

  return (
    <div role="status" aria-live="polite" className="no-print sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-xs font-medium text-slate-950">
      <div className="flex items-center gap-2">
        <WifiOff className="size-4" />
        {!isOnline ? (
          <span>
            Mode hors ligne actif — vos mises à jour, preuves et messages sont enregistrés localement
            ({state.syncQueue.length} en attente).
          </span>
        ) : (
          <span>{state.syncQueue.length} élément(s) en attente de synchronisation…</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {state.simulatedOffline && (
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            className="rounded-lg bg-slate-950 px-2.5 py-1 text-white hover:bg-slate-800"
          >
            Rétablir le réseau
          </button>
        )}
        {isOnline && state.syncQueue.length > 0 && (
          <button
            type="button"
            onClick={flushSyncQueue}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2.5 py-1 text-white"
          >
            <RefreshCw className="size-3" /> Synchroniser
          </button>
        )}
      </div>
    </div>
  );
}

function StorageAlert() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(true);
    window.addEventListener("asl:storage-error", on);
    return () => window.removeEventListener("asl:storage-error", on);
  }, []);
  if (!full) return null;
  return (
    <div role="alert" className="no-print sticky top-0 z-50 flex items-start gap-2 bg-red-600 px-4 py-2.5 text-sm font-medium text-white">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>Le stockage de l'appareil est plein : les dernières données n'ont pas été enregistrées. Synchronisez puis libérez de l'espace.</span>
    </div>
  );
}

export const Route = createRootRoute({
  component: () => (
    <AppProvider>
      <HeadContent />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-secondary focus:px-4 focus:py-2 focus:text-white">
        Aller au contenu
      </a>
      <StorageAlert />
      <GlobalNetworkBar />
      <div id="contenu">
        <Outlet />
      </div>
    </AppProvider>
  ),
});
