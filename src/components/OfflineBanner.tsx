import React from 'react';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/offlineSync';

interface OfflineBannerProps {
  pendingCount: number;
  justSyncedCount: number;
  isSyncing: boolean;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  pendingCount,
  justSyncedCount,
  isSyncing,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline && !isSyncing && pendingCount === 0 && justSyncedCount === 0) {
    return null;
  }

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:right-auto sm:max-w-md z-40 rounded-2xl bg-[#07452C] dark:bg-[#0C291C] text-[#FBFCF6] border border-[#E8774E]/45 px-4 py-3 text-xs shadow-lg flex items-center gap-3"
      >
        <WifiOff className="w-4 h-4 text-[#E8774E] shrink-0" />
        <div className="leading-snug">
          <span className="font-semibold">Mode hors ligne :</span> tes recettes, ta liste de courses et ton plan du jour restent disponibles.
          {pendingCount > 0 && (
            <span className="block opacity-80 tabular-nums">
              {pendingCount} modification(s) seront synchronisées au retour du réseau.
            </span>
          )}
        </div>
      </div>
    );
  }

  if (isSyncing) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-5 left-4 z-40 rounded-2xl bg-[#07452C] text-[#FBFCF6] px-4 py-2.5 text-xs shadow-lg inline-flex items-center gap-2"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E8774E]" />
        <span>Synchronisation avec ton jardin…</span>
      </div>
    );
  }

  if (justSyncedCount > 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-5 left-4 z-40 rounded-2xl bg-[#1B6849] text-[#FBFCF6] px-4 py-2.5 text-xs shadow-lg inline-flex items-center gap-2"
      >
        <CheckCircle2 className="w-4 h-4 text-[#E4F0E4]" />
        <span className="tabular-nums">
          {justSyncedCount} modification(s) synchronisée(s) avec succès.
        </span>
      </div>
    );
  }

  return null;
};
