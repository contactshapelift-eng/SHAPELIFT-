import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  ShoppingBasket,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { RECIPES_CATALOG } from '../data/recipesData';
import {
  MealPlanWeek,
  Recipe,
  ShoppingAisle,
  ShoppingListWeek,
  UserProfile,
  WeekDayKey,
} from '../types/app';
import { getIsoWeekKey } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';

interface MealPlannerViewProps {
  profile: UserProfile;
  recipes?: Recipe[];
  mealPlan: MealPlanWeek | null;
  shoppingList: ShoppingListWeek | null;
  onSaveMealPlan: (slots: Record<string, string>) => Promise<void>;
  onSaveShoppingList: (checkedKeys: string[], customItems: string[]) => Promise<void>;
  onOpenRecipe: (recipe: Recipe) => void;
}

const WEEK_DAYS: { key: WeekDayKey; label: string }[] = [
  { key: 'lundi', label: 'Lundi' },
  { key: 'mardi', label: 'Mardi' },
  { key: 'mercredi', label: 'Mercredi' },
  { key: 'jeudi', label: 'Jeudi' },
  { key: 'vendredi', label: 'Vendredi' },
  { key: 'samedi', label: 'Samedi' },
  { key: 'dimanche', label: 'Dimanche' },
];

const MEAL_PERIODS: { key: 'matin' | 'midi' | 'soir'; label: string }[] = [
  { key: 'matin', label: 'Matin' },
  { key: 'midi', label: 'Midi' },
  { key: 'soir', label: 'Soir' },
];

const AISLES: ShoppingAisle[] = [
  'Fruits & Légumes',
  'Frais & Protéines',
  'Épicerie & Céréales',
  'Herbes, Épices & Boissons',
];

export const MealPlannerView: React.FC<MealPlannerViewProps> = ({
  profile,
  recipes = RECIPES_CATALOG,
  mealPlan,
  shoppingList,
  onSaveMealPlan,
  onSaveShoppingList,
  onOpenRecipe,
}) => {
  const weekKey = getIsoWeekKey();
  const [subMode, setSubMode] = useState<'menu' | 'courses'>('menu');
  const [pickingSlot, setPickingSlot] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [customItemInput, setCustomItemInput] = useState('');
  const [customAisle, setCustomAisle] = useState<ShoppingAisle>('Fruits & Légumes');
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!pickingSlot) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickingSlot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickingSlot]);

  const slots = useMemo(() => mealPlan?.slots || {}, [mealPlan]);
  const checkedKeys = useMemo(() => shoppingList?.checkedKeys || [], [shoppingList]);
  const customItems = useMemo(() => shoppingList?.customItems || [], [shoppingList]);

  const recipeMap = useMemo(() => {
    const map = new Map<string, Recipe>();
    recipes.forEach((r) => map.set(r.id, r));
    return map;
  }, [recipes]);

  const availableRecipes = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return recipes.filter((r) => {
      if (profile.diet === 'vegetarien' && !r.vegetarian) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [recipes, pickerSearch, profile.diet]);

  const handleAssignSlot = async (slotKey: string, recipeId: string) => {
    triggerHaptic('soft');
    const next = { ...slots, [slotKey]: recipeId };
    setPickingSlot(null);
    setPickerSearch('');
    await onSaveMealPlan(next);
  };

  const handleClearSlot = async (slotKey: string) => {
    const next = { ...slots };
    delete next[slotKey];
    await onSaveMealPlan(next);
  };

  const handleRepeatTomorrow = async (dayIdx: number, periodKey: 'matin' | 'midi' | 'soir', recipeId: string) => {
    const nextDay = WEEK_DAYS[(dayIdx + 1) % WEEK_DAYS.length];
    triggerHaptic('soft');
    await onSaveMealPlan({ ...slots, [`${nextDay.key}_${periodKey}`]: recipeId });
  };

  const handleAutoSuggestWeek = async () => {
    triggerHaptic('success');
    const pool = recipes.filter((r) => profile.diet !== 'vegetarien' || r.vegetarian);
    const matins = pool.filter((r) => r.category === 'Petits-déjeuners' || r.category === 'Smoothies');
    const midis = pool.filter((r) => r.category === 'Déjeuners');
    const soirs = pool.filter((r) => r.category === 'Dîners' || r.category === 'Soupes');

    const next: Record<string, string> = {};
    WEEK_DAYS.forEach((day, idx) => {
      if (matins.length > 0) next[`${day.key}_matin`] = matins[idx % matins.length].id;
      if (midis.length > 0) next[`${day.key}_midi`] = midis[idx % midis.length].id;
      if (soirs.length > 0) next[`${day.key}_soir`] = soirs[idx % soirs.length].id;
    });
    await onSaveMealPlan(next);
  };

  // Auto-aggregate shopping list grouped by aisle from planned recipes + custom items
  const groupedShopping = useMemo(() => {
    const byAisle: Record<
      ShoppingAisle,
      { key: string; label: string; detail: string; isCustom: boolean; rawCustom?: string }[]
    > = {
      'Fruits & Légumes': [],
      'Frais & Protéines': [],
      'Épicerie & Céréales': [],
      'Herbes, Épices & Boissons': [],
    };

    const aggregated = new Map<
      string,
      { name: string; totalQty: number; unit: string; aisle: ShoppingAisle }
    >();

    Object.values(slots).forEach((recipeId) => {
      const recipe = recipeMap.get(recipeId);
      if (!recipe) return;
      recipe.ingredients.forEach((ing) => {
        const key = `${ing.name.toLowerCase()}__${ing.unit.toLowerCase()}`;
        const existing = aggregated.get(key);
        if (existing) {
          existing.totalQty += ing.qty;
        } else {
          aggregated.set(key, {
            name: ing.name,
            totalQty: ing.qty,
            unit: ing.unit,
            aisle: ing.aisle,
          });
        }
      });
    });

    aggregated.forEach((val, key) => {
      const qtyStr = Number.isInteger(val.totalQty)
        ? String(val.totalQty)
        : val.totalQty.toFixed(1).replace('.0', '');
      byAisle[val.aisle].push({
        key: `ing_${key}`,
        label: val.name,
        detail: `${qtyStr} ${val.unit}`,
        isCustom: false,
      });
    });

    customItems.forEach((raw, idx) => {
      const [label, aisleRaw] = raw.split('|');
      const aisle = (AISLES.includes(aisleRaw as ShoppingAisle)
        ? aisleRaw
        : 'Fruits & Légumes') as ShoppingAisle;
      byAisle[aisle].push({
        key: `custom_${idx}_${label}`,
        label,
        detail: 'Ajout personnel',
        isCustom: true,
        rawCustom: raw,
      });
    });

    return byAisle;
  }, [slots, recipeMap, customItems]);

  const totalShoppingCount = useMemo(
    () => AISLES.reduce((sum, a) => sum + groupedShopping[a].length, 0),
    [groupedShopping]
  );

  const handleToggleItem = async (itemKey: string) => {
    triggerHaptic('soft');
    const next = checkedKeys.includes(itemKey)
      ? checkedKeys.filter((k) => k !== itemKey)
      : [...checkedKeys, itemKey];
    await onSaveShoppingList(next, customItems);
  };

  const handleAddCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customItemInput.trim().replace(/\|/g, '');
    if (!clean) return;
    setCustomItemInput('');
    triggerHaptic('soft');
    await onSaveShoppingList(checkedKeys, [...customItems, `${clean}|${customAisle}`]);
  };

  const handleRemoveCustomItem = async (rawCustom: string) => {
    await onSaveShoppingList(
      checkedKeys,
      customItems.filter((c) => c !== rawCustom)
    );
  };

  const handleShareShoppingList = async () => {
    const lines: string[] = [`Liste de courses SHAPELIFT — Semaine ${weekKey}`, ''];
    AISLES.forEach((aisle) => {
      const items = groupedShopping[aisle];
      if (items.length === 0) return;
      lines.push(`• ${aisle}`);
      items.forEach((it) => {
        const mark = checkedKeys.includes(it.key) ? '[x]' : '[ ]';
        lines.push(`  ${mark} ${it.label} (${it.detail})`);
      });
      lines.push('');
    });
    const text = lines.join('\n').trim();
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'Liste de courses SHAPELIFT', text });
        setShareMsg('Liste partagée !');
      } else {
        await navigator.clipboard.writeText(text);
        setShareMsg('Liste copiée dans le presse-papiers !');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setShareMsg('Liste copiée dans le presse-papiers !');
      } catch {
        setShareMsg('Impossible de copier automatiquement.');
      }
    }
    window.setTimeout(() => setShareMsg(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-mode toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Semaine {weekKey} · Organisation sereine
          </p>
          <h2 className="text-xl font-semibold">Planificateur & Liste de courses</h2>
        </div>

        <div className="inline-flex rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
          <button
            type="button"
            onClick={() => setSubMode('menu')}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              subMode === 'menu'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/80 dark:text-[#E4F0E4]/80'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Menu de la semaine</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('courses')}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              subMode === 'courses'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/80 dark:text-[#E4F0E4]/80'
            }`}
          >
            <ShoppingBasket className="w-3.5 h-3.5" />
            <span>Courses ({totalShoppingCount})</span>
          </button>
        </div>
      </div>

      {subMode === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#E4F0E4]/70 dark:bg-[#0C291C] p-4 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 no-print">
            <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80">
              Choisis librement tes repas ou pré-remplis la semaine en un clic. Chaque recette ajoutée alimente ta liste de courses.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[42px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-3.5 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimer / PDF</span>
              </button>
              <button
                type="button"
                onClick={handleAutoSuggestWeek}
                className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Composer une semaine type</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {WEEK_DAYS.map((day, dayIdx) => (
              <div
                key={day.key}
                className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3 print-break-avoid"
              >
                <h3 className="text-base font-semibold">{day.label}</h3>
                <div className="space-y-2">
                  {MEAL_PERIODS.map((period) => {
                    const slotKey = `${day.key}_${period.key}`;
                    const recipeId = slots[slotKey];
                    const recipe = recipeId ? recipeMap.get(recipeId) : undefined;
                    return (
                      <div
                        key={slotKey}
                        className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-[#1B6849] dark:text-[#E8774E]">
                            {period.label}
                          </div>
                          {recipe ? (
                            <button
                              type="button"
                              onClick={() => onOpenRecipe(recipe)}
                              className="text-left text-xs sm:text-sm font-medium truncate block w-full hover:underline"
                            >
                              {recipe.title}
                            </button>
                          ) : (
                            <div className="text-xs text-[#07452C]/45 dark:text-[#E4F0E4]/45">
                              Non planifié
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 no-print">
                          <button
                            type="button"
                            onClick={() => setPickingSlot(slotKey)}
                            className="min-h-[36px] rounded-xl bg-[#E4F0E4]/80 dark:bg-[#1B6849]/35 px-2.5 text-xs font-medium inline-flex items-center gap-1"
                            title={recipe ? 'Remplacer la recette' : 'Choisir une recette'}
                          >
                            {recipe ? (
                              <>
                                <RefreshCw className="w-3 h-3" />
                                <span>Changer</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Choisir</span>
                              </>
                            )}
                          </button>
                          {recipe && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleRepeatTomorrow(dayIdx, period.key, recipe.id)}
                                className="min-h-[36px] min-w-[36px] rounded-xl text-[#07452C]/55 dark:text-[#E4F0E4]/55 hover:text-[#1B6849] flex items-center justify-center"
                                title="Répéter demain"
                                aria-label="Répéter ce repas demain"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleClearSlot(slotKey)}
                                className="min-h-[36px] min-w-[36px] rounded-xl text-[#07452C]/45 dark:text-[#E4F0E4]/45 hover:text-[#E8774E] flex items-center justify-center"
                                aria-label="Retirer ce repas"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subMode === 'courses' && (
        <div className="space-y-5">
          {totalShoppingCount > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-2 no-print">
              {shareMsg && <span className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">{shareMsg}</span>}
              <button
                type="button"
                onClick={() => void handleShareShoppingList()}
                className="min-h-[40px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-3.5 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Partager / Copier</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[40px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-3.5 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimer / PDF</span>
              </button>
            </div>
          )}

          {/* Quick add custom item */}
          <form
            onSubmit={handleAddCustomItem}
            className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-4 flex flex-col sm:flex-row gap-2.5 no-print"
          >
            <input
              type="text"
              value={customItemInput}
              onChange={(e) => setCustomItemInput(e.target.value)}
              placeholder="Ajouter un produit (ex. Pain complet, huile d’olive…)"
              className="flex-1 min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
            />
            <select
              value={customAisle}
              onChange={(e) => setCustomAisle(e.target.value as ShoppingAisle)}
              className="min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium"
            >
              {AISLES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter</span>
            </button>
          </form>

          {totalShoppingCount === 0 ? (
            <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center space-y-3">
              <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                Planifie au moins une recette dans ton menu de la semaine pour générer automatiquement ta liste de courses par rayon.
              </p>
              <button
                type="button"
                onClick={() => setSubMode('menu')}
                className="min-h-[44px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-medium"
              >
                Aller au menu de la semaine
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {AISLES.map((aisle) => {
                const items = groupedShopping[aisle];
                if (items.length === 0) return null;
                return (
                  <section
                    key={aisle}
                    className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3"
                  >
                    <h3 className="text-sm font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      {aisle} ({items.length})
                    </h3>
                    <div className="space-y-2">
                      {items.map((item) => {
                        const checked = checkedKeys.includes(item.key);
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-2 rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-3 py-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => void handleToggleItem(item.key)}
                              className="flex-1 flex items-center gap-3 text-left min-h-[36px]"
                            >
                              <span
                                className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? 'bg-[#07452C] dark:bg-[#E8774E] border-transparent text-[#FBFCF6]'
                                    : 'border-[#07452C]/25 dark:border-[#E4F0E4]/25'
                                }`}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <span
                                className={`text-sm ${
                                  checked ? 'line-through opacity-55' : 'font-medium'
                                }`}
                              >
                                {item.label}
                              </span>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 tabular-nums">
                                {item.detail}
                              </span>
                              {item.isCustom && item.rawCustom && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveCustomItem(item.rawCustom!)}
                                  className="text-[#07452C]/45 hover:text-[#E8774E]"
                                  aria-label="Supprimer cet article"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Recipe Picker Modal for Slot */}
      {pickingSlot && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="meal-picker-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPickingSlot(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex items-center justify-between gap-3">
              <h3 id="meal-picker-title" className="text-base font-semibold">
                Choisir une recette
              </h3>
              <button
                type="button"
                onClick={() => setPickingSlot(null)}
                className="min-h-[40px] rounded-xl px-3 text-xs font-medium bg-[#E4F0E4]/70 dark:bg-[#061810]"
              >
                Fermer
              </button>
            </div>

            <div className="p-4 pb-2">
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Rechercher un plat, une soupe, un smoothie…"
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 pt-2 space-y-2">
              {availableRecipes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void handleAssignSlot(pickingSlot, r.id)}
                  className="w-full text-left rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-3.5 hover:border-[#1B6849] dark:hover:border-[#E8774E] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#1B6849] dark:text-[#E8774E] font-medium">
                      {r.category} · {r.durationMin} min
                    </div>
                    <div className="text-sm font-semibold truncate">{r.title}</div>
                  </div>
                  <Plus className="w-4 h-4 shrink-0 text-[#07452C] dark:text-[#E8774E]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
