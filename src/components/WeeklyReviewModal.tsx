import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Sparkles, X } from 'lucide-react';
import { UserProfile, WeeklyReview } from '../types/app';
import { getIsoWeekKey } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';

interface WeeklyReviewModalProps {
  open: boolean;
  profile: UserProfile;
  existingReview?: WeeklyReview;
  onClose: () => void;
  onSave: (review: Omit<WeeklyReview, 'uid' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

const MOVEMENT_FEELS = [
  'Doux et agréable',
  'Régulier et motivant',
  'J’ai surtout pris soin de me reposer',
  'Un peu fatigant, j’adapte',
];

export const WeeklyReviewModal: React.FC<WeeklyReviewModalProps> = ({
  open,
  profile,
  existingReview,
  onClose,
  onSave,
}) => {
  const weekKey = getIsoWeekKey();
  const [step, setStep] = useState(0);
  const [energyScore, setEnergyScore] = useState(existingReview?.energyScore ?? 3);
  const [sleepScore, setSleepScore] = useState(existingReview?.sleepScore ?? 3);
  const [movementFeel, setMovementFeel] = useState(
    existingReview?.movementFeel || MOVEMENT_FEELS[0]
  );
  const [winText, setWinText] = useState(existingReview?.winText || '');
  const [nextIntention, setNextIntention] = useState(existingReview?.nextIntention || '');

  // Optional measurements: hidden by default and strictly unavailable in Gentle Mode
  const [revealMeasurements, setRevealMeasurements] = useState(false);
  const [weightInput, setWeightInput] = useState(
    existingReview?.optionalWeightKg ? String(existingReview.optionalWeightKg) : ''
  );
  const [waistInput, setWaistInput] = useState(
    existingReview?.optionalWaistCm ? String(existingReview.optionalWaistCm) : ''
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalSteps = profile.gentleMode ? 5 : 6;

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const parsedWeight =
        !profile.gentleMode && revealMeasurements && weightInput.trim()
          ? Number(weightInput.replace(',', '.'))
          : null;
      const parsedWaist =
        !profile.gentleMode && revealMeasurements && waistInput.trim()
          ? Number(waistInput.replace(',', '.'))
          : null;

      await onSave({
        weekKey,
        energyScore,
        sleepScore,
        movementFeel,
        winText: winText.trim(),
        nextIntention: nextIntention.trim(),
        optionalWeightKg:
          parsedWeight && parsedWeight >= 25 && parsedWeight <= 350 ? parsedWeight : null,
        optionalWaistCm:
          parsedWaist && parsedWaist >= 35 && parsedWaist <= 260 ? parsedWaist : null,
      });
      triggerHaptic('success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col justify-between p-5 sm:p-8 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bilan hebdomadaire guidé"
    >
      <div className="max-w-xl mx-auto w-full flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Bilan guidé · {weekKey}
          </span>
          <div className="text-xs opacity-65 tabular-nums">
            Question {step + 1} sur {totalSteps}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] flex items-center justify-center"
          aria-label="Fermer le bilan"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress dots */}
      <div className="max-w-xl mx-auto w-full flex gap-1.5 my-4">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i <= step
                ? 'bg-[#07452C] dark:bg-[#E8774E]'
                : 'bg-[#07452C]/12 dark:bg-[#E4F0E4]/15'
            }`}
          />
        ))}
      </div>

      {/* One Question Per Screen */}
      <div className="max-w-xl mx-auto w-full flex-1 flex items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.2 }}
            className="w-full rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-8 space-y-6 shadow-sm"
          >
            {step === 0 && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Comment s’est portée ton énergie cette semaine ?
                </h2>
                <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                  De 1 (très calme ou fatiguée) à 5 (belle vitalité).
                </p>
                <div className="grid grid-cols-5 gap-2.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        triggerHaptic('soft');
                        setEnergyScore(n);
                      }}
                      className={`min-h-[54px] rounded-2xl text-lg font-semibold tabular-nums transition-colors ${
                        energyScore === n
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                          : 'bg-[#E4F0E4]/65 dark:bg-[#061810]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Comment a été ton sommeil et ta récupération ?
                </h2>
                <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                  Un simple ressenti global pour adapter tes prochaines journées.
                </p>
                <div className="grid grid-cols-5 gap-2.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        triggerHaptic('soft');
                        setSleepScore(n);
                      }}
                      className={`min-h-[54px] rounded-2xl text-lg font-semibold tabular-nums transition-colors ${
                        sleepScore === n
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                          : 'bg-[#E4F0E4]/65 dark:bg-[#061810]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Comment as-tu vécu le mouvement cette semaine ?
                </h2>
                <div className="space-y-2.5">
                  {MOVEMENT_FEELS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        triggerHaptic('soft');
                        setMovementFeel(opt);
                      }}
                      className={`w-full text-left min-h-[48px] rounded-2xl px-4 py-3 text-sm font-medium border transition-colors ${
                        movementFeel === opt
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                          : 'bg-[#FBFCF6] dark:bg-[#061810] border-[#07452C]/12 dark:border-[#E4F0E4]/12'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Quelle est ta petite fierté de la semaine ?
                </h2>
                <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                  Même 10 minutes de marche, un verre d’eau ou un vrai moment de pause compte.
                </p>
                <textarea
                  rows={4}
                  value={winText}
                  onChange={(e) => setWinText(e.target.value)}
                  placeholder="Ex. J’ai pris le temps de cuisiner deux soirs et de respirer avant de dormir…"
                  className="w-full rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-4 text-sm"
                />
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Une intention douce pour la semaine à venir ?
                </h2>
                <textarea
                  rows={4}
                  value={nextIntention}
                  onChange={(e) => setNextIntention(e.target.value)}
                  placeholder="Ex. Garder ma bouteille d’eau près de moi et faire la marche douce mercredi…"
                  className="w-full rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-4 text-sm"
                />
              </>
            )}

            {step === 5 && !profile.gentleMode && (
              <>
                <h2 className="text-xl sm:text-2xl font-semibold">
                  Repères facultatifs (masqués par défaut)
                </h2>
                <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                  Tu n’as aucune obligation de noter ces chiffres. Laisse masqué si tu préfères te fier uniquement à ton énergie et tes habitudes.
                </p>

                <button
                  type="button"
                  onClick={() => setRevealMeasurements((v) => !v)}
                  className="min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-4 text-xs font-medium inline-flex items-center gap-2"
                >
                  {revealMeasurements ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      <span>Masquer les mesures facultatives</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" />
                      <span>Afficher les champs facultatifs</span>
                    </>
                  )}
                </button>

                {revealMeasurements && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <label className="block space-y-1 text-xs font-medium">
                      <span>Poids (kg — facultatif)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="25"
                        max="350"
                        value={weightInput}
                        onChange={(e) => setWeightInput(e.target.value)}
                        placeholder="Optionnel"
                        className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 px-3 text-sm tabular-nums"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      <span>Tour de taille (cm — facultatif)</span>
                      <input
                        type="number"
                        step="0.5"
                        min="35"
                        max="260"
                        value={waistInput}
                        onChange={(e) => setWaistInput(e.target.value)}
                        placeholder="Optionnel"
                        className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 px-3 text-sm tabular-nums"
                      />
                    </label>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Controls */}
      <div className="max-w-xl mx-auto w-full flex items-center justify-between gap-3 pt-4">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="min-h-[50px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-5 text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-35"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Précédent</span>
        </button>

        {step < totalSteps - 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
            className="min-h-[50px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-7 text-sm font-semibold inline-flex items-center gap-2"
          >
            <span>Continuer</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="min-h-[50px] rounded-2xl bg-[#1B6849] dark:bg-[#E8774E] text-[#FBFCF6] px-7 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            <span>{saving ? 'Enregistrement…' : 'Enregistrer mon bilan'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
