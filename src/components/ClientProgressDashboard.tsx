import React, { useMemo } from 'react';
import { ArrowRight, Bell, BellOff, Camera, Sparkles } from 'lucide-react';
import {
  DailyCheckin,
  FoodLogEntry,
  ProgramBundle,
  TabId,
  UserProfile,
  WorkoutLog,
} from '../types/app';
import { FOOD_FAMILY_META, computeWeeklyFoodSummary } from '../lib/mealAnalysis';

interface ClientProgressDashboardProps {
  profile: UserProfile;
  todayCheckin: DailyCheckin;
  recentCheckins: DailyCheckin[];
  foodLogs: FoodLogEntry[];
  workoutLogs: WorkoutLog[];
  programBundle: ProgramBundle;
  onNavigate: (tab: TabId) => void;
  onOpenReminderSettings?: () => void;
  onOpenMealScanner?: () => void;
}

const WEEKDAY_SHORT_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countHabits(c?: DailyCheckin): number {
  if (!c) return 0;
  return [c.mealsDone, c.movementDone, c.waterDone, c.sleepDone].filter(Boolean).length;
}

export const ClientProgressDashboard: React.FC<ClientProgressDashboardProps> = ({
  profile,
  todayCheckin,
  recentCheckins,
  foodLogs,
  workoutLogs,
  programBundle,
  onNavigate,
  onOpenReminderSettings,
  onOpenMealScanner,
}) => {
  const stats = useMemo(() => {
    const todayKey = todayCheckin.dateKey;
    const checkinMap = new Map<string, DailyCheckin>();
    for (const c of recentCheckins) {
      checkinMap.set(c.dateKey, c);
    }
    checkinMap.set(todayKey, todayCheckin);

    const mealCountByDate = new Map<string, number>();
    for (const entry of foodLogs) {
      mealCountByDate.set(entry.dateKey, (mealCountByDate.get(entry.dateKey) || 0) + 1);
    }

    // Last 7 days (oldest -> today)
    const now = new Date();
    const last7: {
      dateKey: string;
      dayLabel: string;
      dateShort: string;
      habits: number;
      meals: number;
      resting: boolean;
      isToday: boolean;
    }[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = formatLocalDateKey(d);
      const chk = checkinMap.get(key);
      last7.push({
        dateKey: key,
        dayLabel: WEEKDAY_SHORT_FR[d.getDay()],
        dateShort: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        habits: countHabits(chk),
        meals: mealCountByDate.get(key) || 0,
        resting: Boolean(chk?.restingDay),
        isToday: offset === 0,
      });
    }

    const todayHabits = countHabits(todayCheckin);
    const weekHabits = last7.reduce((sum, d) => sum + d.habits, 0);
    let totalHabits = 0;
    let activeDays = 0;
    for (const c of checkinMap.values()) {
      const h = countHabits(c);
      totalHabits += h;
      if (h > 0 || c.restingDay || c.dayStarted) activeDays += 1;
    }

    const todayMeals = mealCountByDate.get(todayKey) || 0;
    const weekMeals = last7.reduce((sum, d) => sum + d.meals, 0);
    const totalMeals = foodLogs.length;

    // Gentle consecutive presence streak (counting from today or yesterday, resting days keep continuity)
    let streakDays = 0;
    for (let offset = 0; offset < 60; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = formatLocalDateKey(d);
      const chk = checkinMap.get(key);
      const hasActivity = Boolean(
        chk && (countHabits(chk) > 0 || chk.restingDay || chk.dayStarted)
      ) || (mealCountByDate.get(key) || 0) > 0;
      if (hasActivity) {
        streakDays += 1;
      } else if (offset === 0) {
        // Still allow counting streak ending yesterday so morning users aren't penalized
        continue;
      } else {
        break;
      }
    }

    // Per-pillar count over last 7 days
    const pillarCounts = {
      mealsDone: 0,
      movementDone: 0,
      waterDone: 0,
      sleepDone: 0,
    };
    for (const item of last7) {
      const chk = checkinMap.get(item.dateKey);
      if (!chk) continue;
      if (chk.mealsDone) pillarCounts.mealsDone += 1;
      if (chk.movementDone) pillarCounts.movementDone += 1;
      if (chk.waterDone) pillarCounts.waterDone += 1;
      if (chk.sleepDone) pillarCounts.sleepDone += 1;
    }

    const is90Day = programBundle.programId === 'minceur-maison-90';
    const completedWeeks = (profile.completedWeeks || []).length;
    const programCurrent = is90Day ? completedWeeks : Math.min(30, activeDays);
    const programTotal = is90Day ? 12 : 30;
    const programUnit = is90Day ? 'semaines' : 'jours';
    const programPercent = Math.min(100, Math.round((programCurrent / programTotal) * 100));

    return {
      last7,
      todayHabits,
      weekHabits,
      totalHabits,
      todayMeals,
      weekMeals,
      totalMeals,
      activeDays,
      streakDays,
      pillarCounts,
      programCurrent,
      programTotal,
      programUnit,
      programPercent,
    };
  }, [todayCheckin, recentCheckins, foodLogs, programBundle.programId, profile.completedWeeks]);

  const foodSummary = useMemo(() => computeWeeklyFoodSummary(foodLogs), [foodLogs]);

  const remindersEnabled = Boolean(profile.remindersConsentAccepted);
  const reminderTime = profile.reminderTime || '08:30';

  const pillarRows = [
    { label: 'Nourriture', count: stats.pillarCounts.mealsDone },
    { label: 'Mouvement', count: stats.pillarCounts.movementDone },
    { label: 'Hydratation', count: stats.pillarCounts.waterDone },
    { label: 'Sommeil', count: stats.pillarCounts.sleepDone },
  ];

  return (
    <section
      aria-label="Tableau de bord de progression"
      className="rounded-3xl bg-white/92 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-7 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Tableau de bord · 7 derniers jours
          </p>
          <h2 className="mt-0.5 text-lg sm:text-xl font-semibold tracking-tight text-[#07452C] dark:text-[#F4F7F2]">
            Ta progression en un coup d’œil
          </h2>
        </div>

        <button
          type="button"
          onClick={() => (onOpenReminderSettings ? onOpenReminderSettings() : onNavigate('moi'))}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#07452C]/75 dark:text-[#E4F0E4]/80 hover:text-[#07452C] dark:hover:text-[#FBFCF6] underline underline-offset-4 decoration-[#07452C]/25 dark:decoration-[#E4F0E4]/25 min-h-[36px]"
        >
          {remindersEnabled ? (
            <>
              <Bell className="w-3.5 h-3.5 text-[#E8774E]" />
              <span>Rappel quotidien à {reminderTime}</span>
            </>
          ) : (
            <>
              <BellOff className="w-3.5 h-3.5 opacity-70" />
              <span>Planifier un rappel quotidien</span>
            </>
          )}
        </button>
      </div>

      {/* 4 Clean Counters (no nested cards, hairline dividers) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-5 gap-x-6 pt-5 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
        <div>
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70">
            Habitudes validées
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#07452C] dark:text-[#FBFCF6]">
              {stats.totalHabits}
            </span>
            <span className="text-xs text-[#1B6849] dark:text-[#E8774E] tabular-nums">
              {stats.todayHabits}/4 aujourd’hui
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60 tabular-nums">
            {stats.weekHabits} sur 28 cette semaine
          </p>
        </div>

        <div>
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70">
            Repas enregistrés
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#07452C] dark:text-[#FBFCF6]">
              {stats.totalMeals}
            </span>
            <span className="text-xs text-[#1B6849] dark:text-[#E8774E] tabular-nums">
              {stats.todayMeals} aujourd’hui
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60 tabular-nums">
            {stats.weekMeals} cette semaine
            {foodSummary.photoCountLast7 > 0
              ? ` · ${foodSummary.photoCountLast7} par photo`
              : ''}
          </p>
        </div>

        <div>
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70">
            Jours de présence
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#07452C] dark:text-[#FBFCF6]">
              {stats.activeDays}
            </span>
            <span className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70 tabular-nums">
              {stats.streakDays > 0 ? `${stats.streakDays} j de suite` : 'Reprise douce'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60">
            Jours de repos inclus
          </p>
        </div>

        <div>
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70">
            Séances terminées
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-semibold tracking-tight tabular-nums text-[#07452C] dark:text-[#FBFCF6]">
              {workoutLogs.length}
            </span>
            <span className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/70 tabular-nums">
              {stats.programPercent}% du parcours
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60 tabular-nums">
            {stats.programCurrent}/{stats.programTotal} {stats.programUnit}
          </p>
        </div>
      </div>

      {/* Visual 7-Day Activity + Pillar Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
        {/* 7-day bar chart */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#07452C] dark:text-[#F4F7F2]">
              Rythme de la semaine
            </span>
            <span className="text-[#07452C]/60 dark:text-[#E4F0E4]/65">
              Habitudes (sur 4) · Repas notés
            </span>
          </div>

          <div
            role="img"
            aria-label={`Habitudes validées sur les 7 derniers jours : ${stats.last7
              .map((d) => `${d.dayLabel} ${d.resting ? 'repos' : `${d.habits} sur 4`}, ${d.meals} repas`)
              .join(', ')}`}
            className="grid grid-cols-7 gap-2 sm:gap-3 items-end pt-2"
          >
            {stats.last7.map((day) => {
              const heightPct = day.resting ? 30 : Math.max(8, (day.habits / 4) * 100);
              return (
                <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] tabular-nums text-[#07452C]/70 dark:text-[#E4F0E4]/75">
                    {day.resting ? 'Repos' : `${day.habits}/4`}
                  </span>
                  <div className="w-full max-w-[36px] h-24 rounded-xl bg-[#E4F0E4]/55 dark:bg-[#061810]/70 flex items-end overflow-hidden">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-xl transition-[height] duration-300 ${
                        day.resting
                          ? 'bg-[#A9D3B8]/80 dark:bg-[#1B6849]/50'
                          : day.habits === 4
                            ? 'bg-[#E8774E]'
                            : day.habits > 0
                              ? 'bg-[#1B6849] dark:bg-[#2F8D65]'
                              : 'bg-transparent'
                      }`}
                    />
                  </div>
                  <div className="text-center leading-tight">
                    <div
                      className={`text-xs ${
                        day.isToday
                          ? 'font-semibold text-[#07452C] dark:text-[#E8774E]'
                          : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
                      }`}
                    >
                      {day.dayLabel}
                    </div>
                    <div className="text-[10px] tabular-nums text-[#07452C]/55 dark:text-[#E4F0E4]/55">
                      {day.meals} rep.
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Program progress + 4 pillars breakdown */}
        <div className="lg:col-span-5 space-y-5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#07452C] dark:text-[#F4F7F2] truncate">
                {programBundle.title}
              </span>
              <span className="tabular-nums text-[#07452C]/70 dark:text-[#E4F0E4]/75 shrink-0">
                {stats.programCurrent}/{stats.programTotal} {stats.programUnit}
              </span>
            </div>
            <div
              className="h-2.5 w-full rounded-full bg-[#E4F0E4]/80 dark:bg-[#061810] overflow-hidden"
              role="progressbar"
              aria-valuenow={stats.programPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progression du programme"
            >
              <div
                style={{ width: `${Math.max(stats.programPercent > 0 ? 4 : 0, stats.programPercent)}%` }}
                className="h-full rounded-full bg-[#07452C] dark:bg-[#E8774E] transition-[width] duration-300"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {pillarRows.map((row) => {
              const pct = Math.round((row.count / 7) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#07452C]/80 dark:text-[#E4F0E4]/80">{row.label}</span>
                    <span className="tabular-nums text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                      {row.count}/7
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E4F0E4]/70 dark:bg-[#061810] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-[#1B6849] dark:bg-[#3FA177] transition-[width] duration-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Weekly Plate Variety (from manual + AI-analyzed meals) */}
      {foodSummary.totalLast7 > 0 && (
        <div className="pt-5 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#07452C] dark:text-[#F4F7F2]">
              Équilibre des assiettes (7 j)
            </span>
            <span className="text-[#07452C]/65 dark:text-[#E4F0E4]/70 tabular-nums">
              {foodSummary.photoCountLast7 > 0
                ? `${foodSummary.photoCountLast7} photo(s) analysée(s) · `
                : ''}
              {foodSummary.totalLast7} repas pris en compte
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {FOOD_FAMILY_META.map((fam) => {
              const count = foodSummary.countsByFamily[fam.id];
              const pct = Math.round((count / foodSummary.maxCount) * 100);
              return (
                <div key={fam.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] gap-1">
                    <span className="truncate text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                      {fam.shortLabel}
                    </span>
                    <span className="tabular-nums font-medium">{count}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E4F0E4]/75 dark:bg-[#061810] overflow-hidden">
                    <div
                      style={{ width: `${count > 0 ? Math.max(12, pct) : 0}%` }}
                      className="h-full rounded-full bg-[#1B6849] dark:bg-[#5ECE98] transition-[width] duration-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {foodSummary.latestAiTip && (
            <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/80 flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#E8774E] shrink-0 mt-0.5" />
              <span>
                Dernier repère IA
                {foodSummary.latestAiTitle ? ` (${foodSummary.latestAiTitle})` : ''} :{' '}
                {foodSummary.latestAiTip}
              </span>
            </p>
          )}
        </div>
      )}

      {/* Quiet Quick Actions */}
      <div className="pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="text-[#07452C]/65 dark:text-[#E4F0E4]/65">
          {profile.gentleMode
            ? 'Mode doux actif : uniquement des repères de régularité, sans chiffres culpabilisants.'
            : 'Chaque petit pas compte : photographie ou note tes repas et valide tes habitudes à ton rythme.'}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => (onOpenMealScanner ? onOpenMealScanner() : onNavigate('recettes'))}
            className="inline-flex items-center gap-1.5 font-medium text-[#1B6849] dark:text-[#5ECE98] hover:underline min-h-[36px]"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Photo / noter un repas</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('suivi')}
            className="inline-flex items-center gap-1 font-medium text-[#07452C] dark:text-[#E4F0E4] hover:underline min-h-[36px]"
          >
            <span>Voir le suivi détaillé</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
