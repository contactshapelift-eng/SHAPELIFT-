import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookHeart,
  Camera,
  Eye,
  EyeOff,
  Film,
  Moon,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react';
import {
  DailyCheckin,
  FoodLogEntry,
  JournalEntry,
  UserProfile,
  WeeklyReview,
  WorkoutLog,
} from '../types/app';
import { getIsoWeekKey } from '../lib/firestoreService';
import { FOOD_FAMILY_META, computeWeeklyFoodSummary } from '../lib/mealAnalysis';
import { WeeklyReviewModal } from './WeeklyReviewModal';
import { JournalView } from './JournalView';
import { BonusLibraryView } from './BonusLibraryView';

interface TrackingViewProps {
  profile: UserProfile;
  recentCheckins: DailyCheckin[];
  workoutLogs: WorkoutLog[];
  weeklyReviews: WeeklyReview[];
  journalEntries: JournalEntry[];
  foodLogs?: FoodLogEntry[];
  onOpenMealScanner?: () => void;
  onSaveWeeklyReview: (review: Omit<WeeklyReview, 'uid' | 'createdAt' | 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onSaveJournalEntry: (entry: Omit<JournalEntry, 'uid' | 'createdAt' | 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onDeleteJournalEntry: (entryId: string) => Promise<void>;
  initialSubTab?: 'courbes' | 'journal' | 'bonus';
}

const SimpleBarChart: React.FC<{
  title: string;
  subtitle: string;
  Icon: React.ElementType;
  items: { label: string; value: number; max: number; active: boolean }[];
  color: string;
}> = ({ title, subtitle, Icon, items, color }) => {
  return (
    <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">{subtitle}</p>
        </div>
        <span className="h-9 w-9 rounded-xl bg-[#E4F0E4]/75 dark:bg-[#061810] flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4]">
          <Icon className="w-4 h-4" />
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60 py-6 text-center">
          Tes premières données apparaîtront au fil de tes coches dans Aujourd’hui.
        </p>
      ) : (
        <div className="flex items-end justify-between gap-2 h-28 pt-2">
          {items.map((item, idx) => {
            const pct = Math.max(12, Math.round((item.value / Math.max(1, item.max)) * 100));
            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full max-w-[30px] rounded-xl bg-[#E4F0E4]/45 dark:bg-[#061810] h-full flex items-end overflow-hidden">
                  <div
                    className="w-full rounded-xl transition-all duration-300"
                    style={{
                      height: `${item.active ? pct : 10}%`,
                      backgroundColor: item.active ? color : '#94A3B844',
                    }}
                  />
                </div>
                <span className="text-[10px] font-medium opacity-70 tabular-nums">{item.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const TrackingView: React.FC<TrackingViewProps> = ({
  profile,
  recentCheckins,
  workoutLogs,
  weeklyReviews,
  journalEntries,
  foodLogs = [],
  onOpenMealScanner,
  onSaveWeeklyReview,
  onSaveJournalEntry,
  onDeleteJournalEntry,
  initialSubTab,
}) => {
  const [subTab, setSubTab] = useState<'courbes' | 'journal' | 'bonus'>(initialSubTab || 'courbes');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [showOptionalMetrics, setShowOptionalMetrics] = useState(false);
  const foodSummary = useMemo(() => computeWeeklyFoodSummary(foodLogs), [foodLogs]);

  const currentWeekKey = getIsoWeekKey();
  const currentWeekReview = weeklyReviews.find((r) => r.weekKey === currentWeekKey);

  const last7Days = useMemo(() => {
    return [...recentCheckins]
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-7);
  }, [recentCheckins]);

  const energyBars = last7Days.map((c) => ({
    label: c.dateKey.slice(8),
    value: c.energyLevel,
    max: 5,
    active: true,
  }));

  const sleepBars = last7Days.map((c) => ({
    label: c.dateKey.slice(8),
    value: c.sleepDone ? 5 : 1,
    max: 5,
    active: c.sleepDone,
  }));

  const movementBars = last7Days.map((c) => ({
    label: c.dateKey.slice(8),
    value: c.movementDone ? 5 : 1,
    max: 5,
    active: c.movementDone,
  }));

  const habitsBars = last7Days.map((c) => {
    const count =
      (c.mealsDone ? 1 : 0) +
      (c.movementDone ? 1 : 0) +
      (c.waterDone ? 1 : 0) +
      (c.sleepDone ? 1 : 0);
    return {
      label: c.dateKey.slice(8),
      value: Math.max(0.5, count),
      max: 4,
      active: count > 0,
    };
  });

  const presenceDays = recentCheckins.filter(
    (c) => c.restingDay || c.dayStarted || c.mealsDone || c.movementDone || c.waterDone || c.sleepDone
  ).length;

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            À l’écoute de tes ressentis · Sans pression
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">
            Suivi & Ressources
          </h1>
        </div>

        <div className="inline-flex rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('courbes')}
            className={`min-h-[42px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'courbes'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Courbes & Bilan</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('journal')}
            className={`min-h-[42px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'journal'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            <BookHeart className="w-3.5 h-3.5" />
            <span>Journal</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bonus')}
            className={`min-h-[42px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'bonus'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Bonus</span>
          </button>
        </div>
      </div>

      {subTab === 'courbes' && (
        <div className="space-y-6">
          {/* Guided Weekly Review Callout */}
          <section className="rounded-3xl bg-[#E4F0E4]/75 dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Bilan hebdomadaire guidé · {currentWeekKey}</span>
              </div>
              <h2 className="text-lg font-semibold">
                {currentWeekReview
                  ? 'Bilan de cette semaine enregistré'
                  : 'Prends 2 minutes pour faire le point en douceur'}
              </h2>
              <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                {currentWeekReview
                  ? `Intention : « ${currentWeekReview.nextIntention || currentWeekReview.movementFeel} »`
                  : 'Une question par écran pour célébrer tes pas et ajuster ton rythme.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setReviewModalOpen(true)}
              className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs sm:text-sm font-semibold shrink-0"
            >
              {currentWeekReview ? 'Modifier mon bilan' : 'Faire mon bilan guidé'}
            </button>
          </section>

          {/* 4 Simple Non-Judgmental Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SimpleBarChart
              title="Énergie (7 derniers jours)"
              subtitle="Échelle douce de 1 à 5"
              Icon={Sun}
              items={energyBars}
              color="#E8774E"
            />
            <SimpleBarChart
              title="Habitudes complétées"
              subtitle="Sur les 4 piliers du jardin"
              Icon={Sparkles}
              items={habitsBars}
              color="#1B6849"
            />
            <SimpleBarChart
              title="Sommeil & récupération"
              subtitle="Soirées avec rituel apaisé"
              Icon={Moon}
              items={sleepBars}
              color="#07452C"
            />
            <SimpleBarChart
              title="Mouvement & séances"
              subtitle={`${workoutLogs.length} séance(s) guidée(s) enregistrée(s)`}
              Icon={Activity}
              items={movementBars}
              color="#1B6849"
            />
          </div>

          {/* Weekly Food Variety & AI Meal Insights */}
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-semibold inline-flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98]" />
                  <span>Variété alimentaire (7 derniers jours)</span>
                </h3>
                <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 mt-0.5 tabular-nums">
                  {foodSummary.totalLast7 > 0
                    ? `${foodSummary.totalLast7} repas enregistré(s)${
                        foodSummary.photoCountLast7 > 0
                          ? ` · ${foodSummary.photoCountLast7} analysé(s) par photo`
                          : ''
                      } · Sans calcul de calories`
                    : 'Issue de tes repas notés et photographiés (sans calcul de calories)'}
                </p>
              </div>
              {onOpenMealScanner && (
                <button
                  type="button"
                  onClick={onOpenMealScanner}
                  className="min-h-[38px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]"
                >
                  <Camera className="w-3.5 h-3.5 text-[#E8774E]" />
                  <span>Photographier un repas</span>
                </button>
              )}
            </div>

            {foodSummary.totalLast7 === 0 ? (
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 py-2">
                Dès que tu notes ou photographies un repas dans Alimentation → Journal repas, la répartition des familles alimentaires apparaît ici.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {FOOD_FAMILY_META.map((fam) => {
                    const count = foodSummary.countsByFamily[fam.id];
                    const pct = Math.round((count / foodSummary.maxCount) * 100);
                    return (
                      <div key={fam.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs gap-1">
                          <span className="truncate text-[#07452C]/80 dark:text-[#E4F0E4]/85">
                            {fam.shortLabel}
                          </span>
                          <span className="font-semibold tabular-nums">{count}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#E4F0E4]/80 dark:bg-[#061810] overflow-hidden">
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
                  <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-4 py-3 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/82 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-[#E8774E] shrink-0 mt-0.5" />
                    <span>
                      <strong>
                        Dernier repère IA
                        {foodSummary.latestAiTitle ? ` · ${foodSummary.latestAiTitle}` : ''} :
                      </strong>{' '}
                      {foodSummary.latestAiTip}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Past Weekly Reviews */}
          {weeklyReviews.length > 0 && (
            <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold">Tes bilans précédents</h3>
                {!profile.gentleMode && (
                  <button
                    type="button"
                    onClick={() => setShowOptionalMetrics((v) => !v)}
                    className="min-h-[36px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-3 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {showOptionalMetrics ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>
                      {showOptionalMetrics
                        ? 'Masquer les mesures facultatives'
                        : 'Afficher les mesures facultatives'}
                    </span>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {weeklyReviews.map((rev) => (
                  <div
                    key={rev.weekKey}
                    className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 text-xs sm:text-sm space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      <span>{rev.weekKey}</span>
                      <span className="tabular-nums">
                        Énergie {rev.energyScore}/5 · Sommeil {rev.sleepScore}/5
                      </span>
                    </div>
                    <p className="text-xs opacity-75">Mouvement : {rev.movementFeel}</p>
                    {rev.winText && (
                      <p>
                        <strong>Fierté :</strong> {rev.winText}
                      </p>
                    )}
                    {rev.nextIntention && (
                      <p>
                        <strong>Intention :</strong> {rev.nextIntention}
                      </p>
                    )}
                    {!profile.gentleMode &&
                      showOptionalMetrics &&
                      (rev.optionalWeightKg || rev.optionalWaistCm) && (
                        <p className="text-xs opacity-80 tabular-nums pt-1">
                          Repères facultatifs :{' '}
                          {rev.optionalWeightKg ? `${rev.optionalWeightKg} kg` : ''}{' '}
                          {rev.optionalWaistCm ? `· Tour de taille ${rev.optionalWaistCm} cm` : ''}
                        </p>
                      )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === 'journal' && (
        <JournalView
          entries={journalEntries}
          onSaveEntry={onSaveJournalEntry}
          onDeleteEntry={onDeleteJournalEntry}
        />
      )}

      {subTab === 'bonus' && <BonusLibraryView presenceDays={presenceDays} />}

      <WeeklyReviewModal
        open={reviewModalOpen}
        profile={profile}
        existingReview={currentWeekReview}
        onClose={() => setReviewModalOpen(false)}
        onSave={async (rev) => {
          await onSaveWeeklyReview(rev, Boolean(currentWeekReview));
        }}
      />
    </div>
  );
};
