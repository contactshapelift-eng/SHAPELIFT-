import type { User } from 'firebase/auth';
import type {
  ActivityLevel,
  AgeRangeOption,
  CuisineStyleOption,
  DietOption,
  EquipmentOption,
  FoodLogEntry,
  GoalOption,
  MainChallengeOption,
  PaceOption,
  PersonalizedRecommendations,
  PreferredMoment,
  ProgramBundle,
  Recipe,
  SleepQualityOption,
  UserProfile,
  WorkoutCircuit,
} from '../types/app';
import { summarizeRecentMealsForCoach } from './mealAnalysis';

export const GOAL_LABELS: Record<GoalOption, string> = {
  energy: 'Retrouver plus d’énergie',
  habits: 'Installer de meilleures habitudes',
  gentle_balance: 'Stabiliser mon équilibre en douceur',
  joy_of_movement: 'Retrouver le plaisir de bouger',
  organize: 'Mieux m’organiser au quotidien',
};

export const CHALLENGE_LABELS: Record<MainChallengeOption, string> = {
  temps: 'Manque de temps',
  grignotage: 'Envies de grignoter',
  motivation: 'Garder la régularité',
  organisation: 'Organiser les repas',
  energie: 'Fatigue / baisse d’énergie',
  reprise: 'Reprendre en douceur',
};

export const MOMENT_LABELS: Record<PreferredMoment, string> = {
  matin: 'Le matin',
  midi: 'Le midi',
  soir: 'Le soir',
};

export const PACE_LABELS: Record<PaceOption, string> = {
  doux: 'Rythme doux',
  regulier: 'Rythme régulier',
  dynamique: 'Rythme dynamique',
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  debutante: 'Je démarre / reprends doucement',
  moderee: 'Je bouge déjà un peu',
  active: 'Je m’entraîne régulièrement',
};

export const DIET_LABELS: Record<DietOption, string> = {
  tout: 'Alimentation variée',
  vegetarien: 'Végétarienne',
};

export const CUISINE_STYLE_LABELS: Record<CuisineStyleOption, string> = {
  mixte: 'Cuisine variée (mixte)',
  africaine: 'Inspirations africaines',
  europeenne: 'Inspirations européennes',
  economique: 'Simple & économique',
};

export const EQUIPMENT_LABELS: Record<EquipmentOption, string> = {
  aucun: 'Aucun matériel',
  tapis: 'Un tapis de sol',
  elastiques: 'Élastiques / bandes',
  halteres: 'Petits haltères',
};

export const SLEEP_LABELS: Record<SleepQualityOption, string> = {
  court: 'Nuits courtes (< 6 h)',
  variable: 'Sommeil variable',
  bon: 'Sommeil plutôt reposant',
};

export const AGE_RANGE_LABELS: Record<AgeRangeOption, string> = {
  '18-24': '18–24 ans',
  '25-34': '25–34 ans',
  '35-44': '35–44 ans',
  '45-54': '45–54 ans',
  '55+': '55 ans et +',
};

export interface CoachProfilePayload {
  displayName: string;
  programTitle: string;
  ageRange?: string;
  goal?: string;
  mainChallenge?: string;
  pace?: string;
  activityLevel?: string;
  preferredMoment?: string;
  diet: 'tout' | 'vegetarien';
  cuisineStyle?: string;
  cookingTimeMin?: number;
  allergies: string[];
  equipment?: string;
  sleepQuality?: string;
  gentleMode: boolean;
}

export function buildCoachProfilePayload(
  profile: UserProfile,
  programTitle: string
): CoachProfilePayload {
  return {
    displayName: (profile.displayName || '').trim().slice(0, 60),
    programTitle: programTitle.slice(0, 80),
    ageRange: profile.ageRange,
    goal: profile.goal,
    mainChallenge: profile.mainChallenge,
    pace: profile.pace,
    activityLevel: profile.activityLevel,
    preferredMoment: profile.preferredMoment,
    diet: profile.diet === 'vegetarien' ? 'vegetarien' : 'tout',
    cuisineStyle: profile.cuisineStyle,
    cookingTimeMin:
      typeof profile.cookingTimeMin === 'number' && Number.isFinite(profile.cookingTimeMin)
        ? Math.min(120, Math.max(5, Math.round(profile.cookingTimeMin)))
        : undefined,
    allergies: (profile.allergies || []).slice(0, 10),
    equipment: profile.equipment,
    sleepQuality: profile.sleepQuality,
    gentleMode: Boolean(profile.gentleMode),
  };
}

export function formatProfileSummaryCue(profile: UserProfile): string {
  const parts: string[] = [];
  if (profile.goal && GOAL_LABELS[profile.goal]) parts.push(GOAL_LABELS[profile.goal]);
  if (profile.mainChallenge && CHALLENGE_LABELS[profile.mainChallenge]) {
    parts.push(`défi : ${CHALLENGE_LABELS[profile.mainChallenge].toLowerCase()}`);
  }
  if (profile.cuisineStyle && CUISINE_STYLE_LABELS[profile.cuisineStyle]) {
    parts.push(CUISINE_STYLE_LABELS[profile.cuisineStyle].toLowerCase());
  }
  if (typeof profile.cookingTimeMin === 'number') {
    parts.push(`cuisine ~${profile.cookingTimeMin} min`);
  }
  if (profile.equipment && EQUIPMENT_LABELS[profile.equipment]) {
    parts.push(EQUIPMENT_LABELS[profile.equipment].toLowerCase());
  }
  return parts.join(' · ');
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const ALLERGY_KEYWORDS: Record<string, string[]> = {
  gluten: ['gluten', 'ble', 'farine', 'pain', 'pates', 'semoule', 'boulgour', 'couscous', 'orge'],
  lactose: ['lactose', 'lait', 'yaourt', 'fromage', 'beurre', 'creme'],
  'fruits a coque': ['amande', 'noix', 'noisette', 'cajou', 'pistache', 'pecan', 'fruits a coque'],
  oeufs: ['oeuf', 'oeufs'],
  soja: ['soja', 'tofu', 'edamame', 'miso'],
  arachides: ['arachide', 'cacahuete', 'mafe'],
};

export function recipeHasAllergyConflict(recipe: Recipe, allergies?: string[]): boolean {
  if (!allergies || allergies.length === 0) return false;
  const haystack = normalizeText(
    [
      recipe.title,
      recipe.description,
      ...(recipe.allergens || []),
      ...recipe.ingredients.map((i) => i.name),
    ].join(' ')
  );

  for (const raw of allergies) {
    const key = normalizeText(raw);
    if (!key) continue;
    const terms = ALLERGY_KEYWORDS[key] || [key];
    if (terms.some((term) => term.length >= 2 && haystack.includes(term))) {
      return true;
    }
  }
  return false;
}

export function scoreRecipeForProfile(recipe: Recipe, profile: UserProfile): number {
  let score = 0;

  if (recipeHasAllergyConflict(recipe, profile.allergies)) {
    return -1000;
  }

  if (profile.diet === 'vegetarien') {
    if (recipe.vegetarian) score += 30;
    else score -= 50;
  }

  if (profile.cuisineStyle === 'africaine' && recipe.origin === 'africaine') score += 24;
  if (profile.cuisineStyle === 'europeenne' && recipe.origin === 'europeenne') score += 20;
  if (profile.cuisineStyle === 'economique' && recipe.budgetFriendly) score += 24;

  const maxCook = profile.cookingTimeMin;
  if (typeof maxCook === 'number') {
    if (recipe.durationMin <= maxCook) score += 18;
    else if (recipe.durationMin <= maxCook + 10) score += 4;
    else score -= 12;
  }

  if (profile.mainChallenge === 'temps' || profile.mainChallenge === 'organisation') {
    if (recipe.express) score += 14;
    if (recipe.noCook) score += 10;
  }
  if (profile.mainChallenge === 'grignotage' && (recipe.category === 'Collations' || recipe.category === 'Tisanes')) {
    score += 10;
  }
  if (profile.mainChallenge === 'energie' || profile.goal === 'energy') {
    if (recipe.category === 'Petits-déjeuners' || recipe.category === 'Déjeuners' || recipe.category === 'Smoothies') {
      score += 8;
    }
  }
  if (profile.preferredMoment === 'matin' && recipe.category === 'Petits-déjeuners') score += 5;
  if (profile.preferredMoment === 'soir' && (recipe.category === 'Dîners' || recipe.category === 'Soupes' || recipe.category === 'Tisanes')) {
    score += 5;
  }

  if (recipe.image) score += 3;
  return score;
}

export function pickTopRecipesForProfile(
  recipes: Recipe[],
  profile: UserProfile,
  count = 3
): Recipe[] {
  return [...recipes]
    .filter((r) => !recipeHasAllergyConflict(r, profile.allergies))
    .sort((a, b) => scoreRecipeForProfile(b, profile) - scoreRecipeForProfile(a, profile))
    .slice(0, count);
}

export function pickRecommendedWorkoutForProfile(
  workouts: WorkoutCircuit[],
  profile: UserProfile
): WorkoutCircuit | null {
  if (workouts.length === 0) return null;
  const scored = [...workouts].sort((a, b) => {
    const score = (w: WorkoutCircuit) => {
      let s = 0;
      if (profile.gentleMode && w.gentleFriendly) s += 30;
      if (profile.gentleMode && w.intensity === 'douce') s += 15;
      if (profile.activityLevel === 'debutante' || profile.mainChallenge === 'reprise') {
        if (w.intensity === 'douce' || w.category === 'marche') s += 18;
      } else if (profile.activityLevel === 'active' && !profile.gentleMode) {
        if (w.category === 'circuit' || w.intensity === 'moderee') s += 15;
      }
      if (profile.mainChallenge === 'temps' && w.durationMin <= 15) s += 12;
      if (profile.pace === 'doux' && w.gentleFriendly) s += 10;
      return s;
    };
    return score(b) - score(a);
  });
  return scored[0] || null;
}

export function computeProfileHash(profile: UserProfile): string {
  const key = [
    profile.programId || '',
    profile.goal || '',
    profile.mainChallenge || '',
    profile.pace || '',
    profile.activityLevel || '',
    profile.preferredMoment || '',
    profile.diet || '',
    profile.cuisineStyle || '',
    profile.cookingTimeMin ?? '',
    profile.equipment || '',
    profile.sleepQuality || '',
    profile.ageRange || '',
    profile.gentleMode ? '1' : '0',
    (profile.allergies || []).slice().sort().join(','),
  ].join('|');
  let hash = 5381;
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

const CACHE_PREFIX = 'shapelift_reco_v1_';

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function readCachedRecommendations(
  uid: string,
  profile: UserProfile
): PersonalizedRecommendations | null {
  try {
    const cacheKey = `${CACHE_PREFIX}${uid}_${getTodayKey()}_${computeProfileHash(profile)}`;
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersonalizedRecommendations;
    if (!parsed || typeof parsed.focusHeadline !== 'string' || !parsed.focusHeadline) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearCachedRecommendations(uid: string): void {
  try {
    const prefix = `${CACHE_PREFIX}${uid}_`;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export async function fetchPersonalizedRecommendations(params: {
  user: User;
  profile: UserProfile;
  programBundle: ProgramBundle;
  recipes: Recipe[];
  workouts: WorkoutCircuit[];
  foodLogs: FoodLogEntry[];
  forceRefresh?: boolean;
}): Promise<PersonalizedRecommendations> {
  const { user, profile, programBundle, recipes, workouts, foodLogs, forceRefresh = false } = params;

  if (!forceRefresh) {
    const cached = readCachedRecommendations(user.uid, profile);
    if (cached) return cached;
  }

  const candidateRecipes = [...recipes]
    .filter((r) => !recipeHasAllergyConflict(r, profile.allergies))
    .sort((a, b) => scoreRecipeForProfile(b, profile) - scoreRecipeForProfile(a, profile))
    .slice(0, 28)
    .map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      durationMin: r.durationMin,
      origin: r.origin || 'internationale',
      vegetarian: Boolean(r.vegetarian),
      budgetFriendly: Boolean(r.budgetFriendly),
      noCook: Boolean(r.noCook),
    }));

  const candidateWorkouts = workouts.slice(0, 12).map((w) => ({
    id: w.id,
    title: w.title,
    durationMin: w.durationMin,
    intensity: w.intensity,
    gentleFriendly: Boolean(w.gentleFriendly),
  }));

  const idToken = await user.getIdToken();
  const res = await fetch('/api/recommendations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      profile: buildCoachProfilePayload(profile, programBundle.title),
      recentMealsSummary: summarizeRecentMealsForCoach(foodLogs) || undefined,
      recipes: candidateRecipes,
      workouts: candidateWorkouts,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    recommendations?: PersonalizedRecommendations;
    error?: string;
  };

  if (!res.ok || !data.recommendations) {
    throw new Error(
      data.error || 'Tes recommandations personnalisées sont momentanément indisponibles.'
    );
  }

  try {
    clearCachedRecommendations(user.uid);
    const cacheKey = `${CACHE_PREFIX}${user.uid}_${getTodayKey()}_${computeProfileHash(profile)}`;
    localStorage.setItem(cacheKey, JSON.stringify(data.recommendations));
  } catch {
    // Ignore storage quota errors
  }

  return data.recommendations;
}
