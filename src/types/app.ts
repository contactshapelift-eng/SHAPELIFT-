export type ProgramId = 'objectif-forme-30' | 'minceur-maison-90';

export type GoalOption = 'energy' | 'habits' | 'gentle_balance' | 'joy_of_movement' | 'organize';
export type PreferredMoment = 'matin' | 'midi' | 'soir';
export type PaceOption = 'doux' | 'regulier' | 'dynamique';
export type ActivityLevel = 'debutante' | 'moderee' | 'active';
export type DietOption = 'tout' | 'vegetarien';
export type GentleModeReason = 'none' | 'postpartum' | 'eating_disorder_history' | 'preference';
export type ThemePreference = 'light' | 'dark' | 'auto';
export type AmbientSoundType = 'rain' | 'wind' | 'birds';
export type TabId = 'jardin' | 'aujourdhui' | 'recettes' | 'suivi' | 'moi';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  adultConfirmed: boolean;
  healthNoticeAccepted: boolean;
  onboardingCompleted: boolean;
  programId?: ProgramId;
  goal?: GoalOption;
  preferredMoment?: PreferredMoment;
  pace?: PaceOption;
  activityLevel?: ActivityLevel;
  diet?: DietOption;
  allergies?: string[];
  reminderTime?: string;
  reminderChannel?: 'device' | 'email' | 'none';
  dataConsentAccepted?: boolean;
  remindersConsentAccepted?: boolean;
  gentleMode: boolean;
  gentleModeReason?: GentleModeReason;
  theme?: ThemePreference;
  soundAmbientEnabled?: boolean;
  soundAmbientType?: AmbientSoundType;
  restDaysUsedWeeks?: string[];
  weeklyHabitsDone?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Entitlement {
  id: string;
  uid: string;
  program: ProgramId;
  active: boolean;
  source: 'access_code' | 'admin_grant' | 'email_grant';
  code?: string;
  grantedAt?: unknown;
}

export interface DailyCheckin {
  uid: string;
  dateKey: string;
  mealsDone: boolean;
  movementDone: boolean;
  waterDone: boolean;
  sleepDone: boolean;
  energyLevel: number; // 1..5
  mood: string;
  restingDay: boolean;
  dayStarted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProgramDayMission {
  day: number;
  title: string;
  sessionTitle: string;
  durationMin: number;
  intensity: 'douce' | 'moderee';
  gentleAlternativeTitle?: string;
  gentleDurationMin?: number;
  nutritionFocus: string;
  hydrationTip: string;
  mindfulnessTip: string;
}

export interface ProgramWeekGoal {
  week: number;
  title: string;
  intention: string;
  focusPillars: string[];
}

export interface ProgramBundle {
  programId: ProgramId;
  title: string;
  subtitle: string;
  version: number;
  days: ProgramDayMission[];
  weeks?: ProgramWeekGoal[];
  dailyMessages: string[];
  updatedAt?: unknown;
}

export interface AccessCodeRecord {
  code: string;
  program: ProgramId;
  used: boolean;
  usedBy?: string | null;
  usedAt?: unknown;
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface EmailGrantRecord {
  id: string;
  email: string;
  program: ProgramId;
  active: boolean;
  claimed: boolean;
  claimedBy?: string | null;
  createdAt?: unknown;
}

// --- Turn 3 Action Modules Types ---

export type WorkoutCategory = 'circuit' | 'base' | 'marche';

export interface WorkoutExercise {
  id: string;
  name: string;
  durationSec: number;
  restSec: number;
  instructions: string;
  easyVariant: string;
  hardVariant: string;
  intense?: boolean;
}

export interface WorkoutCircuit {
  id: string;
  title: string;
  subtitle: string;
  category: WorkoutCategory;
  durationMin: number;
  intensity: 'douce' | 'moderee';
  gentleFriendly: boolean;
  exercises: WorkoutExercise[];
}

export interface WorkoutLog {
  id: string;
  uid: string;
  dateKey: string;
  circuitId: string;
  circuitTitle: string;
  durationMin: number;
  effortRating: number; // 1..10
  gentleVariant: boolean;
  createdAt?: unknown;
}

export type RecipeCategory =
  | 'Jus'
  | 'Smoothies'
  | 'Tisanes'
  | 'Petits-déjeuners'
  | 'Déjeuners'
  | 'Dîners'
  | 'Soupes'
  | 'Collations'
  | 'Desserts';

export type ShoppingAisle =
  | 'Fruits & Légumes'
  | 'Épicerie & Céréales'
  | 'Frais & Protéines'
  | 'Herbes, Épices & Boissons';

export interface RecipeIngredient {
  name: string;
  qty: number;
  unit: string;
  aisle: ShoppingAisle;
}

export interface RecipeStep {
  instruction: string;
  timerSec?: number;
}

export interface Recipe {
  id: string;
  title: string;
  category: RecipeCategory;
  durationMin: number;
  servings: number;
  vegetarian: boolean;
  express: boolean;
  noCook: boolean;
  image?: string;
  accentColor: string;
  description: string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  kcalEstimate?: number; // Strictly hidden when gentleMode === true
}

export type WeekDayKey =
  | 'lundi'
  | 'mardi'
  | 'mercredi'
  | 'jeudi'
  | 'vendredi'
  | 'samedi'
  | 'dimanche';

export type MealSlotKey = `${WeekDayKey}_${'matin' | 'midi' | 'soir'}`;

export interface MealPlanWeek {
  uid: string;
  weekKey: string;
  slots: Record<string, string>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShoppingListWeek {
  uid: string;
  weekKey: string;
  checkedKeys: string[];
  customItems: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeeklyReview {
  uid: string;
  weekKey: string;
  energyScore: number;
  sleepScore: number;
  movementFeel: string;
  winText: string;
  nextIntention: string;
  optionalWeightKg?: number | null;
  optionalWaistCm?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  uid: string;
  dateKey: string;
  mood: string;
  gratitude: string;
  thoughtOfDay: string;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BonusChapter {
  title: string;
  durationLabel: string;
  summary: string;
  audioScript: string[];
}

export interface BonusItem {
  id: string;
  unlockDay: number;
  category: 'serie-laure' | 'atelier-cuisine' | 'respiration' | 'mouvement';
  title: string;
  subtitle: string;
  durationLabel: string;
  isFictionalSeries?: boolean;
  aiNotice?: string;
  chapters: BonusChapter[];
}

// --- Turn 4 Advanced Features: Coach Shapelift & Admin Workspace ---

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  guarded?: boolean;
}

export interface CoachUsageRecord {
  uid: string;
  dateKey: string;
  count: number;
  updatedAt?: unknown;
}

export type AnalyticsMetricKind =
  | 'habit_completed'
  | 'workout_completed'
  | 'recipe_view'
  | 'week_active';

export interface AnalyticsMetricRecord {
  id: string;
  kind: AnalyticsMetricKind;
  programId: ProgramId;
  recipeId?: string;
  weekNumber?: number;
  dateKey: string;
  cohortKey?: string;
  createdAt?: unknown;
}

export interface AdminMemberView {
  uid: string;
  displayName: string;
  email: string;
  programId?: ProgramId;
  onboardingCompleted: boolean;
  activeEntitlements: Entitlement[];
  createdAtLabel: string;
}

export interface AdminAggregatedStats {
  activeMembersCount: number;
  membersByProgram: Record<ProgramId, number>;
  habitCompletionsCount: number;
  habitCompletionRatePct: number;
  completedWorkoutsCount: number;
  topRecipes: { recipeId: string; title: string; views: number }[];
  weeklyDropOff: { weekLabel: string; reachedCount: number; retentionPct: number }[];
}
