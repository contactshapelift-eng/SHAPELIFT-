import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) return null;

  // Compact header button appears when native prompt or iOS install is relevant
  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'card'
            ? 'w-full flex items-center justify-center gap-2 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 text-[#07452C] dark:text-[#E4F0E4] px-4 py-3 text-sm font-medium min-h-[44px] hover:opacity-90 transition-opacity'
            : 'inline-flex items-center gap-2 rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 bg-white/80 dark:bg-[#0C291C]/80 px-3 py-2 text-xs font-medium text-[#07452C] dark:text-[#E4F0E4] min-h-[40px] whitespace-nowrap shrink-0 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/40 transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Installer sur l’écran d’accueil</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/15 p-6 shadow-xl text-[#07452C] dark:text-[#F4F7F2]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#1B6849] dark:text-[#E8774E]" />
                <h3 id="pwa-install-title" className="text-lg font-semibold">
                  {isIOS ? 'Installer sur iPhone / iPad' : 'Installer SHAPELIFT'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#07452C]/70 dark:text-[#E4F0E4]/70 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#1B6849]/30"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-[#07452C]/85 dark:text-[#E4F0E4]/85 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#E8774E]">1.</span>
                  <span>
                    Appuie sur l’icône <Share className="inline w-4 h-4 mx-0.5" />{' '}
                    <strong>Partager</strong> dans la barre Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#E8774E]">2.</span>
                  <span>
                    Fais défiler puis touche <strong>Sur l’écran d’accueil</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-[#07452C]/85 dark:text-[#E4F0E4]/85 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#E8774E]">1.</span>
                  <span>
                    Ouvre le menu du navigateur (<strong>⋮</strong> sur Android/Chrome ou l’icône d’installation dans la barre d’adresse sur ordinateur).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#E8774E]">2.</span>
                  <span>
                    Choisis <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong> pour profiter du mode hors ligne.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] py-3 text-sm font-medium min-h-[44px]"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
