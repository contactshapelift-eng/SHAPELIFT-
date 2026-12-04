import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  ChevronRight,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UserProfile, WorkoutCircuit, WorkoutLog } from '../types/app';
import { HEALTH_NOTICE_TEXT } from '../data/demoPrograms';
import { triggerHaptic } from '../lib/haptics';
import { getTodayDateKey } from '../lib/firestoreService';

interface GuidedWorkoutModalProps {
  circuit: WorkoutCircuit | null;
  profile: UserProfile;
  onClose: () => void;
  onCompleteSession: (log: Omit<WorkoutLog, 'uid' | 'createdAt'>) => Promise<void>;
}

function playCueTone(freq = 528, durationMs = 160) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.05);
    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // Ignore
      }
    }, durationMs + 150);
  } catch {
    // Ignore audio unavailability
  }
}

function speakFr(text: string) {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'fr-FR';
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // Ignore
  }
}

export const GuidedWorkoutModal: React.FC<GuidedWorkoutModalProps> = ({
  circuit,
  profile,
  onClose,
  onCompleteSession,
}) => {
  const [stage, setStage] = useState<'safety' | 'active' | 'done'>('safety');
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [isResting, setIsResting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [isPaused, setIsPaused] = useState(false);
  const [variantChoice, setVariantChoice] = useState<'normal' | 'easy' | 'hard'>(
    profile.gentleMode ? 'easy' : 'normal'
  );
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [effortRating, setEffortRating] = useState(5);
  const [saving, setSaving] = useState(false);
  const [stoppedEarly, setStoppedEarly] = useState(false);

  const startedAtRef = useRef<number>(Date.now());

  const exercises = useMemo(() => {
    if (!circuit) return [];
    if (!profile.gentleMode) return circuit.exercises;
    // In Mode doux, filter out intense-only moves if alternatives exist, or always run with gentle duration cap
    const gentleList = circuit.exercises.filter((ex) => !ex.intense);
    return gentleList.length > 0 ? gentleList : circuit.exercises;
  }, [circuit, profile.gentleMode]);

  const currentExercise = exercises[exerciseIdx];

  // Reset state when a new circuit opens
  useEffect(() => {
    if (!circuit) return;
    setStage('safety');
    setExerciseIdx(0);
    setIsResting(false);
    setIsPaused(false);
    setStoppedEarly(false);
    setEffortRating(profile.gentleMode ? 4 : 6);
    setVariantChoice(profile.gentleMode ? 'easy' : 'normal');
    const first =
      (profile.gentleMode
        ? circuit.exercises.find((e) => !e.intense) || circuit.exercises[0]
        : circuit.exercises[0]) || circuit.exercises[0];
    setSecondsLeft(first ? first.durationSec : 30);
  }, [circuit, profile.gentleMode]);

  useEffect(() => {
    if (!circuit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (stage === 'active') {
        setIsPaused(true);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [circuit, stage, onClose]);

  // Wake Lock while session is active
  useEffect(() => {
    if (!circuit || stage !== 'active') return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const reqWakeLock = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
        }
      } catch {
        // Ignore if unsupported
      }
    };
    void reqWakeLock();
    return () => {
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [circuit, stage]);

  const advanceStep = useCallback(() => {
    if (!currentExercise) {
      setStage('done');
      return;
    }

    if (!isResting && currentExercise.restSec > 0 && exerciseIdx < exercises.length - 1) {
      setIsResting(true);
      setSecondsLeft(currentExercise.restSec);
      if (soundEnabled) playCueTone(432, 180);
      if (voiceEnabled) speakFr('Pause douce. Reprends ton souffle.');
      triggerHaptic('soft');
      return;
    }

    const nextIdx = exerciseIdx + 1;
    if (nextIdx >= exercises.length) {
      setStage('done');
      if (soundEnabled) playCueTone(660, 260);
      if (voiceEnabled) speakFr('Bravo. Ta séance est terminée.');
      triggerHaptic('success');
      return;
    }

    const nextEx = exercises[nextIdx];
    setExerciseIdx(nextIdx);
    setIsResting(false);
    setSecondsLeft(nextEx.durationSec);
    if (soundEnabled) playCueTone(528, 180);
    if (voiceEnabled) speakFr(`Exercice suivant : ${nextEx.name}`);
    triggerHaptic('soft');
  }, [currentExercise, exerciseIdx, exercises, isResting, soundEnabled, voiceEnabled]);

  useEffect(() => {
    if (!circuit || stage !== 'active' || isPaused) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          advanceStep();
          return 0;
        }
        if (soundEnabled && prev <= 4) {
          playCueTone(480, 70);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [circuit, stage, isPaused, advanceStep, soundEnabled]);

  if (!circuit) return null;

  const handleStartSession = () => {
    startedAtRef.current = Date.now();
    setStage('active');
    if (soundEnabled) playCueTone(528, 180);
    if (voiceEnabled && currentExercise) {
      speakFr(`C’est parti en douceur avec ${currentExercise.name}`);
    }
    triggerHaptic('success');
  };

  const handleImmediateStop = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setStoppedEarly(true);
    setStage('done');
    triggerHaptic('soft');
  };

  const handleSaveAndClose = async () => {
    setSaving(true);
    try {
      const elapsedMin = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
      await onCompleteSession({
        id: `wo_${Date.now()}`,
        dateKey: getTodayDateKey(),
        circuitId: circuit.id,
        circuitTitle: circuit.title,
        durationMin: stoppedEarly ? elapsedMin : circuit.durationMin,
        effortRating,
        gentleVariant: profile.gentleMode || variantChoice === 'easy',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07452C] text-[#FBFCF6] flex flex-col justify-between overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Séance guidée ${circuit.title}`}
    >
      {/* Top Bar */}
      <header className="px-5 pt-5 pb-3 flex items-center justify-between gap-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-xs text-[#E4F0E4]/75">
            Séance guidée · {exercises.length} étapes
          </div>
          <h2 className="text-base sm:text-lg font-semibold truncate">{circuit.title}</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 px-3 text-xs font-medium inline-flex items-center gap-1.5"
            aria-label="Activer ou couper les signaux sonores"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Bips actifs' : 'Bips coupés'}</span>
          </button>

          {stage === 'active' ? (
            <button
              type="button"
              onClick={handleImmediateStop}
              className="min-h-[44px] rounded-xl bg-[#E8774E] text-[#FBFCF6] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Arrêt immédiat</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 px-3.5 text-xs font-medium"
            >
              Fermer
            </button>
          )}
        </div>
      </header>

      {/* Main Stage */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 max-w-2xl mx-auto w-full">
        {stage === 'safety' && (
          <div className="w-full rounded-3xl bg-[#0C291C] border border-white/15 p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <span className="h-11 w-11 rounded-2xl bg-[#E8774E]/20 text-[#FFC0AA] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-xl font-semibold">Avant de commencer</h3>
                <p className="mt-1 text-sm text-[#E4F0E4]/85 leading-relaxed">
                  {circuit.subtitle}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-xs sm:text-sm text-[#E4F0E4]/90 leading-relaxed space-y-2">
              <p>
                <strong>Rappel sécurité :</strong> bouge toujours sans douleur aiguë ni essoufflement excessif. Tu peux choisir une variante plus douce ou t’arrêter à tout instant.
              </p>
              <p className="opacity-80">{HEALTH_NOTICE_TEXT}</p>
            </div>

            {profile.gentleMode && (
              <div className="rounded-2xl bg-[#E8774E]/15 border border-[#E8774E]/40 p-4 text-xs text-[#FFC0AA]">
                Mode doux actif : les exercices intenses et variantes difficiles sont automatiquement masqués pour cette séance.
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[#E4F0E4]/85 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={voiceEnabled}
                  onChange={(e) => setVoiceEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#E8774E]"
                />
                <span>Guidage vocal facultatif</span>
              </label>

              <button
                type="button"
                onClick={handleStartSession}
                className="w-full sm:w-auto min-h-[50px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-8 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Démarrer la séance ({circuit.durationMin} min)</span>
              </button>
            </div>
          </div>
        )}

        {stage === 'active' && currentExercise && (
          <div className="w-full space-y-6 text-center">
            {/* Progress step dots */}
            <div className="flex items-center justify-center gap-1.5">
              {exercises.map((ex, i) => (
                <span
                  key={ex.id}
                  className={`h-2 rounded-full transition-all ${
                    i === exerciseIdx
                      ? 'w-7 bg-[#E8774E]'
                      : i < exerciseIdx
                        ? 'w-2.5 bg-[#E4F0E4]'
                        : 'w-2.5 bg-white/25'
                  }`}
                />
              ))}
            </div>

            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wider text-[#E4F0E4]/75">
                {isResting
                  ? 'Pause respiratoire'
                  : `Exercice ${exerciseIdx + 1} sur ${exercises.length}`}
              </div>
              <h3 className="text-2xl sm:text-3xl font-semibold">
                {isResting ? 'Respire tranquillement' : currentExercise.name}
              </h3>
            </div>

            {/* Grand Chronomètre */}
            <motion.div
              key={`${exerciseIdx}-${isResting ? 'rest' : 'work'}`}
              initial={{ scale: 0.94, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              className="mx-auto w-48 h-48 sm:w-56 sm:h-56 rounded-full border-4 border-[#E8774E]/80 bg-[#0C291C] flex flex-col items-center justify-center shadow-lg"
            >
              <span className="text-5xl sm:text-6xl font-semibold tabular-nums tracking-tight">
                {formatClock(secondsLeft)}
              </span>
              <span className="mt-1 text-xs text-[#E4F0E4]/75">
                {isPaused ? 'En pause' : isResting ? 'Récupération' : 'À ton rythme'}
              </span>
            </motion.div>

            {/* Consignes & Variantes */}
            {!isResting && (
              <div className="rounded-3xl bg-[#0C291C] border border-white/12 p-5 text-left space-y-4">
                <p className="text-sm sm:text-base text-[#FBFCF6] leading-relaxed">
                  {currentExercise.instructions}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setVariantChoice('easy')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                      variantChoice === 'easy'
                        ? 'bg-[#E4F0E4] text-[#07452C]'
                        : 'bg-white/10 text-[#E4F0E4]'
                    }`}
                  >
                    Variante facile
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariantChoice('normal')}
                    className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                      variantChoice === 'normal'
                        ? 'bg-[#E4F0E4] text-[#07452C]'
                        : 'bg-white/10 text-[#E4F0E4]'
                    }`}
                  >
                    Version classique
                  </button>
                  {!profile.gentleMode && (
                    <button
                      type="button"
                      onClick={() => setVariantChoice('hard')}
                      className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                        variantChoice === 'hard'
                          ? 'bg-[#E8774E] text-[#FBFCF6]'
                          : 'bg-white/10 text-[#E4F0E4]'
                      }`}
                    >
                      Variante plus difficile
                    </button>
                  )}
                </div>

                {variantChoice === 'easy' && (
                  <p className="text-xs sm:text-sm text-[#E4F0E4]/85 bg-white/5 rounded-2xl p-3">
                    <strong>Option douce :</strong> {currentExercise.easyVariant}
                  </p>
                )}
                {variantChoice === 'hard' && !profile.gentleMode && (
                  <p className="text-xs sm:text-sm text-[#FFC0AA] bg-[#E8774E]/15 rounded-2xl p-3">
                    <strong>Option avancée :</strong> {currentExercise.hardVariant}
                  </p>
                )}
              </div>
            )}

            {/* Controls: Pause + Next + Stop */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className="min-h-[50px] rounded-2xl bg-white text-[#07452C] px-6 py-3 text-sm font-semibold inline-flex items-center gap-2"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                <span>{isPaused ? 'Reprendre' : 'Pause'}</span>
              </button>

              <button
                type="button"
                onClick={advanceStep}
                className="min-h-[50px] rounded-2xl bg-white/15 hover:bg-white/20 text-[#FBFCF6] px-6 py-3 text-sm font-medium inline-flex items-center gap-2"
              >
                <span>Exercice suivant</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {stage === 'done' && (
          <div className="w-full rounded-3xl bg-[#0C291C] border border-white/15 p-6 sm:p-8 space-y-6 text-center">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-[#E4F0E4] text-[#07452C] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div>
              <h3 className="text-2xl font-semibold">
                {stoppedEarly
                  ? 'Tu as écouté ton corps, bravo'
                  : 'Séance accomplie avec bienveillance'}
              </h3>
              <p className="mt-2 text-sm text-[#E4F0E4]/80">
                {stoppedEarly
                  ? 'S’arrêter quand on en ressent le besoin fait pleinement partie du soin de soi.'
                  : 'Ta fleur s’épanouit un peu plus dans Mon Jardin grâce à ce moment pour toi.'}
              </p>
            </div>

            {/* Effort Rating 1 to 10 */}
            <div className="space-y-3 text-left">
              <div className="flex items-center justify-between text-sm font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#E8774E]" />
                  <span>Ressenti de l’effort (1 à 10)</span>
                </span>
                <span className="tabular-nums font-semibold text-[#FFC0AA]">
                  {effortRating}/10
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      triggerHaptic('soft');
                      setEffortRating(num);
                    }}
                    className={`min-h-[44px] rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                      effortRating === num
                        ? 'bg-[#E8774E] text-[#FBFCF6]'
                        : 'bg-white/10 text-[#E4F0E4] hover:bg-white/20'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#E4F0E4]/65">
                1 = très léger · 5 = confortable · 10 = intense
              </p>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAndClose}
              className="w-full min-h-[50px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-semibold hover:opacity-95 disabled:opacity-60"
            >
              {saving ? 'Enregistrement…' : 'Enregistrer et revenir au jardin'}
            </button>
          </div>
        )}
      </div>

      <footer className="px-5 py-3 text-center text-xs text-[#E4F0E4]/60 border-t border-white/10">
        SHAPELIFT — Ton mouvement s’adapte toujours à ton énergie du jour.
      </footer>
    </div>
  );
};
