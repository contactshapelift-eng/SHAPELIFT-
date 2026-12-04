import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  RotateCcw,
  Timer,
  Utensils,
  X,
} from 'lucide-react';
import { Recipe } from '../types/app';
import { triggerHaptic } from '../lib/haptics';

interface CookingModeModalProps {
  recipe: Recipe | null;
  onClose: () => void;
}

function playKitchenBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 659.25;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // Ignore
      }
    }, 600);
  } catch {
    // Ignore
  }
}

export const CookingModeModal: React.FC<CookingModeModalProps> = ({ recipe, onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [portions, setPortions] = useState(1);
  const [showIngredients, setShowIngredients] = useState(false);
  const [timerLeft, setTimerLeft] = useState<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  useEffect(() => {
    if (!recipe) return;
    setStepIdx(0);
    setPortions(recipe.servings || 1);
    setShowIngredients(false);
    const firstTimer = recipe.steps[0]?.timerSec ?? null;
    setTimerLeft(firstTimer);
    setTimerRunning(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [recipe, onClose]);

  // Keep screen awake during Cooking Mode if browser supports Wake Lock
  useEffect(() => {
    if (!recipe) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const requestWake = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
          setWakeLockActive(true);
        }
      } catch {
        setWakeLockActive(false);
      }
    };
    void requestWake();
    return () => {
      setWakeLockActive(false);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [recipe]);

  useEffect(() => {
    if (!timerRunning || timerLeft === null) return;
    const interval = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setTimerRunning(false);
          playKitchenBell();
          triggerHaptic('success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerRunning, timerLeft]);

  if (!recipe) return null;

  const currentStep = recipe.steps[stepIdx];
  const scaleFactor = portions / Math.max(1, recipe.servings || 1);

  const goToStep = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(recipe.steps.length - 1, nextIdx));
    setStepIdx(bounded);
    const nextTimer = recipe.steps[bounded]?.timerSec ?? null;
    setTimerLeft(nextTimer);
    setTimerRunning(false);
    triggerHaptic('soft');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatQty = (qty: number) => {
    const scaled = qty * scaleFactor;
    return Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(1).replace('.0', '');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col justify-between overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Mode cuisine : ${recipe.title}`}
    >
      {/* Top Bar */}
      <header className="px-5 py-4 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-[#1B6849] dark:text-[#E8774E] font-medium">
            Mode cuisine · {recipe.category}
            {wakeLockActive ? ' · Écran maintenu allumé' : ''}
          </div>
          <h2 className="text-base sm:text-lg font-semibold truncate">{recipe.title}</h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
        >
          <X className="w-4 h-4" />
          <span>Quitter</span>
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 max-w-2xl mx-auto w-full px-5 py-6 flex flex-col justify-between gap-6">
        {/* Portion Scaler + Quick Ingredients Drawer */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-2xl bg-[#E4F0E4]/75 dark:bg-[#0C291C] px-3 py-1.5 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            <span className="text-xs font-medium">Portions</span>
            <button
              type="button"
              onClick={() => setPortions((p) => Math.max(1, p - 1))}
              className="h-9 w-9 rounded-xl bg-white dark:bg-[#061810] flex items-center justify-center"
              aria-label="Diminuer les portions"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-6 text-center text-sm font-semibold tabular-nums">{portions}</span>
            <button
              type="button"
              onClick={() => setPortions((p) => Math.min(8, p + 1))}
              className="h-9 w-9 rounded-xl bg-white dark:bg-[#061810] flex items-center justify-center"
              aria-label="Augmenter les portions"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowIngredients((v) => !v)}
            className="min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-4 text-xs font-medium inline-flex items-center gap-2"
          >
            <Utensils className="w-4 h-4" />
            <span>{showIngredients ? 'Masquer les ingrédients' : 'Voir les ingrédients'}</span>
          </button>
        </div>

        {showIngredients && (
          <div className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-2.5">
            <h3 className="text-sm font-semibold">
              Ingrédients pour {portions} portion{portions > 1 ? 's' : ''}
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              {recipe.ingredients.map((ing) => (
                <li
                  key={ing.name}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#FBFCF6] dark:bg-[#061810] px-3 py-2"
                >
                  <span>{ing.name}</span>
                  <span className="font-semibold tabular-nums text-[#1B6849] dark:text-[#E8774E]">
                    {formatQty(ing.qty)} {ing.unit}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Single Large Readable Step Card */}
        <div className="my-auto rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-10 shadow-sm space-y-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
            <span className="tabular-nums">
              Étape {stepIdx + 1} sur {recipe.steps.length}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums opacity-80">
              <Clock className="w-3.5 h-3.5" />
              {recipe.durationMin} min total
            </span>
          </div>

          <p className="text-xl sm:text-3xl font-medium leading-snug tracking-tight">
            {currentStep?.instruction}
          </p>

          {/* Integrated Step Timer when present */}
          {timerLeft !== null && (
            <div className="rounded-2xl bg-[#E4F0E4]/75 dark:bg-[#061810] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Timer className="w-5 h-5 text-[#E8774E]" />
                <div>
                  <div className="text-xs opacity-75">Minuteur de l’étape</div>
                  <div className="text-2xl font-semibold tabular-nums">
                    {formatTimer(timerLeft)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="min-h-[44px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold"
                >
                  {timerRunning ? 'Pause' : timerLeft === 0 ? 'Terminé !' : 'Lancer'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerLeft(currentStep?.timerSec ?? null);
                  }}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white dark:bg-[#0C291C] flex items-center justify-center"
                  aria-label="Réinitialiser le minuteur"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => goToStep(stepIdx - 1)}
            className="min-h-[52px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-5 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Précédent</span>
          </button>

          {stepIdx < recipe.steps.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStep(stepIdx + 1)}
              className="flex-1 sm:flex-none min-h-[52px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-8 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>Étape suivante</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('success');
                onClose();
              }}
              className="flex-1 sm:flex-none min-h-[52px] rounded-2xl bg-[#1B6849] dark:bg-[#E8774E] text-[#FBFCF6] px-8 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Bon appétit !</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
