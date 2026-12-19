import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  ArrowRight,
  MessageCircle,
  MoonStar,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from 'lucide-react';
import type {
  FoodLogEntry,
  PersonalizedRecommendations,
  ProgramBundle,
  Recipe,
  TabId,
  UserProfile,
} from '../types/app';
import { WORKOUT_CIRCUITS } from '../data/workoutsData';
import {
  fetchPersonalizedRecommendations,
  formatProfileSummaryCue,
  pickRecommendedWorkoutForProfile,
  pickTopRecipesForProfile,
  readCachedRecommendations,
} from '../lib/recommendations';
import { triggerHaptic } from '../lib/haptics';

interface PersonalizedRecommendationsCardProps {
  user: User;
  profile: UserProfile;
  programBundle: ProgramBundle;
  recipes: Recipe[];
  foodLogs: FoodLogEntry[];
  onNavigate: (tab: TabId) => void;
  onOpenRecipe?: (recipe: Recipe) => void;
  onReplayOnboarding?: () => void;
  onOpenCoach?: () => void;
}

export const PersonalizedRecommendationsCard: React.FC<PersonalizedRecommendationsCardProps> = ({
  user,
  profile,
  programBundle,
  recipes,
  foodLogs,
  onNavigate,
  onOpenRecipe,
  onReplayOnboarding,
  onOpenCoach,
}) => {
  const [recommendations, setRecommendations] = useState<PersonalizedRecommendations | null>(() =>
    readCachedRecommendations(user.uid, profile)
  );
  const [loading, setLoading] = useState<boolean>(() => !readCachedRecommendations(user.uid, profile));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const profileCue = useMemo(() => formatProfileSummaryCue(profile), [profile]);
  const fallbackRecipes = useMemo(() => pickTopRecipesForProfile(recipes, profile, 3), [recipes, profile]);
  const fallbackWorkout = useMemo(
    () => pickRecommendedWorkoutForProfile(WORKOUT_CIRCUITS, profile),
    [profile]
  );

  const loadRecommendations = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = readCachedRecommendations(user.uid, profile);
        if (cached) {
          setRecommendations(cached);
          setLoading(false);
          setErrorMsg(null);
          return;
        }
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const next = await fetchPersonalizedRecommendations({
          user,
          profile,
          programBundle,
          recipes,
          workouts: WORKOUT_CIRCUITS,
          foodLogs,
          forceRefresh,
        });
        setRecommendations(next);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Tes recommandations IA sont momentanément indisponibles.'
        );
      } finally {
        setLoading(false);
      }
    },
    [user, profile, programBundle, recipes, foodLogs]
  );

  useEffect(() => {
    void loadRecommendations(false);
  }, [
    user.uid,
    profile.programId,
    profile.goal,
    profile.mainChallenge,
    profile.pace,
    profile.activityLevel,
    profile.preferredMoment,
    profile.diet,
    profile.cuisineStyle,
    profile.cookingTimeMin,
    profile.equipment,
    profile.sleepQuality,
    profile.gentleMode,
    profile.allergies?.length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ]);

  const resolvedRecipes = useMemo(() => {
    if (!recommendations || recommendations.recommendedRecipes.length === 0) return [];
    const byId = new Map(recipes.map((r) => [r.id, r]));
    return recommendations.recommendedRecipes
      .map((pick) => {
        const recipe = byId.get(pick.id);
        return recipe ? { recipe, reason: pick.reason } : null;
      })
      .filter((item): item is { recipe: Recipe; reason: string } => item !== null);
  }, [recommendations, recipes]);

  const resolvedWorkout = useMemo(() => {
    if (!recommendations?.recommendedWorkoutId) return null;
    return WORKOUT_CIRCUITS.find((w) => w.id === recommendations.recommendedWorkoutId) || null;
  }, [recommendations]);

  const handleRecipeClick = (recipe: Recipe) => {
    triggerHaptic('soft');
    if (onOpenRecipe) {
      onOpenRecipe(recipe);
    } else {
      onNavigate('recettes');
    }
  };

  return (
    <section
      aria-label="Recommandations personnalisées"
      className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6849] dark:text-[#5ECE98]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Recommandations pour toi</span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold leading-snug tracking-tight">
            {recommendations?.focusHeadline || 'Tes repères personnalisés du jour'}
          </h2>
          {profileCue && (
            <p className="text-xs text-[#07452C]/65 dark:text-[#D6E8DE]/75 leading-relaxed">
              Basé sur ton profil : {profileCue}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onReplayOnboarding && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('soft');
                onReplayOnboarding();
              }}
              className="min-h-[38px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/18 px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/45 dark:hover:bg-[#061810] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Ajuster mon profil</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              triggerHaptic('soft');
              void loadRecommendations(true);
            }}
            className="min-h-[38px] rounded-xl bg-[#E4F0E4]/80 dark:bg-[#1B6849]/40 px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4] dark:hover:bg-[#1B6849]/60 transition-colors disabled:opacity-55"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && !recommendations && (
        <div className="space-y-4 pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 animate-pulse">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-24 rounded bg-[#07452C]/10 dark:bg-[#E4F0E4]/15" />
                <div className="h-3 w-full rounded bg-[#07452C]/10 dark:bg-[#E4F0E4]/10" />
                <div className="h-3 w-4/5 rounded bg-[#07452C]/10 dark:bg-[#E4F0E4]/10" />
              </div>
            ))}
          </div>
          <p className="text-xs text-[#07452C]/60 dark:text-[#D6E8DE]/65">
            Préparation de tes conseils personnalisés…
          </p>
        </div>
      )}

      {/* Honest Error Notice */}
      {errorMsg && (
        <div className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/30 px-4 py-3 text-xs text-[#8C3618] dark:text-[#FFC0AA] flex flex-wrap items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadRecommendations(true)}
            className="font-semibold underline shrink-0"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* AI Advice Columns (Hairline-divided, zero nested card soup) */}
      {recommendations && (
        <div className="space-y-5 pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
          {recommendations.greeting && (
            <p className="text-sm text-[#07452C]/85 dark:text-[#F4F7F2]/90">
              {recommendations.greeting}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-0 md:divide-x md:divide-[#07452C]/10 dark:md:divide-[#E4F0E4]/12">
            <div className="md:pr-5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07452C] dark:text-[#5ECE98]">
                <Utensils className="w-3.5 h-3.5" />
                <span>Alimentation</span>
              </div>
              <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#D6E8DE] leading-relaxed">
                {recommendations.nutritionTip}
              </p>
            </div>

            <div className="md:px-5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07452C] dark:text-[#5ECE98]">
                <Activity className="w-3.5 h-3.5" />
                <span>Mouvement</span>
              </div>
              <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#D6E8DE] leading-relaxed">
                {recommendations.movementTip}
              </p>
              {resolvedWorkout && (
                <button
                  type="button"
                  onClick={() => onNavigate('aujourdhui')}
                  className="pt-1 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E] hover:underline inline-flex items-center gap-1 text-left"
                >
                  <span>
                    Séance suggérée : {resolvedWorkout.title} ({resolvedWorkout.durationMin} min)
                  </span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              )}
            </div>

            <div className="md:pl-5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07452C] dark:text-[#5ECE98]">
                <MoonStar className="w-3.5 h-3.5" />
                <span>Routine & repos</span>
              </div>
              <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#D6E8DE] leading-relaxed">
                {recommendations.habitTip}
              </p>
            </div>
          </div>

          {/* Recommended Recipes */}
          {resolvedRecipes.length > 0 && (
            <div className="pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#07452C]/70 dark:text-[#D6E8DE]/80">
                  Recettes choisies pour toi
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('recettes')}
                  className="text-xs font-medium text-[#1B6849] dark:text-[#5ECE98] hover:underline"
                >
                  Toutes les recettes
                </button>
              </div>

              <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10">
                {resolvedRecipes.map(({ recipe, reason }) => (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => handleRecipeClick(recipe)}
                    className="w-full py-2.5 flex items-center gap-3 text-left hover:opacity-85 transition-opacity"
                  >
                    {recipe.image ? (
                      <img
                        src={recipe.image}
                        alt={recipe.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[#07452C]"
                        style={{ backgroundColor: `${recipe.accentColor}30` }}
                      >
                        <Utensils className="w-4 h-4" />
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{recipe.title}</div>
                      <div className="text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80 line-clamp-1">
                        {reason}
                      </div>
                      <div className="text-[11px] text-[#07452C]/55 dark:text-[#D6E8DE]/65 mt-0.5 tabular-nums">
                        {recipe.durationMin} min · {recipe.category}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Deterministic catalog-only suggestions when AI is unavailable (clearly labeled, never pretending to be AI) */}
      {!loading && !recommendations && fallbackRecipes.length > 0 && (
        <div className="pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#07452C]/70 dark:text-[#D6E8DE]/80">
              Sélection du catalogue selon ton profil
            </h3>
            {fallbackWorkout && (
              <button
                type="button"
                onClick={() => onNavigate('aujourdhui')}
                className="text-xs font-medium text-[#1B6849] dark:text-[#5ECE98] hover:underline"
              >
                Séance : {fallbackWorkout.durationMin} min
              </button>
            )}
          </div>
          <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10">
            {fallbackRecipes.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                onClick={() => handleRecipeClick(recipe)}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{recipe.title}</div>
                  <div className="text-xs text-[#07452C]/65 dark:text-[#D6E8DE]/75 tabular-nums">
                    {recipe.durationMin} min · {recipe.category}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer shortcut to Coach IA */}
      {onOpenCoach && (
        <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex items-center justify-between gap-3">
          <p className="text-xs text-[#07452C]/65 dark:text-[#D6E8DE]/75">
            Envie d’adapter un repas ou une séance aujourd’hui ?
          </p>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('soft');
              onOpenCoach();
            }}
            className="text-xs font-semibold text-[#07452C] dark:text-[#5ECE98] hover:underline inline-flex items-center gap-1.5 shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Parler au Coach IA</span>
          </button>
        </div>
      )}
    </section>
  );
};
