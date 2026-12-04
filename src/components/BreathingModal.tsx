import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { triggerHaptic } from '../lib/haptics';

interface BreathingModalProps {
  open: boolean;
  onClose: () => void;
}

const TOTAL_SECONDS = 120;

export const BreathingModal: React.FC<BreathingModalProps> = ({ open, onClose }) => {
  const [elapsed, setElapsed] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const cycleIndex = Math.min(12, Math.floor(elapsed / 10) + 1);
  const cyclePos = elapsed % 10; // 0..3 = inhale (4s), 4..9 = exhale (6s)
  const isInhale = cyclePos < 4;
  const phaseRemaining = isInhale ? 4 - cyclePos : 10 - cyclePos;
  const remainingTotal = Math.max(0, TOTAL_SECONDS - elapsed);
  const progressPct = Math.min(100, Math.round((elapsed / TOTAL_SECONDS) * 100));

  useEffect(() => {
    if (!open) {
      setElapsed(0);
      window.speechSynthesis?.cancel();
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    const timer = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= TOTAL_SECONDS) {
          triggerHaptic('success');
          return TOTAL_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);

    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(timer);
      window.speechSynthesis?.cancel();
    };
  }, [open]);

  useEffect(() => {
    if (!open || elapsed >= TOTAL_SECONDS) return;
    if (cyclePos === 0 || cyclePos === 4) {
      triggerHaptic('breath');
      if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          cyclePos === 0 ? 'Inspire doucement pendant quatre secondes' : 'Expire lentement pendant six secondes'
        );
        utter.lang = 'fr-FR';
        utter.rate = 0.88;
        window.speechSynthesis.speak(utter);
      }
    }
  }, [open, cyclePos, elapsed, voiceEnabled]);

  if (!open) return null;

  const mins = Math.floor(remainingTotal / 60);
  const secs = String(remainingTotal % 60).padStart(2, '0');
  const finished = elapsed >= TOTAL_SECONDS;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07452C]/96 dark:bg-[#061810]/98 text-[#FBFCF6] flex flex-col justify-between p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Respirer 2 minutes"
    >
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          className="min-h-[44px] rounded-2xl bg-[#FBFCF6]/12 px-4 py-2 text-xs font-medium inline-flex items-center gap-2 hover:bg-[#FBFCF6]/20 transition-colors"
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{voiceEnabled ? 'Guidage vocal actif' : 'Guidage vocal (désactivé)'}</span>
        </button>

        <span className="text-sm font-medium tabular-nums text-[#E4F0E4]">
          {mins}:{secs}
        </span>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#FBFCF6]/12 flex items-center justify-center hover:bg-[#FBFCF6]/20 transition-colors"
          aria-label="Fermer la respiration"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center text-center">
        {finished ? (
          <div className="space-y-4 max-w-sm">
            <h2 className="text-3xl font-semibold">Deux minutes de calme</h2>
            <p className="text-sm text-[#E4F0E4]/85 leading-relaxed">
              Prends un instant pour ressentir le relâchement dans tes épaules et ton souffle.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 min-h-[48px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-8 py-3 text-sm font-medium"
            >
              Revenir à ma journée
            </button>
          </div>
        ) : (
          <>
            <div className="relative w-64 h-64 flex items-center justify-center">
              <motion.div
                animate={{
                  scale: isInhale ? 1.28 : 0.72,
                  opacity: isInhale ? 0.94 : 0.56,
                }}
                transition={{
                  duration: isInhale ? 4 : 6,
                  ease: 'easeInOut',
                }}
                className="w-44 h-44 rounded-full bg-gradient-to-br from-[#E4F0E4] via-[#7CC6A2] to-[#1B6849] shadow-2xl"
              />
              <span className="absolute text-3xl font-semibold tabular-nums text-[#07452C]">
                {phaseRemaining}
              </span>
            </div>

            <h2 className="mt-8 text-2xl sm:text-3xl font-semibold">
              {isInhale ? 'Inspire doucement' : 'Expire lentement'}
            </h2>
            <p className="mt-2 text-sm text-[#E4F0E4]/80">
              {isInhale ? '4 secondes · laisse le ventre se gonfler' : '6 secondes · relâche les épaules'}
            </p>

            <div className="mt-6 w-full max-w-xs space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-[#FBFCF6]/15 overflow-hidden">
                <div
                  className="h-full bg-[#E8774E] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="text-xs text-[#E4F0E4]/70 tabular-nums">
                Cycle {cycleIndex} / 12
              </div>
            </div>
          </>
        )}
      </div>

      <p className="text-center text-xs text-[#E4F0E4]/65">
        Cohérence apaisante · 4 s d’inspiration, 6 s d’expiration
      </p>
    </div>
  );
};
