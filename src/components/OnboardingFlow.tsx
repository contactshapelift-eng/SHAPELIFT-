import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Dumbbell,
  HeartHandshake,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Utensils,
  X,
} from 'lucide-react';
import {
  ActivityLevel,
  AgeRangeOption,
  CuisineStyleOption,
  DietOption,
  EquipmentOption,
  GentleModeReason,
  GoalOption,
  MainChallengeOption,
  PaceOption,
  PreferredMoment,
  ProgramId,
  ReminderTone,
  SleepQualityOption,
  UserProfile,
} from '../types/app';
import { HEALTH_NOTICE_TEXT, PROGRAM_META } from '../data/demoPrograms';
import { createOrUpdateUserProfile } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';
import {
  ACTIVITY_LABELS,
  AGE_RANGE_LABELS,
  CHALLENGE_LABELS,
  CUISINE_STYLE_LABELS,
  DIET_LABELS,
  EQUIPMENT_LABELS,
  GOAL_LABELS,
  MOMENT_LABELS,
  PACE_LABELS,
  SLEEP_LABELS,
  clearCachedRecommendations,
} from '../lib/recommendations';

interface OnboardingFlowProps {
  user: User;
  availablePrograms: ProgramId[];
  existingProfile: UserProfile | null;
  onComplete: (profile: UserProfile) => void;
}

const ALLERGY_SUGGESTIONS = ['Gluten', 'Lactose', 'Fruits à coque', 'Œufs', 'Soja', 'Arachides'];

const MOMENT_DEFAULT_TIME: Record<PreferredMoment, string> = {
  matin: '08:30',
  midi: '12:30',
  soir: '18:30',
};

const AGE_OPTIONS: AgeRangeOption[] = ['18-24', '25-34', '35-44', '45-54', '55+'];
const COOKING_TIME_OPTIONS = [
  { min: 10, label: '10 min', hint: 'Très rapide / assemblage' },
  { min: 20, label: '20 min', hint: 'Simple au quotidien' },
  { min: 30, label: '30 min', hint: 'Cuisine maison posée' },
  { min: 45, label: '45 min +', hint: 'J’aime prendre le temps' },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  user,
  availablePrograms,
  existingProfile,
  onComplete,
}) => {
  const defaultProgram: ProgramId = availablePrograms[0] || 'objectif-forme-30';
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sprouting, setSprouting] = useState(false);

  const canCancelReplay = Boolean(
    existingProfile &&
      existingProfile.adultConfirmed &&
      existingProfile.healthNoticeAccepted &&
      existingProfile.dataConsentAccepted &&
      existingProfile.displayName?.trim()
  );

  const signupDraftRef = useRef<{
    displayName?: string;
    country?: string;
    marketingConsent?: boolean;
    termsAccepted?: boolean;
  } | null>(null);

  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || user.displayName?.split(' ')[0] || ''
  );
  const [ageRange, setAgeRange] = useState<AgeRangeOption | undefined>(existingProfile?.ageRange);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('sl_signup_draft');
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        displayName?: string;
        country?: string;
        marketingConsent?: boolean;
        termsAccepted?: boolean;
      };
      signupDraftRef.current = parsed;
      if (!existingProfile?.displayName && parsed.displayName) {
        setDisplayName((prev) => prev || parsed.displayName || '');
      }
    } catch {
      // Ignore invalid draft
    }
  }, [existingProfile?.displayName]);

  const [programId, setProgramId] = useState<ProgramId>(existingProfile?.programId || defaultProgram);
  const [goal, setGoal] = useState<GoalOption>(existingProfile?.goal || 'habits');
  const [mainChallenge, setMainChallenge] = useState<MainChallengeOption>(
    existingProfile?.mainChallenge || 'organisation'
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    existingProfile?.activityLevel || 'debutante'
  );
  const [pace, setPace] = useState<PaceOption>(existingProfile?.pace || 'regulier');
  const [equipment, setEquipment] = useState<EquipmentOption>(existingProfile?.equipment || 'aucun');
  const [preferredMoment, setPreferredMoment] = useState<PreferredMoment>(
    existingProfile?.preferredMoment || 'matin'
  );
  const [sleepQuality, setSleepQuality] = useState<SleepQualityOption>(
    existingProfile?.sleepQuality || 'variable'
  );
  const [diet, setDiet] = useState<DietOption>(existingProfile?.diet || 'tout');
  const [cuisineStyle, setCuisineStyle] = useState<CuisineStyleOption>(
    existingProfile?.cuisineStyle || 'mixte'
  );
  const [cookingTimeMin, setCookingTimeMin] = useState<number>(
    existingProfile?.cookingTimeMin || 20
  );
  const [allergies, setAllergies] = useState<string[]>(existingProfile?.allergies || []);
  const [customAllergy, setCustomAllergy] = useState('');
  const [reminderTime, setReminderTime] = useState(
    existingProfile?.reminderTime || MOMENT_DEFAULT_TIME[existingProfile?.preferredMoment || 'matin']
  );
  const [reminderTone, setReminderTone] = useState<ReminderTone>(
    existingProfile?.reminderTone || 'doux'
  );
  const [adultConfirmed, setAdultConfirmed] = useState(existingProfile?.adultConfirmed || false);
  const [healthNoticeAccepted, setHealthNoticeAccepted] = useState(
    existingProfile?.healthNoticeAccepted || false
  );
  const [gentleMode, setGentleMode] = useState(existingProfile?.gentleMode || false);
  const [gentleModeReason, setGentleModeReason] = useState<GentleModeReason>(
    existingProfile?.gentleModeReason || 'none'
  );
  const [dataConsentAccepted, setDataConsentAccepted] = useState(
    existingProfile?.dataConsentAccepted ?? true
  );
  const [remindersConsentAccepted, setRemindersConsentAccepted] = useState(
    existingProfile?.remindersConsentAccepted ?? true
  );

  const totalSteps = 9;

  const toggleAllergy = (item: string) => {
    triggerHaptic('soft');
    setAllergies((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  };

  const addCustomAllergy = () => {
    const trimmed = customAllergy.trim().slice(0, 40);
    if (!trimmed) return;
    if (!allergies.includes(trimmed) && allergies.length < 12) {
      setAllergies((prev) => [...prev, trimmed]);
    }
    setCustomAllergy('');
  };

  const canAdvance = (): boolean => {
    if (step === 0) return displayName.trim().length >= 1;
    if (step === 7) return adultConfirmed && healthNoticeAccepted;
    if (step === 8) return dataConsentAccepted;
    return true;
  };

  const handleNext = () => {
    setError(null);
    if (!canAdvance()) {
      if (step === 0) {
        setError('Indique ton prénom ou surnom pour personnaliser ton jardin.');
      } else if (step === 7) {
        setError('Confirme être majeure (18+) et avoir pris connaissance du rappel santé.');
      } else if (step === 8) {
        setError('Merci d’accepter le traitement privé de tes données pour sauvegarder ton profil.');
      }
      return;
    }
    triggerHaptic('soft');
    if (step < totalSteps - 1) {
      setStep((s) => s + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      void finishOnboarding();
    }
  };

  const handleCancelReplay = async () => {
    if (!existingProfile || canceling) return;
    setCanceling(true);
    try {
      const restored: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        ...existingProfile,
        onboardingCompleted: true,
      };
      await createOrUpdateUserProfile(user.uid, restored, false);
      onComplete({ ...existingProfile, onboardingCompleted: true });
    } catch {
      onComplete({ ...existingProfile, onboardingCompleted: true });
    }
  };

  const finishOnboarding = async () => {
    setSaving(true);
    setError(null);
    try {
      const draft = signupDraftRef.current;
      let detectedTz = existingProfile?.timezone || '';
      if (!detectedTz) {
        try {
          detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch {
          detectedTz = '';
        }
      }

      const effectivePace: PaceOption = gentleMode ? 'doux' : pace;
      const payload: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        email: user.email || '',
        displayName: displayName.trim().slice(0, 80),
        adultConfirmed,
        healthNoticeAccepted,
        onboardingCompleted: true,
        ...(draft?.country || existingProfile?.country
          ? { country: existingProfile?.country || draft?.country }
          : {}),
        ...(detectedTz ? { timezone: detectedTz.slice(0, 64) } : {}),
        marketingConsent: existingProfile?.marketingConsent ?? draft?.marketingConsent ?? false,
        termsAccepted: true,
        programId,
        goal,
        mainChallenge,
        preferredMoment,
        pace: effectivePace,
        activityLevel,
        equipment,
        sleepQuality,
        diet,
        cuisineStyle,
        cookingTimeMin,
        ...(ageRange ? { ageRange } : {}),
        allergies,
        reminderTime,
        reminderTone,
        reminderChannel:
          existingProfile?.reminderChannel || (remindersConsentAccepted ? 'device' : 'none'),
        dataConsentAccepted,
        remindersConsentAccepted,
        gentleMode,
        gentleModeReason: gentleMode ? gentleModeReason : 'none',
        theme: existingProfile?.theme || 'auto',
        soundAmbientEnabled: existingProfile?.soundAmbientEnabled ?? false,
        soundAmbientType: existingProfile?.soundAmbientType || 'birds',
        restDaysUsedWeeks: existingProfile?.restDaysUsedWeeks || [],
        weeklyHabitsDone: existingProfile?.weeklyHabitsDone || [],
        completedWeeks: existingProfile?.completedWeeks || [],
      };

      await createOrUpdateUserProfile(user.uid, payload, !existingProfile);
      clearCachedRecommendations(user.uid);
      try {
        sessionStorage.removeItem('sl_signup_draft');
      } catch {
        // Ignore
      }
      setSprouting(true);
      triggerHaptic('success');

      window.setTimeout(() => {
        onComplete({
          uid: user.uid,
          ...payload,
        });
      }, 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
      setSaving(false);
    }
  };

  if (sprouting) {
    return (
      <div className="min-h-screen bg-[#071A12] flex flex-col items-center justify-center px-6 text-center text-[#F4F7F2]">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="relative w-44 h-44 flex items-center justify-center"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full" role="img" aria-label="Une graine qui germe">
            <motion.path
              d="M45 156 Q100 138 155 156 Z"
              fill="#5ECE98"
              opacity="0.22"
              initial={{ scaleX: 0.4 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6 }}
              style={{ transformOrigin: '100px 156px' }}
            />
            <motion.ellipse
              cx="100"
              cy="148"
              rx="10"
              ry="7"
              fill="#E8774E"
              initial={{ scale: 0.6, opacity: 0.9 }}
              animate={{ scale: [0.8, 1.15, 0.9], opacity: [1, 1, 0.6] }}
              transition={{ duration: 1.0 }}
              style={{ transformOrigin: '100px 148px' }}
            />
            <motion.path
              d="M100 146 Q98 108 100 68"
              stroke="#5ECE98"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.85, delay: 0.25 }}
            />
            <motion.path
              d="M100 112 C68 112 52 88 60 66 C84 68 98 86 100 112 Z"
              fill="#5ECE98"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.7 }}
              style={{ transformOrigin: '100px 112px' }}
            />
            <motion.path
              d="M100 94 C132 94 148 70 140 48 C116 50 102 68 100 94 Z"
              fill="#E4F0E4"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.55, delay: 0.9 }}
              style={{ transformOrigin: '100px 94px' }}
            />
            <motion.circle
              cx="100"
              cy="52"
              r="11"
              fill="#E8774E"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.25, 1], opacity: 1 }}
              transition={{ duration: 0.6, delay: 1.2 }}
              style={{ transformOrigin: '100px 52px' }}
            />
          </svg>
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
          className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight"
        >
          Ton espace est prêt, {displayName.trim()}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.85 }}
          className="mt-2 text-sm text-[#D6E8DE] max-w-sm leading-relaxed"
        >
          Nous préparons tes recommandations, tes recettes prioritaires et ton Coach Shapelift selon ton profil.
        </motion.p>
      </div>
    );
  }

  const effectivePaceLabel = PACE_LABELS[gentleMode ? 'doux' : pace];

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col">
      {/* Top Bar: Brand + Progress + Optional Cancel */}
      <header className="w-full border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-white/80 dark:bg-[#071A12]/90 backdrop-blur-md">
        <div className="w-full max-w-2xl mx-auto px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-full bg-[#5ECE98] text-[#071A12] font-extrabold text-sm flex items-center justify-center">
              S
            </span>
            <span className="text-sm font-extrabold tracking-[0.14em]">
              SHAPE<span className="text-[#E8774E]">LIFT</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium tabular-nums text-[#07452C]/65 dark:text-[#D6E8DE]/75">
              Étape {step + 1} sur {totalSteps}
            </span>
            {canCancelReplay && (
              <button
                type="button"
                disabled={canceling}
                onClick={() => void handleCancelReplay()}
                className="min-h-[36px] rounded-xl px-2.5 text-xs font-medium text-[#07452C]/70 dark:text-[#D6E8DE]/80 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#0C291C] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Fermer</span>
              </button>
            )}
          </div>
        </div>

        {/* Continuous Progress Bar */}
        <div className="w-full h-1 bg-[#07452C]/10 dark:bg-[#E4F0E4]/10">
          <div
            className="h-full bg-[#1B6849] dark:bg-[#5ECE98] transition-all duration-300"
            style={{ width: `${Math.round(((step + 1) / totalSteps) * 100)}%` }}
          />
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 flex items-center justify-center px-5 py-7 sm:py-10">
        <div className="w-full max-w-xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-8 shadow-sm space-y-6"
            >
              {/* Étape 1 : Bienvenue, prénom, âge (+ programme si plusieurs) */}
              {step === 0 && (
                <>
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      Faisons connaissance
                    </p>
                    <h1 className="text-2xl sm:text-3xl font-semibold leading-tight tracking-tight">
                      Personnalisons ton espace SHAPELIFT
                    </h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE] leading-relaxed">
                      Quelques questions simples (2 minutes) pour adapter tes recommandations quotidiennes, tes idées de recettes et les réponses de ton Coach IA.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label htmlFor="onb-name" className="block text-xs font-semibold mb-1.5">
                        Ton prénom ou surnom
                      </label>
                      <input
                        id="onb-name"
                        type="text"
                        maxLength={80}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ex : Awa, Camille…"
                        className="w-full min-h-[48px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/18 dark:border-[#E4F0E4]/18 px-4 text-base focus:outline-none focus:ring-2 focus:ring-[#1B6849] dark:focus:ring-[#5ECE98]"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">
                        Ta tranche d’âge <span className="font-normal opacity-70">(facultatif)</span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {AGE_OPTIONS.map((opt) => {
                          const active = ageRange === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                triggerHaptic('soft');
                                setAgeRange(active ? undefined : opt);
                              }}
                              className={`min-h-[42px] rounded-xl px-2 text-xs font-medium border transition-colors ${
                                active
                                  ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] border-transparent font-semibold'
                                  : 'bg-[#FBFCF6] dark:bg-[#061810] border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:border-[#1B6849]'
                              }`}
                            >
                              {AGE_RANGE_LABELS[opt]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {availablePrograms.length > 1 ? (
                      <div className="space-y-2 pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                        <div className="text-xs font-semibold">Programme principal à afficher</div>
                        <div className="space-y-2">
                          {availablePrograms.map((pid) => {
                            const meta = PROGRAM_META[pid];
                            const selected = programId === pid;
                            return (
                              <button
                                key={pid}
                                type="button"
                                onClick={() => {
                                  triggerHaptic('soft');
                                  setProgramId(pid);
                                }}
                                className={`w-full text-left rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                                  selected
                                    ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                                    : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/30'
                                }`}
                              >
                                <div>
                                  <div className="text-sm font-semibold">{meta.title}</div>
                                  <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80">
                                    {meta.durationLabel}
                                  </div>
                                </div>
                                {selected && (
                                  <Check className="w-4 h-4 text-[#07452C] dark:text-[#5ECE98] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80 pt-1">
                        Programme actif :{' '}
                        <span className="font-semibold text-[#07452C] dark:text-[#F4F7F2]">
                          {PROGRAM_META[programId].title}
                        </span>
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Étape 2 : Objectif principal */}
              {step === 1 && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      Ton cap
                    </p>
                    <h1 className="text-2xl font-semibold">Quel est ton objectif principal ?</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Aucun objectif chiffré ni contrainte : choisis l’élan qui t’inspire le plus aujourd’hui.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {(
                      [
                        ['energy', 'Plus d’énergie', 'Me sentir plus reposée, légère et disponible dans ma journée.'],
                        ['habits', 'De meilleures habitudes', 'Installer des repères réguliers sans pression ni perfection.'],
                        ['gentle_balance', 'Mon équilibre en douceur', 'Retrouver une relation sereine à mes repas et à mon rythme.'],
                        ['joy_of_movement', 'Le plaisir de bouger', 'Bouger avec envie, à la maison, sans douleur ni contrainte.'],
                        ['organize', 'Mieux m’organiser', 'Alléger ma charge mentale autour des repas et de mes routines.'],
                      ] as [GoalOption, string, string][]
                    ).map(([id, title, desc]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('soft');
                          setGoal(id);
                        }}
                        className={`w-full text-left rounded-2xl p-4 border flex items-center justify-between gap-3 min-h-[58px] transition-colors ${
                          goal === id
                            ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/14 hover:bg-[#E4F0E4]/30 dark:hover:bg-[#061810]/60'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80 mt-0.5">{desc}</div>
                        </div>
                        {goal === id && (
                          <Check className="w-4 h-4 text-[#07452C] dark:text-[#5ECE98] shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Étape 3 : Défi principal */}
              {step === 2 && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      Ton quotidien
                    </p>
                    <h1 className="text-2xl font-semibold">Qu’est-ce qui te freine le plus ?</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Nous tiendrons compte de ce point précis dans tes conseils du jour et tes échanges avec le Coach.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        ['temps', 'Manque de temps', 'Journées chargées, peu de créneaux libres.'],
                        ['organisation', 'Organiser les repas', 'Je ne sais pas quoi cuisiner au dernier moment.'],
                        ['grignotage', 'Envies de grignoter', 'Petits creux ou stress en fin de journée.'],
                        ['motivation', 'Garder la régularité', 'Je démarre bien puis je décroche vite.'],
                        ['energie', 'Fatigue fréquente', 'Manque d’élan pour cuisiner ou bouger.'],
                        ['reprise', 'Reprendre en douceur', 'Je reviens après une longue pause.'],
                      ] as [MainChallengeOption, string, string][]
                    ).map(([id, title, desc]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('soft');
                          setMainChallenge(id);
                        }}
                        className={`text-left rounded-2xl p-4 border flex items-start justify-between gap-2.5 transition-colors ${
                          mainChallenge === id
                            ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/14 hover:bg-[#E4F0E4]/30 dark:hover:bg-[#061810]/60'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80 mt-0.5 leading-snug">
                            {desc}
                          </div>
                        </div>
                        {mainChallenge === id && (
                          <Check className="w-4 h-4 text-[#07452C] dark:text-[#5ECE98] shrink-0 mt-0.5" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Étape 4 : Niveau d'activité, rythme & matériel */}
              {step === 3 && (
                <>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      <Dumbbell className="w-3.5 h-3.5" />
                      <span>Mouvement</span>
                    </div>
                    <h1 className="text-2xl font-semibold">Ton point de départ et ton matériel</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Nous adapterons la difficulté, le rythme et les séances suggérées.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Niveau actuel</div>
                      <div className="space-y-2">
                        {(
                          [
                            ['debutante', 'Je démarre', 'Reprise douce ou peu d’activité récemment.'],
                            ['moderee', 'Je marche déjà', 'Je bouge un peu et je veux plus de régularité.'],
                            ['active', 'Je m’entraîne', 'Déjà active, je cherche un cadre constant.'],
                          ] as [ActivityLevel, string, string][]
                        ).map(([id, title, desc]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setActivityLevel(id);
                            }}
                            className={`w-full text-left rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 transition-colors ${
                              activityLevel === id
                                ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                                : 'border-[#07452C]/12 dark:border-[#E4F0E4]/14'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-semibold">{title}</div>
                              <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80">{desc}</div>
                            </div>
                            {activityLevel === id && (
                              <Check className="w-4 h-4 text-[#07452C] dark:text-[#5ECE98] shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Rythme souhaité</div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['doux', 'Doux', '2–3x / sem'],
                            ['regulier', 'Régulier', '3–4x / sem'],
                            ['dynamique', 'Dynamique', '4–5x / sem'],
                          ] as [PaceOption, string, string][]
                        ).map(([id, title, hint]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setPace(id);
                            }}
                            className={`rounded-xl p-3 border text-center transition-colors ${
                              pace === id
                                ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] border-transparent'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            <div className="text-xs font-semibold">{title}</div>
                            <div className="text-[11px] opacity-80 mt-0.5">{hint}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Matériel disponible à la maison</div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['aucun', 'tapis', 'elastiques', 'halteres'] as EquipmentOption[]).map((eq) => (
                          <button
                            key={eq}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setEquipment(eq);
                            }}
                            className={`min-h-[42px] rounded-xl px-3 text-xs font-medium border text-left flex items-center justify-between gap-2 transition-colors ${
                              equipment === eq
                                ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35 font-semibold'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            <span>{EQUIPMENT_LABELS[eq]}</span>
                            {equipment === eq && (
                              <Check className="w-3.5 h-3.5 text-[#07452C] dark:text-[#5ECE98] shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Étape 5 : Moment préféré & sommeil */}
              {step === 4 && (
                <>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      <Moon className="w-3.5 h-3.5" />
                      <span>Énergie & repos</span>
                    </div>
                    <h1 className="text-2xl font-semibold">Ton moment idéal et ton sommeil</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Le repos et le bon créneau comptent autant que l’assiette ou le mouvement.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Quand préfères-tu bouger ou faire ta routine ?</div>
                      <div className="space-y-2">
                        {(
                          [
                            ['matin', 'Le matin', 'Démarrer avec un éveil doux avant le tumulte.', Sunrise],
                            ['midi', 'Le midi', 'Une coupure ressourçante au cœur de la journée.', Sun],
                            ['soir', 'Le soir', 'Relâcher la pression et préparer le repos.', Sunset],
                          ] as [PreferredMoment, string, string, React.ElementType][]
                        ).map(([id, title, desc, Icon]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setPreferredMoment(id);
                              setReminderTime(MOMENT_DEFAULT_TIME[id]);
                            }}
                            className={`w-full text-left rounded-2xl p-3.5 border flex items-center gap-3 transition-colors ${
                              preferredMoment === id
                                ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                                : 'border-[#07452C]/12 dark:border-[#E4F0E4]/14'
                            }`}
                          >
                            <span className="h-9 w-9 rounded-xl bg-[#FBFCF6] dark:bg-[#061810] flex items-center justify-center text-[#E8774E] shrink-0">
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="flex-1">
                              <div className="text-sm font-semibold">{title}</div>
                              <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80">{desc}</div>
                            </div>
                            {preferredMoment === id && (
                              <Check className="w-4 h-4 text-[#07452C] dark:text-[#5ECE98] shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Comment décris-tu ton sommeil en ce moment ?</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(['court', 'variable', 'bon'] as SleepQualityOption[]).map((sq) => (
                          <button
                            key={sq}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setSleepQuality(sq);
                            }}
                            className={`min-h-[46px] rounded-xl px-3 py-2 text-xs font-medium border text-center transition-colors ${
                              sleepQuality === sq
                                ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] border-transparent font-semibold'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            {SLEEP_LABELS[sq]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Étape 6 : Alimentation, style de cuisine, temps cuisine & allergies */}
              {step === 5 && (
                <>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      <Utensils className="w-3.5 h-3.5" />
                      <span>Cuisine & assiette</span>
                    </div>
                    <h1 className="text-2xl font-semibold">Tes préférences en cuisine</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Nous mettrons en avant les recettes qui collent à tes goûts et à ton temps réel.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          ['tout', 'Variée', 'Légumes, fruits, œufs, poissons et viandes.'],
                          ['vegetarien', 'Végétarienne', 'Sans viande ni poisson.'],
                        ] as [DietOption, string, string][]
                      ).map(([id, title, desc]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('soft');
                            setDiet(id);
                          }}
                          className={`text-left rounded-2xl p-3.5 border transition-colors ${
                            diet === id
                              ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                              : 'border-[#07452C]/12 dark:border-[#E4F0E4]/14'
                          }`}
                        >
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="mt-0.5 text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80">{desc}</div>
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Style de cuisine préféré</div>
                      <div className="grid grid-cols-2 gap-2">
                        {(['mixte', 'africaine', 'europeenne', 'economique'] as CuisineStyleOption[]).map((cs) => (
                          <button
                            key={cs}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setCuisineStyle(cs);
                            }}
                            className={`min-h-[42px] rounded-xl px-3 text-xs font-medium border text-left flex items-center justify-between gap-2 transition-colors ${
                              cuisineStyle === cs
                                ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] border-transparent font-semibold'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            <span>{CUISINE_STYLE_LABELS[cs]}</span>
                            {cuisineStyle === cs && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#E8774E]" />
                        <span>Temps disponible pour cuisiner un repas</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {COOKING_TIME_OPTIONS.map((opt) => (
                          <button
                            key={opt.min}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setCookingTimeMin(opt.min);
                            }}
                            className={`rounded-xl p-2.5 border text-center transition-colors ${
                              cookingTimeMin === opt.min
                                ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35 font-semibold'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            <div className="text-sm tabular-nums">{opt.label}</div>
                            <div className="text-[10px] opacity-75 leading-tight mt-0.5">{opt.hint}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                      <div className="text-xs font-semibold">
                        Allergies ou exclusions <span className="font-normal opacity-70">(facultatif)</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {ALLERGY_SUGGESTIONS.map((item) => {
                          const active = allergies.includes(item);
                          return (
                            <button
                              key={item}
                              type="button"
                              onClick={() => toggleAllergy(item)}
                              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs border transition-colors ${
                                active
                                  ? 'bg-[#E8774E] text-[#FBFCF6] border-transparent font-medium'
                                  : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/35'
                              }`}
                            >
                              {item}
                            </button>
                          );
                        })}
                      </div>
                      {allergies.filter((a) => !ALLERGY_SUGGESTIONS.includes(a)).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {allergies
                            .filter((a) => !ALLERGY_SUGGESTIONS.includes(a))
                            .map((item) => (
                              <button
                                key={item}
                                type="button"
                                onClick={() => toggleAllergy(item)}
                                className="rounded-lg bg-[#E8774E]/15 border border-[#E8774E]/35 px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1"
                              >
                                <span>{item}</span>
                                <X className="w-3 h-3" />
                              </button>
                            ))}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customAllergy}
                          maxLength={40}
                          onChange={(e) => setCustomAllergy(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomAllergy();
                            }
                          }}
                          placeholder="Autre aliment à exclure…"
                          className="flex-1 min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                        />
                        <button
                          type="button"
                          onClick={addCustomAllergy}
                          className="min-h-[42px] rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/45 px-4 text-xs font-medium"
                        >
                          Ajouter
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Étape 7 : Heure et ton des rappels */}
              {step === 6 && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      Régularité
                    </p>
                    <h1 className="text-2xl font-semibold">Tes rappels quotidiens</h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Un petit signe à heure fixe pour t’aider à nourrir ton jardin sans pression. Modifiable à tout moment.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-2.5">
                      {[
                        ['08:30', 'Matin'],
                        ['12:30', 'Midi'],
                        ['18:30', 'Soir'],
                      ].map(([time, label]) => (
                        <button
                          key={time}
                          type="button"
                          onClick={() => {
                            triggerHaptic('soft');
                            setReminderTime(time);
                          }}
                          className={`min-h-[58px] rounded-2xl p-3 border text-center transition-colors ${
                            reminderTime === time
                              ? 'border-[#07452C] dark:border-[#5ECE98] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35 font-semibold'
                              : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                          }`}
                        >
                          <div className="text-sm">{label}</div>
                          <div className="text-xs tabular-nums opacity-75">{time}</div>
                        </button>
                      ))}
                    </div>

                    <div>
                      <label htmlFor="onb-time" className="block text-xs font-semibold mb-1.5">
                        Heure personnalisée
                      </label>
                      <input
                        id="onb-time"
                        type="time"
                        value={reminderTime}
                        onChange={(e) => setReminderTime(e.target.value)}
                        className="min-h-[46px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/18 dark:border-[#E4F0E4]/18 px-4 text-sm tabular-nums"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold">Ton de tes messages</div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['doux', 'Doux', 'Apaisant'],
                            ['equilibre', 'Équilibré', 'Clair'],
                            ['motivant', 'Motivant', 'Énergique'],
                          ] as [ReminderTone, string, string][]
                        ).map(([id, title, hint]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              triggerHaptic('soft');
                              setReminderTone(id);
                            }}
                            className={`rounded-xl p-3 border text-center transition-colors ${
                              reminderTone === id
                                ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] border-transparent'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            <div className="text-xs font-semibold">{title}</div>
                            <div className="text-[11px] opacity-80">{hint}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-start gap-3 rounded-2xl bg-[#FBFCF6] dark:bg-[#061810]/60 border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={remindersConsentAccepted}
                        onChange={(e) => setRemindersConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#5ECE98]"
                      />
                      <span className="text-sm leading-snug">
                        Oui, je souhaite activer un rappel quotidien vers {reminderTime} (facultatif).
                      </span>
                    </label>
                  </div>
                </>
              )}

              {/* Étape 8 : Cadre santé + Mode doux */}
              {step === 7 && (
                <>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Sécurité & bienveillance</span>
                    </div>
                    <h1 className="text-2xl font-semibold">Adultes uniquement & rappel de santé</h1>
                  </div>

                  <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#061810]/80 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 text-xs sm:text-sm leading-relaxed">
                    {HEALTH_NOTICE_TEXT}
                  </div>

                  <div className="space-y-2.5">
                    <label className="flex items-start gap-3 rounded-2xl bg-[#FBFCF6] dark:bg-[#061810]/60 border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3.5 cursor-pointer min-h-[48px]">
                      <input
                        type="checkbox"
                        checked={adultConfirmed}
                        onChange={(e) => setAdultConfirmed(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#5ECE98]"
                      />
                      <span className="text-sm leading-snug">
                        Je confirme avoir 18 ans ou plus (programme réservé aux adultes).
                      </span>
                    </label>

                    <label className="flex items-start gap-3 rounded-2xl bg-[#FBFCF6] dark:bg-[#061810]/60 border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3.5 cursor-pointer min-h-[48px]">
                      <input
                        type="checkbox"
                        checked={healthNoticeAccepted}
                        onChange={(e) => setHealthNoticeAccepted(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#5ECE98]"
                      />
                      <span className="text-sm leading-snug">
                        J’ai lu et compris ce rappel de santé.
                      </span>
                    </label>
                  </div>

                  <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#C8562C] dark:text-[#FFA989]">
                        <HeartHandshake className="w-4 h-4 shrink-0" />
                        <span>Activer le Mode doux (post-partum récent ou antécédents de TCA)</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-label="Activer le Mode doux"
                        aria-checked={gentleMode}
                        onClick={() => {
                          triggerHaptic('soft');
                          const next = !gentleMode;
                          setGentleMode(next);
                          setGentleModeReason(next ? 'preference' : 'none');
                        }}
                        className={`shrink-0 w-12 h-7 rounded-full transition-colors p-1 ${
                          gentleMode ? 'bg-[#E8774E]' : 'bg-[#07452C]/20 dark:bg-[#E4F0E4]/20'
                        }`}
                      >
                        <span
                          className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                            gentleMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    {gentleMode && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            ['postpartum', 'Post-partum récent'],
                            ['eating_disorder_history', 'Antécédents TCA'],
                            ['preference', 'Souhait de douceur'],
                          ] as [GentleModeReason, string][]
                        ).map(([r, lbl]) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setGentleModeReason(r)}
                            className={`min-h-[38px] rounded-xl px-2.5 text-xs font-medium border ${
                              gentleModeReason === r
                                ? 'bg-[#E8774E]/15 border-[#E8774E] text-[#8C3618] dark:text-[#FFC0AA]'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Étape 9 : Récapitulatif personnalisé & consentement */}
              {step === 8 && (
                <>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#1B6849] dark:text-[#5ECE98]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ton profil SHAPELIFT</span>
                    </div>
                    <h1 className="text-2xl font-semibold">
                      Prête, {displayName.trim()} ?
                    </h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#D6E8DE]">
                      Voici ce que nous allons utiliser pour préparer tes recommandations, tes recettes et ton Coach IA.
                    </p>
                  </div>

                  <dl className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 text-xs sm:text-sm">
                    {[
                      ['Objectif', GOAL_LABELS[goal]],
                      ['Défi principal', CHALLENGE_LABELS[mainChallenge]],
                      ['Mouvement', `${ACTIVITY_LABELS[activityLevel]} · ${effectivePaceLabel}`],
                      ['Matériel', EQUIPMENT_LABELS[equipment]],
                      ['Moment & sommeil', `${MOMENT_LABELS[preferredMoment]} · ${SLEEP_LABELS[sleepQuality]}`],
                      ['Assiette & cuisine', `${DIET_LABELS[diet]} · ${CUISINE_STYLE_LABELS[cuisineStyle]}`],
                      ['Temps en cuisine', `Environ ${cookingTimeMin} min`],
                      ...(allergies.length > 0 ? [['Exclusions', allergies.join(', ')]] : []),
                      ['Rappel quotidien', remindersConsentAccepted ? `${reminderTime} (${reminderTone})` : 'Désactivé'],
                      ...(gentleMode ? [['Mode doux', 'Activé']] : []),
                    ].map(([label, value]) => (
                      <div key={label} className="px-4 py-2.5 flex items-baseline justify-between gap-4">
                        <dt className="text-[#07452C]/65 dark:text-[#D6E8DE]/75 shrink-0">{label}</dt>
                        <dd className="font-medium text-right">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  <label className="flex items-start gap-3 rounded-2xl bg-[#E4F0E4]/55 dark:bg-[#061810]/70 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 cursor-pointer min-h-[52px]">
                    <input
                      type="checkbox"
                      checked={dataConsentAccepted}
                      onChange={(e) => setDataConsentAccepted(e.target.checked)}
                      className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#5ECE98]"
                    />
                    <span className="text-xs sm:text-sm leading-snug flex items-start gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0 mt-0.5" />
                      <span>
                        J’accepte que mes préférences et check-ins soient enregistrés de manière strictement privée pour personnaliser mon espace (exportables et supprimables à tout moment).
                      </span>
                    </span>
                  </label>
                </>
              )}

              {error && (
                <p role="alert" className="text-sm text-[#B3431D] dark:text-[#FFB79D]">
                  {error}
                </p>
              )}

              {/* Footer Actions */}
              <div className="pt-2 flex items-center gap-3">
                {step > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setError(null);
                      setStep((s) => s - 1);
                    }}
                    className="min-h-[50px] rounded-2xl border border-[#07452C]/18 dark:border-[#E4F0E4]/18 px-4 text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#E4F0E4]/40 dark:hover:bg-[#061810] transition-colors"
                    aria-label="Étape précédente"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span className="hidden sm:inline">Retour</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleNext}
                  className="flex-1 min-h-[50px] rounded-2xl bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] font-semibold text-sm sm:text-base px-6 py-3 flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  <span>
                    {saving
                      ? 'Enregistrement de ton profil…'
                      : step === totalSteps - 1
                        ? 'Découvrir mes recommandations'
                        : 'Continuer'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};
