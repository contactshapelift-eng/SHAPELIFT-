import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  HeartHandshake,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Sunrise,
  Sun,
  Sunset,
} from 'lucide-react';
import {
  ActivityLevel,
  DietOption,
  GentleModeReason,
  GoalOption,
  PreferredMoment,
  ProgramId,
  UserProfile,
} from '../types/app';
import { HEALTH_NOTICE_TEXT, PROGRAM_META } from '../data/demoPrograms';
import { createOrUpdateUserProfile } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';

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

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  user,
  availablePrograms,
  existingProfile,
  onComplete,
}) => {
  const defaultProgram: ProgramId = availablePrograms[0] || 'objectif-forme-30';
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sprouting, setSprouting] = useState(false);

  const signupDraftRef = useRef<{
    displayName?: string;
    country?: string;
    marketingConsent?: boolean;
    termsAccepted?: boolean;
  } | null>(null);

  const [displayName, setDisplayName] = useState(
    existingProfile?.displayName || user.displayName?.split(' ')[0] || ''
  );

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
  const [preferredMoment, setPreferredMoment] = useState<PreferredMoment>(
    existingProfile?.preferredMoment || 'matin'
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    existingProfile?.activityLevel || 'debutante'
  );
  const [diet, setDiet] = useState<DietOption>(existingProfile?.diet || 'tout');
  const [allergies, setAllergies] = useState<string[]>(existingProfile?.allergies || []);
  const [customAllergy, setCustomAllergy] = useState('');
  const [reminderTime, setReminderTime] = useState(
    existingProfile?.reminderTime || MOMENT_DEFAULT_TIME[existingProfile?.preferredMoment || 'matin']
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
        setError('Merci d’accepter le traitement privé de tes données pour sauvegarder ton jardin.');
      }
      return;
    }
    triggerHaptic('soft');
    if (step < totalSteps - 1) {
      setStep((s) => s + 1);
    } else {
      void finishOnboarding();
    }
  };

  const finishOnboarding = async () => {
    setSaving(true);
    setError(null);
    try {
      const draft = signupDraftRef.current;
      const payload: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        email: user.email || '',
        displayName: displayName.trim().slice(0, 80),
        adultConfirmed,
        healthNoticeAccepted,
        onboardingCompleted: true,
        ...(draft?.country || existingProfile?.country
          ? { country: existingProfile?.country || draft?.country }
          : {}),
        marketingConsent: existingProfile?.marketingConsent ?? draft?.marketingConsent ?? false,
        termsAccepted: true,
        programId,
        goal,
        preferredMoment,
        pace: gentleMode ? 'doux' : activityLevel === 'active' ? 'dynamique' : 'regulier',
        activityLevel,
        diet,
        allergies,
        reminderTime,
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
      }, 2800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
      setSaving(false);
    }
  };

  if (sprouting) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#E4F0E4] via-[#FBFCF6] to-[#FBFCF6] dark:from-[#061810] dark:via-[#0C291C] dark:to-[#061810] flex flex-col items-center justify-center px-6 text-center text-[#07452C] dark:text-[#F4F7F2]">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6 }}
          className="relative w-52 h-52 flex items-center justify-center"
        >
          <svg viewBox="0 0 200 200" className="w-full h-full" role="img" aria-label="Une graine qui germe et devient une plante">
            {/* Soft soil mound */}
            <motion.path
              d="M45 156 Q100 138 155 156 Z"
              fill="#1B6849"
              opacity="0.22"
              initial={{ scaleX: 0.4 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7 }}
              style={{ transformOrigin: '100px 156px' }}
            />
            {/* Seed coat */}
            <motion.ellipse
              cx="100"
              cy="148"
              rx="10"
              ry="7"
              fill="#E8774E"
              initial={{ scale: 0.6, opacity: 0.9 }}
              animate={{ scale: [0.8, 1.15, 0.9], opacity: [1, 1, 0.6] }}
              transition={{ duration: 1.2 }}
              style={{ transformOrigin: '100px 148px' }}
            />
            {/* Growing stem */}
            <motion.path
              d="M100 146 Q98 108 100 68"
              stroke="#1B6849"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.0, delay: 0.35 }}
            />
            {/* First left leaf */}
            <motion.path
              d="M100 112 C68 112 52 88 60 66 C84 68 98 86 100 112 Z"
              fill="#1B6849"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.65, delay: 0.9 }}
              style={{ transformOrigin: '100px 112px' }}
            />
            {/* Second right leaf */}
            <motion.path
              d="M100 94 C132 94 148 70 140 48 C116 50 102 68 100 94 Z"
              fill="#07452C"
              className="dark:fill-[#E4F0E4]"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.65, delay: 1.15 }}
              style={{ transformOrigin: '100px 94px' }}
            />
            {/* Coral flower bud */}
            <motion.circle
              cx="100"
              cy="52"
              r="11"
              fill="#E8774E"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.3, 1], opacity: 1 }}
              transition={{ duration: 0.7, delay: 1.5 }}
              style={{ transformOrigin: '100px 52px' }}
            />
            {/* Gentle aura */}
            <motion.circle
              cx="100"
              cy="52"
              r="20"
              fill="#E8774E"
              opacity="0.2"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.8, 1.35, 1], opacity: [0, 0.25, 0] }}
              transition={{ duration: 1.4, delay: 1.7 }}
              style={{ transformOrigin: '100px 52px' }}
            />
          </svg>
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="mt-2 text-2xl sm:text-3xl font-semibold"
        >
          Ta graine vient de germer, {displayName}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.0 }}
          className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 max-w-sm"
        >
          Ton jardin intérieur est prêt à t’accueillir. À ton rythme, pas à pas.
        </motion.p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#E4F0E4]/55 via-[#FBFCF6] to-[#FBFCF6] dark:from-[#061810] dark:via-[#081F15] dark:to-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col">
      {/* Progress Header */}
      <div className="w-full max-w-2xl mx-auto px-5 pt-6 pb-2 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => step > 0 && setStep((s) => s - 1)}
          disabled={step === 0}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#07452C]/70 dark:text-[#E4F0E4]/70 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#0C291C] disabled:opacity-0"
          aria-label="Écran précédent"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 flex items-center gap-1.5" aria-label={`Étape ${step + 1} sur ${totalSteps}`}>
          {Array.from({ length: totalSteps }).map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                idx <= step ? 'bg-[#1B6849] dark:bg-[#E8774E]' : 'bg-[#07452C]/12 dark:bg-[#E4F0E4]/15'
              }`}
            />
          ))}
        </div>

        <span className="text-xs font-medium tabular-nums text-[#07452C]/65 dark:text-[#E4F0E4]/65 min-w-[44px] text-right">
          {step + 1}/{totalSteps}
        </span>
      </div>

      {/* Main Single-Question Stage */}
      <div className="flex-1 flex items-center justify-center px-5 py-6">
        <div className="w-full max-w-xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 backdrop-blur-md border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-8 shadow-sm space-y-6"
            >
              {/* Écran 1 : Bienvenue */}
              {step === 0 && (
                <>
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      <Sprout className="w-4 h-4" />
                      <span>SHAPELIFT — Mon Jardin</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-semibold leading-tight">
                      Bienvenue dans ton jardin. À ton rythme, pas à pas.
                    </h1>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                      Ici, pas d’injonctions ni de jugement. Préparons un espace calme qui te ressemble. Comment veux-tu être appelée ?
                    </p>
                  </div>

                  <div>
                    <label htmlFor="onb-name" className="block text-xs font-medium mb-1.5">
                      Ton prénom ou surnom
                    </label>
                    <input
                      id="onb-name"
                      type="text"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ex : Camille"
                      className="w-full min-h-[50px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/18 dark:border-[#E4F0E4]/18 px-4 text-base focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                    />
                  </div>
                </>
              )}

              {/* Écran 2 : Programme disponible */}
              {step === 1 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">Ton programme actif</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      {availablePrograms.length > 1
                        ? 'Tu disposes de deux programmes. Lequel souhaites-tu cultiver en priorité ?'
                        : 'Voici le programme débloqué sur ton compte.'}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {(['objectif-forme-30', 'minceur-maison-90'] as ProgramId[]).map((pid) => {
                      const unlocked = availablePrograms.includes(pid);
                      const selected = programId === pid;
                      const meta = PROGRAM_META[pid];
                      return (
                        <button
                          key={pid}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            if (!unlocked) return;
                            triggerHaptic('soft');
                            setProgramId(pid);
                          }}
                          className={`w-full text-left rounded-2xl p-4 border flex items-center justify-between gap-4 transition-all min-h-[68px] ${
                            !unlocked
                              ? 'opacity-55 border-[#07452C]/10 dark:border-[#E4F0E4]/10 cursor-not-allowed'
                              : selected
                                ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/75 dark:bg-[#1B6849]/35'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/35'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-semibold">{meta.title}</div>
                            <div className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/75 mt-0.5">
                              {unlocked ? meta.durationLabel : 'Programme non activé sur ce compte'}
                            </div>
                          </div>
                          {unlocked ? (
                            selected && <Check className="w-5 h-5 text-[#07452C] dark:text-[#E8774E] shrink-0" />
                          ) : (
                            <Lock className="w-4 h-4 opacity-60 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Écran 3 : Objectif */}
              {step === 2 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">Quel est ton objectif principal ?</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      Aucun objectif chiffré ni contrainte : choisis l’élan qui t’inspire le plus.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {(
                      [
                        ['energy', 'Plus d’énergie', 'Me sentir plus légère, reposée et disponible dans ma journée.'],
                        ['habits', 'De meilleures habitudes', 'Installer des repères réguliers sans pression ni perfection.'],
                        ['joy_of_movement', 'Retrouver le plaisir de bouger', 'Bouger avec envie, à la maison, sans douleur ni contrainte.'],
                        ['organize', 'Mieux s’organiser', 'Alléger ma charge mentale autour des repas et de mes routines.'],
                      ] as [GoalOption, string, string][]
                    ).map(([id, title, desc]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('soft');
                          setGoal(id);
                        }}
                        className={`w-full text-left rounded-2xl p-4 border flex items-center justify-between gap-3 min-h-[60px] transition-all ${
                          goal === id
                            ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/12 hover:bg-[#E4F0E4]/30'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/75 mt-0.5">{desc}</div>
                        </div>
                        {goal === id && <Check className="w-4 h-4 text-[#07452C] dark:text-[#E8774E] shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Écran 4 : Rythme préféré (matin, midi, soir) */}
              {step === 3 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">À quel moment préfères-tu bouger ?</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      Choisis le créneau naturel où tu as le plus de disponibilité pour toi.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        ['matin', 'Le matin', 'Démarrer la journée avec un éveil doux avant le tumulte.', Sunrise],
                        ['midi', 'Le midi', 'Une vraie coupure ressourçante au cœur de la journée.', Sun],
                        ['soir', 'Le soir', 'Relâcher la pression accumulée et préparer le repos.', Sunset],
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
                        className={`w-full text-left rounded-2xl p-4 border flex items-center gap-3.5 transition-all min-h-[64px] ${
                          preferredMoment === id
                            ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/12 hover:bg-[#E4F0E4]/30'
                        }`}
                      >
                        <span className="h-10 w-10 rounded-xl bg-[#FBFCF6] dark:bg-[#061810] flex items-center justify-center text-[#E8774E] shrink-0">
                          <Icon className="w-5 h-5" />
                        </span>
                        <div className="flex-1">
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="mt-0.5 text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">{desc}</div>
                        </div>
                        {preferredMoment === id && <Check className="w-4 h-4 text-[#07452C] dark:text-[#E8774E] shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Écran 5 : Niveau d'activité */}
              {step === 4 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">Où en es-tu avec le mouvement ?</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      Aucune bonne ou mauvaise réponse : nous adaptons les séances à ton point de départ.
                    </p>
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        ['debutante', 'Je démarre', 'Je reprends doucement ou je n’ai pas pratiqué depuis longtemps.'],
                        ['moderee', 'Je marche déjà', 'Je bouge un peu au quotidien et j’ai envie de régularité.'],
                        ['active', 'Je m’entraîne', 'Je suis déjà active et je cherche un cadre apaisé et constant.'],
                      ] as [ActivityLevel, string, string][]
                    ).map(([id, title, desc]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('soft');
                          setActivityLevel(id);
                        }}
                        className={`w-full text-left rounded-2xl p-4 border flex items-center justify-between gap-3 transition-all min-h-[60px] ${
                          activityLevel === id
                            ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/12 hover:bg-[#E4F0E4]/30'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold">{title}</div>
                          <div className="mt-0.5 text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">{desc}</div>
                        </div>
                        {activityLevel === id && <Check className="w-4 h-4 text-[#07452C] dark:text-[#E8774E] shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {/* Écran 6 : Préférences alimentaires & allergies */}
              {step === 5 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">Préférences alimentaires</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      Choisis ton style d’assiette et signale d’éventuelles allergies ou exclusions.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        ['tout', 'Alimentation variée', 'Légumes, fruits, œufs, poissons et viandes douces.'],
                        ['vegetarien', 'Végétarienne', '100 % sans viande ni poisson, pleine de couleurs.'],
                      ] as [DietOption, string, string][]
                    ).map(([id, title, desc]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('soft');
                          setDiet(id);
                        }}
                        className={`text-left rounded-2xl p-4 border transition-all min-h-[76px] ${
                          diet === id
                            ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35'
                            : 'border-[#07452C]/12 dark:border-[#E4F0E4]/12 hover:bg-[#E4F0E4]/30'
                        }`}
                      >
                        <div className="text-sm font-semibold">{title}</div>
                        <div className="mt-0.5 text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">{desc}</div>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <div className="text-xs font-medium">Allergies ou exclusions (facultatif)</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ALLERGY_SUGGESTIONS.map((item) => {
                        const active = allergies.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleAllergy(item)}
                            className={`min-h-[42px] rounded-2xl px-3 py-2 text-xs border transition-colors ${
                              active
                                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent font-medium'
                                : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/40'
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customAllergy}
                        maxLength={40}
                        onChange={(e) => setCustomAllergy(e.target.value)}
                        placeholder="Autre aliment à exclure…"
                        className="flex-1 min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                      />
                      <button
                        type="button"
                        onClick={addCustomAllergy}
                        className="min-h-[44px] rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 text-xs font-medium"
                      >
                        Ajouter
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* Écran 7 : Heure de rappel souhaitée */}
              {step === 6 && (
                <>
                  <div>
                    <h1 className="text-2xl font-semibold">Heure de rappel souhaitée</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      À quelle heure veux-tu ton petit signe bienveillant pour arroser ton jardin ?
                    </p>
                  </div>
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
                        className={`min-h-[60px] rounded-2xl p-3 border text-center transition-colors ${
                          reminderTime === time
                            ? 'border-[#07452C] dark:border-[#E8774E] bg-[#E4F0E4]/70 dark:bg-[#1B6849]/35 font-semibold'
                            : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                        }`}
                      >
                        <div className="text-sm">{label}</div>
                        <div className="text-xs tabular-nums opacity-75">{time}</div>
                      </button>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="onb-time" className="block text-xs font-medium mb-1.5">
                      Heure personnalisée
                    </label>
                    <input
                      id="onb-time"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="min-h-[48px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/18 dark:border-[#E4F0E4]/18 px-4 text-sm tabular-nums"
                    />
                  </div>
                </>
              )}

              {/* Écran 8 : Confirmation adulte + Rappel de santé + Mode doux */}
              {step === 7 && (
                <>
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Cadre de sécurité et bienveillance</span>
                    </div>
                    <h1 className="mt-2 text-2xl font-semibold">Adultes uniquement & rappel de santé</h1>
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
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#E8774E]"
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
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#E8774E]"
                      />
                      <span className="text-sm leading-snug">
                        J’ai lu et compris ce rappel de santé.
                      </span>
                    </label>
                  </div>

                  {/* Option Mode doux */}
                  <div className="pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#E8774E]">
                        <HeartHandshake className="w-4 h-4" />
                        <span>Activer le Mode doux (post-partum récent ou antécédents de troubles alimentaires)</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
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

              {/* Écran 9 : Consentement aux données et aux rappels */}
              {step === 8 && (
                <>
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Tes données en toute confiance</span>
                    </div>
                    <h1 className="mt-2 text-2xl font-semibold">Consentement aux données et aux rappels</h1>
                    <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      Dernière étape avant de faire éclore ton jardin personnel.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <label className="flex items-start gap-3 rounded-2xl bg-[#E4F0E4]/55 dark:bg-[#061810]/70 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 cursor-pointer min-h-[52px]">
                      <input
                        type="checkbox"
                        checked={dataConsentAccepted}
                        onChange={(e) => setDataConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#E8774E]"
                      />
                      <span className="text-sm leading-snug">
                        J’accepte que mes préférences et check-ins quotidiens soient enregistrés de manière strictement privée pour faire vivre mon jardin (exportables et supprimables à tout moment).
                      </span>
                    </label>

                    <label className="flex items-start gap-3 rounded-2xl bg-[#FBFCF6] dark:bg-[#061810]/55 border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-4 cursor-pointer min-h-[52px]">
                      <input
                        type="checkbox"
                        checked={remindersConsentAccepted}
                        onChange={(e) => setRemindersConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-5 w-5 rounded accent-[#07452C] dark:accent-[#E8774E]"
                      />
                      <span className="text-sm leading-snug">
                        Je souhaite recevoir des rappels doux vers {reminderTime} (facultatif et modifiable dans mes réglages).
                      </span>
                    </label>
                  </div>
                </>
              )}

              {error && (
                <p role="alert" className="text-sm text-[#B3431D] dark:text-[#FFB79D]">
                  {error}
                </p>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleNext}
                  className="w-full min-h-[52px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] font-medium text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
                >
                  <span>
                    {saving
                      ? 'Préparation de ta graine…'
                      : step === totalSteps - 1
                        ? 'Planter ma graine'
                        : 'Continuer'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
