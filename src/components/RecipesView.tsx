import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChefHat,
  Clock,
  Heart,
  Search,
  ShoppingBasket,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { RECIPES_CATALOG } from '../data/recipesData';
import {
  FoodLogEntry,
  MealPlanWeek,
  Recipe,
  RecipeCategory,
  ShoppingListWeek,
  UserProfile,
} from '../types/app';
import { triggerHaptic } from '../lib/haptics';
import { recipeHasAllergyConflict, scoreRecipeForProfile } from '../lib/recommendations';
import { CookingModeModal } from './CookingModeModal';
import { FoodJournalView } from './FoodJournalView';
import { MealPlannerView } from './MealPlannerView';

interface RecipesViewProps {
  profile: UserProfile;
  recipes?: Recipe[];
  favoriteIds: string[];
  mealPlan: MealPlanWeek | null;
  shoppingList: ShoppingListWeek | null;
  onToggleFavorite: (recipeId: string) => Promise<void>;
  onSaveMealPlan: (slots: Record<string, string>) => Promise<void>;
  onSaveShoppingList: (checkedKeys: string[], customItems: string[]) => Promise<void>;
  onRecipeViewed?: (recipe: Recipe) => void;
  foodLogs?: FoodLogEntry[];
  onAddFoodLog?: (entry: Omit<FoodLogEntry, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  onDeleteFoodLog?: (id: string) => Promise<void>;
  user?: User;
  initialSectionTab?: 'library' | 'planner' | 'journal';
  initialRecipeId?: string | null;
  onInitialRecipeConsumed?: () => void;
}

const CATEGORIES: ('Toutes' | RecipeCategory)[] = [
  'Toutes',
  'Petits-déjeuners',
  'Déjeuners',
  'Dîners',
  'Soupes',
  'Smoothies',
  'Jus',
  'Tisanes',
  'Collations',
  'Desserts',
];

const BotanicalRecipeArt: React.FC<{ recipe: Recipe }> = ({ recipe }) => {
  if (recipe.image) {
    return (
      <img
        src={recipe.image}
        alt={recipe.title}
        className="w-full h-36 object-cover"
        loading="lazy"
      />
    );
  }
  return (
    <div
      className="w-full h-36 flex items-center justify-center relative overflow-hidden"
      style={{
        background: `linear-gradient(135deg, ${recipe.accentColor}22 0%, ${recipe.accentColor}44 100%)`,
      }}
    >
      <svg viewBox="0 0 120 80" className="w-24 h-16 opacity-80" aria-hidden="true">
        <circle cx="60" cy="40" r="26" fill={recipe.accentColor} opacity="0.18" />
        <path
          d="M60 62 Q60 36 60 18"
          stroke={recipe.accentColor}
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M60 44 C44 42 40 28 48 22 C56 26 60 35 60 44 Z"
          fill={recipe.accentColor}
          opacity="0.85"
        />
        <path
          d="M60 34 C76 32 80 18 72 12 C64 16 60 25 60 34 Z"
          fill="#E8774E"
          opacity="0.85"
        />
      </svg>
    </div>
  );
};

export const RecipesView: React.FC<RecipesViewProps> = ({
  profile,
  recipes = RECIPES_CATALOG,
  favoriteIds,
  mealPlan,
  shoppingList,
  onToggleFavorite,
  onSaveMealPlan,
  onSaveShoppingList,
  onRecipeViewed,
  foodLogs = [],
  onAddFoodLog,
  onDeleteFoodLog,
  user,
  initialSectionTab,
  initialRecipeId,
  onInitialRecipeConsumed,
}) => {
  const [sectionTab, setSectionTab] = useState<'library' | 'planner' | 'journal'>(
    initialSectionTab || 'library'
  );

  useEffect(() => {
    if (initialSectionTab) {
      setSectionTab(initialSectionTab);
    }
  }, [initialSectionTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Toutes' | RecipeCategory>('Toutes');
  const [sortForMe, setSortForMe] = useState(true);
  const [hideAllergies, setHideAllergies] = useState(Boolean(profile.allergies && profile.allergies.length > 0));
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [filterVeg, setFilterVeg] = useState(profile.diet === 'vegetarien');
  const [filterExpress, setFilterExpress] = useState(false);
  const [filterNoCook, setFilterNoCook] = useState(false);
  const [filterAfrican, setFilterAfrican] = useState(false);
  const [filterBudget, setFilterBudget] = useState(false);
  const [addedToCartMsg, setAddedToCartMsg] = useState(false);

  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [cookingRecipe, setCookingRecipe] = useState<Recipe | null>(null);

  useEffect(() => {
    if (!initialRecipeId) return;
    const match = recipes.find((r) => r.id === initialRecipeId);
    if (match) {
      setSectionTab('library');
      setSelectedRecipe(match);
      onRecipeViewed?.(match);
    }
    onInitialRecipeConsumed?.();
  }, [initialRecipeId, recipes, onRecipeViewed, onInitialRecipeConsumed]);

  useEffect(() => {
    if (!selectedRecipe) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRecipe(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedRecipe]);

  const openRecipeDetail = (recipe: Recipe) => {
    setSelectedRecipe(recipe);
    onRecipeViewed?.(recipe);
  };

  const openCookingMode = (recipe: Recipe) => {
    setCookingRecipe(recipe);
    onRecipeViewed?.(recipe);
  };

  const hasAllergies = Boolean(profile.allergies && profile.allergies.length > 0);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = recipes.filter((r) => {
      if (selectedCategory !== 'Toutes' && r.category !== selectedCategory) return false;
      if (onlyFavorites && !favoriteIds.includes(r.id)) return false;
      if (hideAllergies && hasAllergies && recipeHasAllergyConflict(r, profile.allergies)) return false;
      if (filterVeg && !r.vegetarian) return false;
      if (filterExpress && !r.express) return false;
      if (filterNoCook && !r.noCook) return false;
      if (filterAfrican && r.origin !== 'africaine') return false;
      if (filterBudget && !r.budgetFriendly) return false;
      if (q) {
        const matchTitle = r.title.toLowerCase().includes(q);
        const matchDesc = r.description.toLowerCase().includes(q);
        const matchIng = r.ingredients.some((i) => i.name.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchIng) return false;
      }
      return true;
    });

    if (sortForMe) {
      return [...list].sort(
        (a, b) => scoreRecipeForProfile(b, profile) - scoreRecipeForProfile(a, profile)
      );
    }
    return list;
  }, [
    recipes,
    searchQuery,
    selectedCategory,
    onlyFavorites,
    favoriteIds,
    hideAllergies,
    hasAllergies,
    profile,
    sortForMe,
    filterVeg,
    filterExpress,
    filterNoCook,
    filterAfrican,
    filterBudget,
  ]);

  return (
    <div className="space-y-6">
      {/* Top Header + Segmented Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Cuisine maison & organisation
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">
            Cuisine immersive
          </h1>
        </div>

        <div className="inline-flex flex-wrap rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSectionTab('library')}
            className={`min-h-[40px] rounded-xl px-3.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sectionTab === 'library'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            Recettes ({recipes.length})
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('planner')}
            className={`min-h-[40px] rounded-xl px-3.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sectionTab === 'planner'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            Planificateur & Courses
          </button>
          {onAddFoodLog && onDeleteFoodLog && (
            <button
              type="button"
              onClick={() => setSectionTab('journal')}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                sectionTab === 'journal'
                  ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                  : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
              }`}
            >
              Journal repas
            </button>
          )}
        </div>
      </div>

      {sectionTab === 'library' ? (
        <div className="space-y-5">
          {/* Search + Filters */}
          <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-4 sm:p-5 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#07452C]/50 dark:text-[#E4F0E4]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une recette, un ingrédient (ex. courgette, avoine, verveine)…"
                className="w-full min-h-[46px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm"
              />
            </div>

            {/* Category scroll row */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                      : 'bg-[#E4F0E4]/65 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80 hover:bg-[#E4F0E4]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Attribute filters */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSortForMe((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  sortForMe
                    ? 'bg-[#07452C] dark:bg-[#5ECE98] border-transparent text-[#FBFCF6] dark:text-[#071A12] font-semibold'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Pour moi</span>
              </button>

              <button
                type="button"
                onClick={() => setOnlyFavorites((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                  onlyFavorites
                    ? 'bg-[#E8774E] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
                <span>Favoris ({favoriteIds.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilterVeg((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                  filterVeg
                    ? 'bg-[#1B6849] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                Végétarien
              </button>

              <button
                type="button"
                onClick={() => setFilterExpress((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                  filterExpress
                    ? 'bg-[#1B6849] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                Express (≤ 12 min)
              </button>

              <button
                type="button"
                onClick={() => setFilterNoCook((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                  filterNoCook
                    ? 'bg-[#1B6849] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                Sans cuisson
              </button>

              <button
                type="button"
                onClick={() => setFilterAfrican((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                  filterAfrican
                    ? 'bg-[#1B6849] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                Africaines
              </button>

              <button
                type="button"
                onClick={() => setFilterBudget((v) => !v)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                  filterBudget
                    ? 'bg-[#1B6849] border-transparent text-[#FBFCF6]'
                    : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                }`}
              >
                Économiques
              </button>

              {hasAllergies && (
                <button
                  type="button"
                  onClick={() => setHideAllergies((v) => !v)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium border transition-colors ${
                    hideAllergies
                      ? 'bg-[#E8774E]/15 border-[#E8774E] text-[#8C3618] dark:text-[#FFC0AA]'
                      : 'bg-transparent border-[#07452C]/15 dark:border-[#E4F0E4]/20'
                  }`}
                >
                  {hideAllergies ? 'Sans mes exclusions' : 'Exclusions affichées'}
                </button>
              )}
            </div>

            {(sortForMe || (hasAllergies && hideAllergies)) && (
              <p className="text-xs text-[#07452C]/65 dark:text-[#D6E8DE]/75">
                {sortForMe ? 'Triées en priorité selon ton profil (style de cuisine, temps disponible, objectif).' : ''}
                {hasAllergies && hideAllergies
                  ? `${sortForMe ? ' ' : ''}Exclusions masquées : ${profile.allergies!.join(', ')}.`
                  : ''}
              </p>
            )}
          </div>

          {/* Recipe Grid */}
          {filteredRecipes.length === 0 ? (
            <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
              Aucune recette ne correspond à ces filtres pour l’instant. Essaie d’élargir un filtre.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredRecipes.map((recipe) => {
                const isFav = favoriteIds.includes(recipe.id);
                return (
                  <article
                    key={recipe.id}
                    className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 overflow-hidden flex flex-col justify-between shadow-sm"
                  >
                    <div>
                      <div className="relative">
                        <BotanicalRecipeArt recipe={recipe} />
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('soft');
                            void onToggleFavorite(recipe.id);
                          }}
                          className="absolute top-3 right-3 h-10 w-10 rounded-full bg-white/90 dark:bg-[#061810]/85 flex items-center justify-center shadow-sm"
                          aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isFav
                                ? 'fill-[#E8774E] text-[#E8774E]'
                                : 'text-[#07452C] dark:text-[#E4F0E4]'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                          {recipe.category} · {recipe.durationMin} min
                          {recipe.noCook ? ' · Sans cuisson' : ''}
                          {!profile.gentleMode && recipe.kcalEstimate
                            ? ` · ~${recipe.kcalEstimate} kcal`
                            : ''}
                        </div>
                        <h3 className="text-base font-semibold leading-snug">{recipe.title}</h3>
                        <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 line-clamp-2">
                          {recipe.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openRecipeDetail(recipe)}
                        className="flex-1 min-h-[42px] rounded-xl bg-[#E4F0E4]/75 dark:bg-[#1B6849]/35 text-xs font-semibold hover:bg-[#E4F0E4]"
                      >
                        Voir la fiche
                      </button>
                      <button
                        type="button"
                        onClick={() => openCookingMode(recipe)}
                        className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ChefHat className="w-3.5 h-3.5" />
                        <span>Cuisiner</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : sectionTab === 'planner' ? (
        <MealPlannerView
          profile={profile}
          recipes={recipes}
          mealPlan={mealPlan}
          shoppingList={shoppingList}
          onSaveMealPlan={onSaveMealPlan}
          onSaveShoppingList={onSaveShoppingList}
          onOpenRecipe={(r) => openRecipeDetail(r)}
        />
      ) : onAddFoodLog && onDeleteFoodLog ? (
        <FoodJournalView
          entries={foodLogs}
          gentleMode={profile.gentleMode}
          onAddEntry={onAddFoodLog}
          onDeleteEntry={onDeleteFoodLog}
          user={user}
          diet={profile.diet}
          allergies={profile.allergies}
        />
      ) : null}

      {/* Recipe Detail Drawer / Modal */}
      {selectedRecipe && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedRecipe.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRecipe(null);
          }}
        >
          <div className="w-full max-w-xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 overflow-y-auto">
            <div className="relative">
              <BotanicalRecipeArt recipe={selectedRecipe} />
              <button
                type="button"
                onClick={() => setSelectedRecipe(null)}
                className="absolute top-3 right-3 h-10 w-10 rounded-full bg-white/95 dark:bg-[#061810]/90 flex items-center justify-center shadow"
                aria-label="Fermer la fiche recette"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E] flex items-center gap-2">
                  <span>{selectedRecipe.category}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {selectedRecipe.durationMin} min
                  </span>
                  <span>·</span>
                  <span>
                    {selectedRecipe.servings} portion{selectedRecipe.servings > 1 ? 's' : ''}
                  </span>
                  {!profile.gentleMode && selectedRecipe.kcalEstimate && (
                    <>
                      <span>·</span>
                      <span className="tabular-nums">~{selectedRecipe.kcalEstimate} kcal</span>
                    </>
                  )}
                </div>
                <h2 className="mt-1 text-xl font-semibold">{selectedRecipe.title}</h2>
                <p className="mt-1.5 text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80">
                  {selectedRecipe.description}
                </p>
              </div>

              {profile.gentleMode && (
                <div className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/30 px-3.5 py-2.5 text-xs text-[#8C3618] dark:text-[#FFC0AA] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Mode doux actif : les repères chiffrés énergétiques sont masqués.</span>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold mb-2 inline-flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
                  <span>Ingrédients</span>
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {selectedRecipe.ingredients.map((ing) => (
                    <li
                      key={ing.name}
                      className="flex items-center justify-between rounded-xl bg-white dark:bg-[#061810] px-3.5 py-2 border border-[#07452C]/10 dark:border-[#E4F0E4]/10"
                    >
                      <span>{ing.name}</span>
                      <span className="font-semibold tabular-nums">
                        {ing.qty} {ing.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold mb-2">Préparation</h3>
                <ol className="space-y-2 text-sm">
                  {selectedRecipe.steps.map((st, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl bg-white dark:bg-[#061810] p-3 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex gap-3"
                    >
                      <span className="h-6 w-6 rounded-full bg-[#E4F0E4] dark:bg-[#1B6849]/40 text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{st.instruction}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {(selectedRecipe.allergens?.length ||
                selectedRecipe.storageTip ||
                selectedRecipe.substitutions ||
                selectedRecipe.prepTimeMin !== undefined ||
                selectedRecipe.cookTimeMin !== undefined) && (
                <div className="rounded-2xl bg-[#E4F0E4]/55 dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-1.5 text-xs">
                  {(selectedRecipe.prepTimeMin !== undefined || selectedRecipe.cookTimeMin !== undefined) && (
                    <p>
                      <strong>Temps :</strong> Préparation {selectedRecipe.prepTimeMin ?? 0} min · Cuisson {selectedRecipe.cookTimeMin ?? 0} min
                    </p>
                  )}
                  {selectedRecipe.allergens && selectedRecipe.allergens.length > 0 && (
                    <p>
                      <strong>Allergènes :</strong> {selectedRecipe.allergens.join(', ')}
                    </p>
                  )}
                  {selectedRecipe.storageTip && (
                    <p>
                      <strong>Conservation :</strong> {selectedRecipe.storageTip}
                    </p>
                  )}
                  {selectedRecipe.substitutions && (
                    <p>
                      <strong>Astuce / variantes :</strong> {selectedRecipe.substitutions}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const existingChecked = shoppingList?.checkedKeys || [];
                    const existingCustom = shoppingList?.customItems || [];
                    const toAdd = selectedRecipe.ingredients.map(
                      (ing) => `${ing.name.replace(/\|/g, '')} (${ing.qty} ${ing.unit})|${ing.aisle}`
                    );
                    await onSaveShoppingList(existingChecked, [...existingCustom, ...toAdd]);
                    triggerHaptic('success');
                    setAddedToCartMsg(true);
                    window.setTimeout(() => setAddedToCartMsg(false), 2500);
                  }}
                  className="w-full min-h-[46px] rounded-2xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]"
                >
                  <ShoppingBasket className="w-4 h-4" />
                  <span>
                    {addedToCartMsg
                      ? 'Ingrédients ajoutés à ta liste de courses !'
                      : 'Ajouter les ingrédients aux courses'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = selectedRecipe;
                    setSelectedRecipe(null);
                    setCookingRecipe(target);
                  }}
                  className="w-full min-h-[50px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <ChefHat className="w-4 h-4" />
                  <span>Lancer le Mode Cuisine plein écran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CookingModeModal recipe={cookingRecipe} onClose={() => setCookingRecipe(null)} />
    </div>
  );
};
