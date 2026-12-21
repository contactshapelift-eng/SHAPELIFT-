import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Droplets,
  Flame,
  Heart,
  Moon,
  Play,
  Sparkles,
  Sun,
  Utensils,
  Wind,
} from 'lucide-react';
import { DailyCheckin, ProgramBundle, UserProfile, WorkoutCircuit, WorkoutLog } from '../types/app';
import { getMissionForDay, getWeekForDay } from '../data/demoPrograms';
import { THREE_PHASES, TWELVE_WEEKS_PROGRAM } from '../data/saasCatalog';
import { WORKOUT_CIRCUITS } from '../data/workoutsData';
import { getIsoWeekKey } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';
import { CHALLENGE_LABELS, EQUIPMENT_LABELS, MOMENT_LABELS } from '../lib/recommendations';
import { BreathingModal } from './BreathingModal';

interface TodayViewProps {
  profile: UserProfile;
  programBundle: ProgramBundle;
  todayCheckin: DailyCheckin;
  recentCheckins: DailyCheckin[];
  workoutLogs: WorkoutLog[];
  onStartWorkout: (circuit: WorkoutCircuit) => void;
  onUpdateCheckin: (next: DailyCheckin) => Promise<void>;
  onClaimRestDay: (weekKey: string) => Promise<void>;
  onToggleWeeklyHabit: (habitKey: string) => Promise<void>;
  onToggleCompletedWeek?: (week: number) => Promise<void>;
  initialViewMode?: 'today' | 'roadmap' | 'activity' | 'habits';
}

const MOOD_OPTIONS = ['Sereine', 'Énergique', 'Fatiguée', 'À l’écoute', 'Joyeuse'];

const LeafUnfurlBurst: React.FC<{ active: boolean }> = ({ active }) => {
  if (!active) return null;
  return (
    <motion.svg
      viewBox="0 0 36 36"
      className="w-7 h-7 pointer-events-none shrink-0"
      initial={{ scale: 0.4, opacity: 0, rotate: -18 }}
      animate={{ scale: [0.6, 1.2, 1], opacity: [0, 1, 1], rotate: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    >
      <path d="M18 30 Q18 20 18 11" stroke="#1B6849" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M18 22 C11 22 8 15 11 10 C15 11 18 16 18 22 Z" fill="#1B6849" />
      <path d="M18 18 C25 18 28 11 25 6 C21 7 18 12 18 18 Z" fill="#E8774E" />
    </motion.svg>
  );
};

export const TodayView: React.FC<TodayViewProps> = ({
  profile,
  programBundle,
  todayCheckin,
  recentCheckins,
  workoutLogs,
  onStartWorkout,
  onUpdateCheckin,
  onClaimRestDay,
  onToggleWeeklyHabit,
  onToggleCompletedWeek,
  initialViewMode,
}) => {
  const [viewMode, setViewMode] = useState<'today' | 'roadmap' | 'activity' | 'habits'>(
    initialViewMode || 'today'
  );

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(1);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const [savingRest, setSavingRest] = useState(false);
  const [justCheckedField, setJustCheckedField] = useState<string | null>(null);
  const completedWeeks = profile.completedWeeks || [];

  const dayNumber = Math.max(1, recentCheckins.length || 1);
  const mission = useMemo(() => getMissionForDay(programBundle, dayNumber), [programBundle, dayNumber]);
  const weekGoal = useMemo(() => getWeekForDay(programBundle, dayNumber), [programBundle, dayNumber]);

  const currentWeekKey = getIsoWeekKey();
  const restAlreadyUsedThisWeek = (profile.restDaysUsedWeeks || []).includes(currentWeekKey);
  const weeklyHabitsDone = profile.weeklyHabitsDone || [];

  const presenceCount = useMemo(() => {
    return recentCheckins.filter(
      (c) => c.restingDay || c.dayStarted || c.mealsDone || c.movementDone || c.waterDone || c.sleepDone
    ).length;
  }, [recentCheckins]);

  const pulseSprout = (key: string) => {
    setJustCheckedField(key);
    window.setTimeout(() => setJustCheckedField((curr) => (curr === key ? null : curr)), 900);
  };

  const toggleHabit = (field: 'mealsDone' | 'movementDone' | 'waterDone' | 'sleepDone') => {
    const nextVal = !todayCheckin[field];
    triggerHaptic(nextVal ? 'success' : 'soft');
    if (nextVal) pulseSprout(field);
    void onUpdateCheckin({
      ...todayCheckin,
      [field]: nextVal,
    });
  };

  const handleStartDay = () => {
    triggerHaptic('success');
    pulseSprout('dayStarted');
    void onUpdateCheckin({
      ...todayCheckin,
      dayStarted: !todayCheckin.dayStarted,
    });
  };

  const handleEnergyChange = (level: number) => {
    triggerHaptic('soft');
    pulseSprout('energy');
    void onUpdateCheckin({
      ...todayCheckin,
      energyLevel: level,
    });
  };

  const handleMoodChange = (mood: string) => {
    triggerHaptic('soft');
    pulseSprout('mood');
    void onUpdateCheckin({
      ...todayCheckin,
      mood,
    });
  };

  const handleRestDay = async () => {
    if (restAlreadyUsedThisWeek && !todayCheckin.restingDay) return;
    setSavingRest(true);
    try {
      triggerHaptic('success');
      await onClaimRestDay(currentWeekKey);
      await onUpdateCheckin({
        ...todayCheckin,
        restingDay: true,
      });
    } finally {
      setSavingRest(false);
    }
  };

  const sessionTitle =
    profile.gentleMode && mission.gentleAlternativeTitle
      ? mission.gentleAlternativeTitle
      : mission.sessionTitle;
  const sessionDuration =
    profile.gentleMode && mission.gentleDurationMin
      ? mission.gentleDurationMin
      : mission.durationMin;
  const sessionEffort = profile.gentleMode
    ? 'Douceur prioritaire'
    : mission.intensity === 'douce'
      ? 'Effort doux'
      : 'Effort modéré';

  // Week progress for 3-month program
  const totalWeekHabits = weekGoal?.focusPillars.length || 0;
  const completedWeekHabits = weekGoal
    ? weekGoal.focusPillars.filter((_, idx) => weeklyHabitsDone.includes(`${currentWeekKey}:${idx}`)).length
    : 0;
  const weekProgressPct =
    totalWeekHabits > 0 ? Math.round((completedWeekHabits / totalWeekHabits) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Top Presence + Breath Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            {programBundle.title} · Jour {dayNumber}
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">
            {viewMode === 'roadmap'
              ? 'Programme'
              : viewMode === 'activity'
                ? 'Activité'
                : viewMode === 'habits'
                  ? 'Habitudes'
                  : 'Aujourd’hui'}
          </h1>
          {(profile.preferredMoment || profile.equipment || profile.cookingTimeMin || profile.mainChallenge) && (
            <p className="mt-1 text-xs text-[#07452C]/65 dark:text-[#D6E8DE]/75">
              {[
                profile.preferredMoment ? MOMENT_LABELS[profile.preferredMoment] : null,
                profile.equipment ? EQUIPMENT_LABELS[profile.equipment] : null,
                typeof profile.cookingTimeMin === 'number' ? `cuisine ~${profile.cookingTimeMin} min` : null,
                profile.mainChallenge ? `cap : ${CHALLENGE_LABELS[profile.mainChallenge].toLowerCase()}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-4 py-2.5 text-xs font-medium tabular-nums">
            <span className="font-semibold text-sm">{presenceCount}</span> jour(s) de présence bienveillante
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('breath');
              setBreathingOpen(true);
            }}
            className="min-h-[44px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-4 py-2.5 text-sm font-medium inline-flex items-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all whitespace-nowrap"
          >
            <Wind className="w-4 h-4" />
            <span>Respirer 2 minutes</span>
          </button>
        </div>
      </div>

      {/* View Switcher: Aujourd'hui, Programme, Activité, Habitudes */}
      <div className="flex flex-wrap gap-1 rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 w-fit max-w-full">
        {(
          [
            ['today', 'Mission du jour'],
            ['roadmap', `Programme (${completedWeeks.length}/12)`],
            ['activity', 'Activité'],
            ['habits', 'Habitudes'],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => setViewMode(mode)}
            className={`min-h-[40px] rounded-xl px-3.5 sm:px-4 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              viewMode === mode
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:text-[#07452C] dark:hover:text-[#FBFCF6]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Gentle Mode Reminder Banner */}
      {profile.gentleMode && (
        <div className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/30 px-4 py-3 text-xs text-[#8C3618] dark:text-[#FFC0AA] leading-relaxed">
          <strong>Mode doux actif :</strong> séances intenses désactivées, zéro chiffre de poids ou calorie. Pense à demander l’avis d’un professionnel de santé en cas de besoin.
        </div>
      )}

      {viewMode === 'roadmap' && (
        <div className="space-y-8">
          {THREE_PHASES.map((phase) => (
            <section key={phase.phase} className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  Phase {phase.phase} · {phase.weeksLabel}
                </p>
                <h2 className="text-xl font-semibold">{phase.title}</h2>
                <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 mt-0.5">
                  {phase.objective}
                </p>
              </div>
              <div className="space-y-2.5">
                {TWELVE_WEEKS_PROGRAM.filter((w) => w.phase === phase.phase).map((week) => {
                  const isDone = completedWeeks.includes(week.week);
                  const isOpen = expandedWeek === week.week;
                  return (
                    <article
                      key={week.week}
                      className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedWeek(isOpen ? null : week.week)}
                        aria-expanded={isOpen}
                        className="w-full p-5 text-left flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#E8774E]">
                            Semaine {week.week}{isDone ? ' · Terminée' : ''}
                          </p>
                          <h3 className="text-base font-semibold">{week.title}</h3>
                          <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 mt-0.5">
                            {week.objective}
                          </p>
                        </div>
                        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 pt-1 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-3 text-xs sm:text-sm">
                          <p className="leading-relaxed text-[#07452C]/85 dark:text-[#E4F0E4]/85">
                            {week.lessonSummary}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3">
                              <strong>Mission :</strong> {week.mission}
                            </div>
                            <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3">
                              <strong>Fiche PDF :</strong> {week.pdfTitle}
                            </div>
                            <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3">
                              <strong>Nutrition :</strong> {week.nutritionAction}
                            </div>
                            <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3">
                              <strong>Mouvement :</strong> {week.sportAction}
                            </div>
                          </div>
                          <p className="text-xs text-[#1B6849] dark:text-[#E8774E]">
                            <strong>Habitude clé :</strong> {week.habit} — <em>{week.tip}</em>
                          </p>
                          {onToggleCompletedWeek && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(isDone ? 'soft' : 'success');
                                void onToggleCompletedWeek(week.week);
                              }}
                              className={`min-h-[42px] rounded-xl px-4 text-xs font-semibold inline-flex items-center gap-1.5 ${
                                isDone
                                  ? 'bg-[#E4F0E4] dark:bg-[#1B6849] text-[#07452C] dark:text-[#FBFCF6]'
                                  : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isDone ? 'Semaine complétée (annuler)' : 'Marquer cette semaine terminée'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {viewMode === 'today' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* 3 MONTHS PROGRAM: Weekly Objective + Checkable Weekly Habits + Progression */}
          {weekGoal && (
            <section className="rounded-3xl bg-[#E4F0E4]/75 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  <Sparkles className="w-4 h-4" />
                  <span>Objectif de la semaine</span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[#07452C] dark:text-[#E4F0E4]">
                  {completedWeekHabits}/{totalWeekHabits} habitudes ({weekProgressPct}%)
                </span>
              </div>

              <div>
                <h2 className="text-xl font-semibold">{weekGoal.title}</h2>
                <p className="mt-1 text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                  {weekGoal.intention}
                </p>
              </div>

              {/* Weekly Progress Bar */}
              <div className="h-2.5 w-full rounded-full bg-white/80 dark:bg-[#061810] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-[#1B6849] dark:bg-[#E8774E]"
                  initial={false}
                  animate={{ width: `${weekProgressPct}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>

              {/* Checkable Weekly Habits */}
              <div className="space-y-2 pt-1">
                {weekGoal.focusPillars.map((habitText, idx) => {
                  const key = `${currentWeekKey}:${idx}`;
                  const checked = weeklyHabitsDone.includes(key);
                  return (
                    <motion.button
                      key={key}
                      type="button"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => {
                        triggerHaptic(checked ? 'soft' : 'success');
                        if (!checked) pulseSprout(key);
                        void onToggleWeeklyHabit(key);
                      }}
                      className={`w-full text-left rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 min-h-[48px] transition-colors ${
                        checked
                          ? 'bg-white/90 dark:bg-[#1B6849]/35 border-[#1B6849]/35'
                          : 'bg-white/55 dark:bg-[#061810]/55 border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-white/80'
                      }`}
                    >
                      <span className={`text-xs sm:text-sm ${checked ? 'font-medium' : ''}`}>
                        {habitText}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <LeafUnfurlBurst active={justCheckedField === key} />
                        <span
                          className={`h-6 w-6 rounded-full flex items-center justify-center border ${
                            checked
                              ? 'bg-[#07452C] dark:bg-[#E8774E] border-transparent text-[#FBFCF6]'
                              : 'border-[#07452C]/25 dark:border-[#E4F0E4]/25'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 30 DAYS & DAILY MISSION CARD */}
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                Mission du jour · {mission.title}
              </span>
              <span className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {sessionDuration} min
              </span>
            </div>

            <div>
              <h2 className="text-xl font-semibold">{sessionTitle}</h2>
              <p className="mt-1 text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/75">
                Niveau d’effort : {sessionEffort}
              </p>
            </div>

            <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs leading-relaxed">
              <div>
                <div className="font-semibold text-[#07452C] dark:text-[#E4F0E4] mb-1">
                  Repère assiette
                </div>
                <p className="text-[#07452C]/75 dark:text-[#E4F0E4]/75">{mission.nutritionFocus}</p>
              </div>
              <div>
                <div className="font-semibold text-[#07452C] dark:text-[#E4F0E4] mb-1">
                  Hydratation & calme
                </div>
                <p className="text-[#07452C]/75 dark:text-[#E4F0E4]/75">{mission.hydrationTip}</p>
              </div>
            </div>

            {/* Interactive « Commencer ma journée » CTA + Kickoff Drawer */}
            <div className="pt-2 space-y-3">
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={handleStartDay}
                className={`w-full min-h-[50px] rounded-2xl px-6 py-3 text-sm font-medium flex items-center justify-center gap-2.5 transition-colors ${
                  todayCheckin.dayStarted
                    ? 'bg-[#E4F0E4] dark:bg-[#1B6849] text-[#07452C] dark:text-[#FBFCF6]'
                    : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] shadow-sm hover:opacity-95'
                }`}
              >
                {todayCheckin.dayStarted ? (
                  <>
                    <Sun className="w-4 h-4 text-[#E8774E] dark:text-[#FBFCF6]" />
                    <span>Journée commencée avec douceur</span>
                    <LeafUnfurlBurst active={justCheckedField === 'dayStarted'} />
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>Commencer ma journée</span>
                  </>
                )}
              </motion.button>

              <AnimatePresence>
                {todayCheckin.dayStarted && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 text-xs space-y-2"
                  >
                    <div className="font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      Intention du jour : {mission.mindfulnessTip}
                    </div>
                    <p className="text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                      Coche tes rituels à droite au fil de la journée pour voir tes plantes grandir dans Mon Jardin.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* Guided Movement Sessions Launcher */}
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Séances guidées</h2>
                <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                  Chrono plein écran, variantes faciles & arrêt libre à tout moment.
                </p>
              </div>
              {workoutLogs.length > 0 && (
                <span className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E] tabular-nums">
                  {workoutLogs.length} séance(s) vécue(s)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {WORKOUT_CIRCUITS.filter((c) => !profile.gentleMode || c.gentleFriendly).map((circuit) => (
                <button
                  key={circuit.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('soft');
                    onStartWorkout(circuit);
                  }}
                  className="text-left rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 hover:border-[#1B6849] dark:hover:border-[#E8774E] transition-colors flex flex-col justify-between gap-2 min-h-[96px]"
                >
                  <div>
                    <div className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                      {circuit.category === 'circuit'
                        ? 'Circuit guidé'
                        : circuit.category === 'base'
                          ? 'Exercices de base'
                          : 'Marche guidée'}{' '}
                      · {circuit.durationMin} min
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">{circuit.title}</div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                    <span>{circuit.exercises.length} étapes</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#07452C] dark:text-[#E8774E]">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Lancer
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Weekly Offered Rest Day */}
          <section className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4] shrink-0">
                <Coffee className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold">Jour de repos offert cette semaine</h3>
                <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 mt-0.5">
                  {todayCheckin.restingDay
                    ? 'Tu as activé ton repos aujourd’hui. Ton jardin se ressource avec toi.'
                    : restAlreadyUsedThisWeek
                      ? 'Ton jour de repos offert a déjà été utilisé cette semaine.'
                      : 'Besoin de souffler ? Prends ton jour de pause sans briser ta série.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={savingRest || todayCheckin.restingDay || restAlreadyUsedThisWeek}
              onClick={handleRestDay}
              className="min-h-[44px] rounded-2xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/30 disabled:opacity-50"
            >
              {todayCheckin.restingDay
                ? 'Repos activé'
                : restAlreadyUsedThisWeek
                  ? 'Déjà utilisé'
                  : 'Prendre mon jour de repos'}
            </button>
          </section>
        </div>

        {/* Daily Checklist + Energy + Mood with Sprout Micro-animations */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
            <h2 className="text-lg font-semibold">Checklist quotidienne</h2>

            <div className="space-y-2.5">
              {(
                [
                  ['mealsDone', 'Repas planifiés', 'Nourrit ton arbre fruitier', Utensils],
                  ['movementDone', 'Mouvement', 'Fait éclore ta fleur', Flame],
                  ['waterDone', 'Hydratation selon la soif', 'Anime ton petit ruisseau', Droplets],
                  ['sleepDone', 'Récupération et sommeil', 'Allume ta lanterne lunaire', Moon],
                ] as const
              ).map(([field, title, subtitle, Icon]) => {
                const checked = todayCheckin[field];
                return (
                  <motion.button
                    key={field}
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => toggleHabit(field)}
                    className={`w-full text-left rounded-2xl p-3.5 border flex items-center justify-between gap-3 min-h-[62px] transition-colors ${
                      checked
                        ? 'bg-[#E4F0E4]/80 dark:bg-[#1B6849]/35 border-[#1B6849]/35 dark:border-[#E4F0E4]/20'
                        : 'bg-[#FBFCF6]/70 dark:bg-[#061810]/60 border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/35'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                            : 'bg-[#E4F0E4]/70 dark:bg-[#0C291C] text-[#07452C] dark:text-[#E4F0E4]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{title}</div>
                        <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 truncate">
                          {subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <LeafUnfurlBurst active={justCheckedField === field} />
                      <motion.span
                        animate={{ scale: checked ? [1, 1.22, 1] : 1 }}
                        transition={{ duration: 0.22 }}
                        className={`h-7 w-7 rounded-full flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[#07452C] dark:bg-[#E8774E] border-transparent text-[#FBFCF6]'
                            : 'border-[#07452C]/25 dark:border-[#E4F0E4]/25'
                        }`}
                      >
                        {checked && <Check className="w-4 h-4" />}
                      </motion.span>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Énergie 1..5 */}
            <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
              <div className="flex items-center justify-between text-xs font-medium mb-2">
                <span>Énergie</span>
                <span className="tabular-nums text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1">
                  {justCheckedField === 'energy' && <LeafUnfurlBurst active />}
                  {todayCheckin.energyLevel}/5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <motion.button
                    key={lvl}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleEnergyChange(lvl)}
                    className={`min-h-[42px] rounded-xl text-sm font-medium tabular-nums transition-colors ${
                      todayCheckin.energyLevel === lvl
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                        : 'bg-[#E4F0E4]/60 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80 hover:bg-[#E4F0E4]'
                    }`}
                  >
                    {lvl}
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Humeur */}
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs font-medium mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-[#E8774E]" />
                  <span>Humeur</span>
                </span>
                {justCheckedField === 'mood' && <LeafUnfurlBurst active />}
              </div>
              <div className="flex flex-wrap gap-2">
                {MOOD_OPTIONS.map((mood) => (
                  <motion.button
                    key={mood}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleMoodChange(mood)}
                    className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                      todayCheckin.mood === mood
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                        : 'bg-[#E4F0E4]/55 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80 hover:bg-[#E4F0E4]'
                    }`}
                  >
                    {mood}
                  </motion.button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
      )}

      {viewMode === 'activity' && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Séances guidées & mouvement</h2>
                <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                  Choisis une séance adaptée à ton énergie du jour, sans matériel obligatoire.
                </p>
              </div>
              <span className="text-xs font-medium text-[#1B6849] dark:text-[#5ECE98] tabular-nums">
                {workoutLogs.length} séance{workoutLogs.length > 1 ? 's' : ''} réalisée{workoutLogs.length > 1 ? 's' : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {WORKOUT_CIRCUITS.filter((c) => !profile.gentleMode || c.gentleFriendly).map((circuit) => (
                <button
                  key={circuit.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('soft');
                    onStartWorkout(circuit);
                  }}
                  className="text-left rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 hover:border-[#1B6849] dark:hover:border-[#E8774E] transition-colors flex flex-col justify-between gap-3 min-h-[112px]"
                >
                  <div>
                    <div className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                      {circuit.category === 'circuit'
                        ? 'Circuit guidé'
                        : circuit.category === 'base'
                          ? 'Exercices de base'
                          : 'Marche guidée'}{' '}
                      · {circuit.durationMin} min
                    </div>
                    <div className="mt-1 text-sm font-semibold">{circuit.title}</div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                    <span>{circuit.exercises.length} étapes</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#07452C] dark:text-[#E8774E]">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Lancer
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-semibold">Dernières séances enregistrées</h2>
            {workoutLogs.length === 0 ? (
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Lance ta première séance guidée ci-dessus pour suivre ton historique ici.
              </p>
            ) : (
              <div className="space-y-2.5">
                {workoutLogs.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{log.circuitTitle}</div>
                      <div className="text-[#07452C]/65 dark:text-[#E4F0E4]/65 tabular-nums">
                        {log.dateKey} {log.gentleVariant ? '· Variante douce' : ''}
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums text-[#1B6849] dark:text-[#5ECE98] shrink-0">
                      {log.durationMin} min
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {viewMode === 'habits' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-5">
            <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
              <h2 className="text-lg font-semibold">Habitudes quotidiennes</h2>
              <div className="space-y-2.5">
                {(
                  [
                    ['mealsDone', 'Repas planifiés', 'Nourrit ton arbre fruitier', Utensils],
                    ['movementDone', 'Mouvement', 'Fait éclore ta fleur', Flame],
                    ['waterDone', 'Hydratation selon la soif', 'Anime ton petit ruisseau', Droplets],
                    ['sleepDone', 'Récupération et sommeil', 'Allume ta lanterne lunaire', Moon],
                  ] as const
                ).map(([field, title, subtitle, Icon]) => {
                  const checked = todayCheckin[field];
                  return (
                    <motion.button
                      key={field}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => toggleHabit(field)}
                      className={`w-full text-left rounded-2xl p-3.5 border flex items-center justify-between gap-3 min-h-[62px] transition-colors ${
                        checked
                          ? 'bg-[#E4F0E4]/80 dark:bg-[#1B6849]/35 border-[#1B6849]/35 dark:border-[#E4F0E4]/20'
                          : 'bg-[#FBFCF6]/70 dark:bg-[#061810]/60 border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/35'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                              : 'bg-[#E4F0E4]/70 dark:bg-[#0C291C] text-[#07452C] dark:text-[#E4F0E4]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{title}</div>
                          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 truncate">
                            {subtitle}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`h-7 w-7 rounded-full flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[#07452C] dark:bg-[#E8774E] border-transparent text-[#FBFCF6]'
                            : 'border-[#07452C]/25 dark:border-[#E4F0E4]/25'
                        }`}
                      >
                        {checked && <Check className="w-4 h-4" />}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <span className="h-10 w-10 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4] shrink-0">
                  <Coffee className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Jour de repos offert cette semaine</h3>
                  <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 mt-0.5">
                    {todayCheckin.restingDay
                      ? 'Repos activé aujourd’hui.'
                      : restAlreadyUsedThisWeek
                        ? 'Déjà utilisé cette semaine.'
                        : 'Prends une pause sans briser ta série.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingRest || todayCheckin.restingDay || restAlreadyUsedThisWeek}
                onClick={handleRestDay}
                className="min-h-[44px] rounded-2xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/30 disabled:opacity-50"
              >
                {todayCheckin.restingDay
                  ? 'Repos activé'
                  : restAlreadyUsedThisWeek
                    ? 'Déjà utilisé'
                    : 'Activer le repos'}
              </button>
            </section>
          </div>

          <div className="lg:col-span-6 space-y-5">
            {weekGoal && (
              <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">Habitudes de la semaine</h2>
                    <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                      {weekGoal.title}
                    </p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#1B6849] dark:text-[#5ECE98]">
                    {weekProgressPct}%
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E4F0E4] dark:bg-[#061810] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1B6849] dark:bg-[#E8774E] transition-all"
                    style={{ width: `${weekProgressPct}%` }}
                  />
                </div>
                <div className="space-y-2">
                  {weekGoal.focusPillars.map((habitText, idx) => {
                    const key = `${currentWeekKey}:${idx}`;
                    const checked = weeklyHabitsDone.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          triggerHaptic(checked ? 'soft' : 'success');
                          void onToggleWeeklyHabit(key);
                        }}
                        className={`w-full text-left rounded-2xl px-4 py-3 border flex items-center justify-between gap-3 min-h-[48px] transition-colors ${
                          checked
                            ? 'bg-[#E4F0E4]/75 dark:bg-[#1B6849]/35 border-[#1B6849]/35'
                            : 'bg-[#FBFCF6] dark:bg-[#061810] border-[#07452C]/10 dark:border-[#E4F0E4]/10'
                        }`}
                      >
                        <span className={`text-xs sm:text-sm ${checked ? 'font-medium' : ''}`}>
                          {habitText}
                        </span>
                        <span
                          className={`h-6 w-6 rounded-full flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-[#07452C] dark:bg-[#E8774E] border-transparent text-[#FBFCF6]'
                              : 'border-[#07452C]/25 dark:border-[#E4F0E4]/25'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>Énergie du jour</span>
                <span className="tabular-nums text-[#1B6849] dark:text-[#E8774E]">
                  {todayCheckin.energyLevel}/5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleEnergyChange(lvl)}
                    className={`min-h-[42px] rounded-xl text-sm font-medium tabular-nums transition-colors ${
                      todayCheckin.energyLevel === lvl
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                        : 'bg-[#E4F0E4]/60 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                {MOOD_OPTIONS.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => handleMoodChange(mood)}
                    className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                      todayCheckin.mood === mood
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                        : 'bg-[#E4F0E4]/55 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80'
                    }`}
                  >
                    {mood}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      <BreathingModal open={breathingOpen} onClose={() => setBreathingOpen(false)} />
    </div>
  );
};
