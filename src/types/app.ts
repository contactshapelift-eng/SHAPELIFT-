export type ProgramId = 'objectif-forme-30' | 'minceur-maison-90';
export type PlanTier = 'essentiel' | 'transformation' | 'premium' | 'club';
export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'content_manager'
  | 'dietitian'
  | 'coach'
  | 'moderator'
  | 'support'
  | 'client';
export type CurrencyCode = 'EUR' | 'XOF';
export type PublicPageId = 'accueil' | 'ebook' | 'methode' | 'programmes' | 'application' | 'blog' | 'communaute';
export type LegalDocId =
  | 'mentions'
  | 'cgv'
  | 'cgu'
  | 'confidentialite'
  | 'cookies'
  | 'remboursement'
  | 'abonnements'
  | 'sante';

export type GoalOption = 'energy' | 'habits' | 'gentle_balance' | 'joy_of_movement' | 'organize';
export type PreferredMoment = 'matin' | 'midi' | 'soir';
export type PaceOption = 'doux' | 'regulier' | 'dynamique';
export type ActivityLevel = 'debutante' | 'moderee' | 'active';
export type DietOption = 'tout' | 'vegetarien';
export type AgeRangeOption = '18-24' | '25-34' | '35-44' | '45-54' | '55+';
export type EquipmentOption = 'aucun' | 'tapis' | 'elastiques' | 'halteres';
export type MainChallengeOption =
  | 'temps'
  | 'grignotage'
  | 'motivation'
  | 'organisation'
  | 'energie'
  | 'reprise';
export type CuisineStyleOption = 'mixte' | 'africaine' | 'europeenne' | 'economique';
export type SleepQualityOption = 'court' | 'variable' | 'bon';
export type GentleModeReason = 'none' | 'postpartum' | 'eating_disorder_history' | 'preference';
export type ThemePreference = 'light' | 'dark' | 'auto';
export type AmbientSoundType = 'rain' | 'wind' | 'birds';
export type ReminderTone = 'doux' | 'motivant' | 'equilibre';
export type TabId =
  | 'jardin'
  | 'aujourdhui'
  | 'recettes'
  | 'suivi'
  | 'communaute'
  | 'bibliotheque'
  | 'premium'
  | 'moi';

export interface RecommendedRecipePick {
  id: string;
  reason: string;
}

export interface PersonalizedRecommendations {
  greeting: string;
  focusHeadline: string;
  nutritionTip: string;
  movementTip: string;
  habitTip: string;
  recommendedRecipes: RecommendedRecipePick[];
  recommendedWorkoutId: string | null;
  generatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  adultConfirmed: boolean;
  healthNoticeAccepted: boolean;
  onboardingCompleted: boolean;
  country?: string;
  timezone?: string;
  marketingConsent?: boolean;
  termsAccepted?: boolean;
  ageRange?: AgeRangeOption;
  cookingTimeMin?: number;
  equipment?: EquipmentOption;
  mainChallenge?: MainChallengeOption;
  cuisineStyle?: CuisineStyleOption;
  sleepQuality?: SleepQualityOption;
  role?: UserRole;
  planTier?: PlanTier;
  programId?: ProgramId;
  goal?: GoalOption;
  preferredMoment?: PreferredMoment;
  pace?: PaceOption;
  activityLevel?: ActivityLevel;
  diet?: DietOption;
  allergies?: string[];
  reminderTime?: string;
  reminderChannel?: 'device' | 'email' | 'none';
  reminderTone?: ReminderTone;
  dataConsentAccepted?: boolean;
  remindersConsentAccepted?: boolean;
  gentleMode: boolean;
  gentleModeReason?: GentleModeReason;
  theme?: ThemePreference;
  soundAmbientEnabled?: boolean;
  soundAmbientType?: AmbientSoundType;
  restDaysUsedWeeks?: string[];
  weeklyHabitsDone?: string[];
  completedWeeks?: number[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Entitlement {
  id: string;
  uid: string;
  program: ProgramId;
  planTier?: PlanTier;
  active: boolean;
  source: 'access_code' | 'admin_grant' | 'email_grant' | 'payment_webhook';
  code?: string;
  expiresAt?: unknown;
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
  planTier?: PlanTier;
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
  planTier?: PlanTier;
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
  origin?: 'africaine' | 'europeenne' | 'internationale';
  budgetFriendly?: boolean;
  prepTimeMin?: number;
  cookTimeMin?: number;
  allergens?: string[];
  storageTip?: string;
  substitutions?: string;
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

// --- SaaS Ecosystem Types (Offers, Food Journal, Library, Community, Premium, Blog) ---

export interface OfferPlan {
  id: PlanTier;
  tier: PlanTier;
  name: string;
  tagline: string;
  priceEur: number;
  priceXof: number;
  durationLabel: string;
  durationDays: number;
  billingType: 'one_time' | 'monthly';
  linkedProgram: ProgramId;
  active: boolean;
  highlighted?: boolean;
  accessConditions: string;
  features: string[];
  whopPlanId?: string;
  whopCheckoutUrl?: string;
  saspayPaymentUrl?: string;
  updatedAt?: unknown;
}

export interface MarketingPixelConfig {
  metaPixelId?: string;
  tiktokPixelId?: string;
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  snapchatPixelId?: string;
  pinterestTagId?: string;
  ebookCheckoutUrl?: string;
  ebookPriceEur?: number;
  ebookPriceXof?: number;
  enabled: boolean;
  respectCookieConsent: boolean;
  updatedAt?: unknown;
}

export interface CouponRecord {
  code: string;
  discountType: 'percent' | 'fixed_eur';
  discountValue: number;
  active: boolean;
  note?: string;
  createdAt?: unknown;
}

export type FoodMealType = 'petit-dejeuner' | 'dejeuner' | 'diner' | 'collation' | 'boisson';
export type FoodFamilyTag = 'legumes' | 'proteines' | 'feculents' | 'bonnes-graisses' | 'hydratation';

export interface FoodLogEntry {
  id: string;
  uid: string;
  dateKey: string;
  timeLabel: string;
  mealType: FoodMealType;
  title: string;
  foods: string;
  quantityNote?: string;
  comment?: string;
  families: FoodFamilyTag[];
  analyzedByAi?: boolean;
  aiSummary?: string;
  aiTip?: string;
  photoThumb?: string;
  createdAt?: unknown;
}

export interface MealPhotoAnalysis {
  title: string;
  mealType: FoodMealType;
  foods: string;
  quantityNote: string;
  families: FoodFamilyTag[];
  aiSummary: string;
  aiTip: string;
}

export type LibraryCategory = 'Ebooks' | 'Guides PDF' | 'Templates' | 'Audios' | 'Fiches pratiques';

export interface LibraryResource {
  id: string;
  title: string;
  category: LibraryCategory;
  requiredTier: PlanTier | 'free';
  durationLabel: string;
  summary: string;
  sections: { heading: string; body: string }[];
  printableChecklist?: string[];
  audioScript?: string[];
}

export type CommunityGroupId =
  | 'generale'
  | 'debutantes'
  | 'alimentation'
  | 'activite'
  | 'organisation'
  | 'defis'
  | 'premium';

export type CommunityReactionType = 'soutien' | 'bravo' | 'inspiration';

export interface CommunityPost {
  id: string;
  groupId: CommunityGroupId;
  authorUid: string;
  authorName: string;
  content: string;
  hidden?: boolean;
  createdAt?: unknown;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  content: string;
  createdAt?: unknown;
}

export interface CommunityReport {
  id: string;
  postId: string;
  postExcerpt: string;
  reporterUid: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: unknown;
}

export type AppointmentSpecialty =
  | 'Bilan initial'
  | 'Nutrition & habitudes'
  | 'Activité physique'
  | 'Bilan final & continuité';

export type AppointmentStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled';

export interface AppointmentRecord {
  id: string;
  clientUid: string;
  clientName: string;
  clientEmail: string;
  professionalUid?: string | null;
  professionalName?: string;
  specialty: AppointmentSpecialty;
  preferredDate: string;
  preferredSlot: string;
  clientNote?: string;
  specialistNote?: string;
  status: AppointmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlogArticle {
  id: string;
  title: string;
  category: string;
  dateLabel: string;
  readTime: string;
  author: string;
  image: string;
  excerpt: string;
  paragraphs: string[];
}
