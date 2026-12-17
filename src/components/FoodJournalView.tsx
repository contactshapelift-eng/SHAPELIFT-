import React, { useMemo, useState } from 'react';
import { Check, Lock, Plus, Sparkles, Trash2, Utensils } from 'lucide-react';
import { FoodFamilyTag, FoodLogEntry, FoodMealType } from '../types/app';
import { triggerHaptic } from '../lib/haptics';

interface FoodJournalViewProps {
  entries: FoodLogEntry[];
  gentleMode: boolean;
  onAddEntry: (entry: Omit<FoodLogEntry, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

const MEAL_TYPES: { id: FoodMealType; label: string }[] = [
  { id: 'petit-dejeuner', label: 'Petit-déjeuner' },
  { id: 'dejeuner', label: 'Déjeuner' },
  { id: 'diner', label: 'Dîner' },
  { id: 'collation', label: 'Collation' },
  { id: 'boisson', label: 'Boisson' },
];

const FOOD_FAMILIES: { id: FoodFamilyTag; label: string; hint: string }[] = [
  { id: 'legumes', label: 'Légumes & fibres', hint: 'Crudités, légumes cuits, fruits, gombo, épinards…' },
  { id: 'proteines', label: 'Protéines', hint: 'Poisson, volaille, œufs, niébé, lentilles, tofu, yaourt…' },
  { id: 'feculents', label: 'Féculents', hint: 'Riz, patate douce, attiéké, mil, pain complet, quinoa…' },
  { id: 'bonnes-graisses', label: 'Bonnes graisses', hint: 'Huile d’olive, avocat, arachide modérée, graines…' },
  { id: 'hydratation', label: 'Hydratation', hint: 'Eau, tisane, infusion, bissap peu sucré…' },
];

function getTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentTimeLabel(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatDateHeading(dateKey: string): string {
  if (dateKey === getTodayKey()) return 'Aujourd’hui';
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

function buildBalanceFeedback(families: FoodFamilyTag[]): string {
  if (families.length === 0) {
    return 'Astuce douce : coche les familles présentes pour observer la variété de tes assiettes sur la semaine.';
  }
  const hasVeg = families.includes('legumes');
  const hasProt = families.includes('proteines');
  const hasCarb = families.includes('feculents');
  if (hasVeg && hasProt && hasCarb) {
    return 'Joli repas complet : fibres, protéines et énergie rassasiante sont réunis.';
  }
  if (!hasVeg && (hasProt || hasCarb)) {
    return 'Bonne base ! Si tu en as envie, une petite poignée de légumes, crudités ou un fruit complétera joliment.';
  }
  if (!hasProt && hasVeg && hasCarb) {
    return 'Belle place aux végétaux et féculents. Une source de protéines (œuf, poisson, niébé, yaourt) aide à tenir sereinement.';
  }
  return 'Chaque repas noté avec bienveillance est un repère utile. L’équilibre se construit sur plusieurs jours.';
}

export const FoodJournalView: React.FC<FoodJournalViewProps> = ({
  entries,
  gentleMode,
  onAddEntry,
  onDeleteEntry,
}) => {
  const [mealType, setMealType] = useState<FoodMealType>('dejeuner');
  const [title, setTitle] = useState('');
  const [foods, setFoods] = useState('');
  const [quantityNote, setQuantityNote] = useState('');
  const [comment, setComment] = useState('');
  const [families, setFamilies] = useState<FoodFamilyTag[]>(['legumes', 'proteines']);
  const [saving, setSaving] = useState(false);

  const toggleFamily = (tag: FoodFamilyTag) => {
    triggerHaptic('soft');
    setFamilies((prev) => (prev.includes(tag) ? prev.filter((f) => f !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !foods.trim()) return;
    setSaving(true);
    try {
      await onAddEntry({
        dateKey: getTodayKey(),
        timeLabel: getCurrentTimeLabel(),
        mealType,
        title: title.trim().slice(0, 120),
        foods: foods.trim().slice(0, 400),
        quantityNote: quantityNote.trim().slice(0, 120) || undefined,
        comment: comment.trim().slice(0, 300) || undefined,
        families,
      });
      triggerHaptic('success');
      setTitle('');
      setFoods('');
      setQuantityNote('');
      setComment('');
      setFamilies([]);
    } finally {
      setSaving(false);
    }
  };

  const grouped = useMemo(() => {
    const map = new Map<string, FoodLogEntry[]>();
    for (const item of entries) {
      const list = map.get(item.dateKey) || [];
      list.push(item);
      map.set(item.dateKey, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [entries]);

  const todayCount = useMemo(
    () => entries.filter((e) => e.dateKey === getTodayKey()).length,
    [entries]
  );

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-[#E4F0E4]/70 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
            <Lock className="w-3.5 h-3.5" />
            <span>Journal strictement privé · Aucun calcul de calories</span>
          </div>
          <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80">
            {gentleMode
              ? 'Mode doux actif : observe simplement tes sensations et la variété de tes assiettes, sans aucun chiffre.'
              : 'Note tes repas pour repérer en douceur les familles alimentaires et tes sensations de satiété. Outil éducatif non médical.'}
          </p>
        </div>
        <span className="text-xs font-semibold tabular-nums whitespace-nowrap text-[#07452C] dark:text-[#E4F0E4]">
          {todayCount} repas noté(s) aujourd’hui
        </span>
      </div>

      {/* Add meal form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Utensils className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
          <span>Noter un repas ou une boisson</span>
        </h2>

        <div className="flex flex-wrap gap-2">
          {MEAL_TYPES.map((mt) => (
            <button
              key={mt.id}
              type="button"
              onClick={() => setMealType(mt.id)}
              className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium transition-colors ${
                mealType === mt.id
                  ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                  : 'bg-[#E4F0E4]/65 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80'
              }`}
            >
              {mt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="food-title" className="block text-xs font-medium mb-1">
              Nom du repas
            </label>
            <input
              id="food-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Thiéboudienne léger aux légumes"
              className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="food-qty" className="block text-xs font-medium mb-1">
              Portion / repère visuel (facultatif)
            </label>
            <input
              id="food-qty"
              type="text"
              maxLength={120}
              value={quantityNote}
              onChange={(e) => setQuantityNote(e.target.value)}
              placeholder="Ex : 1 assiette moyenne, 1 bol…"
              className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="food-items" className="block text-xs font-medium mb-1">
            Aliments principaux
          </label>
          <input
            id="food-items"
            type="text"
            required
            maxLength={400}
            value={foods}
            onChange={(e) => setFoods(e.target.value)}
            placeholder="Ex : Poisson, riz, carottes, chou, tomate, un filet d’huile"
            className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
          />
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium">Familles alimentaires présentes (repère pédagogique)</div>
          <div className="flex flex-wrap gap-2">
            {FOOD_FAMILIES.map((fam) => {
              const active = families.includes(fam.id);
              return (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => toggleFamily(fam.id)}
                  title={fam.hint}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-medium border inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#1B6849] text-[#FBFCF6] border-transparent'
                      : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{fam.label}</span>
                </button>
              );
            })}
          </div>
          <div className="rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-3.5 py-2.5 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80 flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#E8774E] shrink-0 mt-0.5" />
            <span>{buildBalanceFeedback(families)}</span>
          </div>
        </div>

        <div>
          <label htmlFor="food-comment" className="block text-xs font-medium mb-1">
            Ressenti / satiété (facultatif)
          </label>
          <input
            id="food-comment"
            type="text"
            maxLength={300}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Ex : Savoureux, bien rassasiée sans lourdeur"
            className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-sm font-medium inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'Enregistrement…' : 'Ajouter à mon journal'}</span>
        </button>
      </form>

      {/* History */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
          Aucun repas enregistré pour le moment. Commence par noter ton prochain repas ci-dessus.
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dateKey, items]) => (
            <section key={dateKey} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                {formatDateHeading(dateKey)}
              </h3>
              <div className="space-y-2.5">
                {items.map((entry) => {
                  const mealLabel = MEAL_TYPES.find((m) => m.id === entry.mealType)?.label || entry.mealType;
                  const famLabels = entry.families
                    .map((f) => FOOD_FAMILIES.find((x) => x.id === f)?.label)
                    .filter(Boolean);
                  return (
                    <article
                      key={entry.id}
                      className="rounded-2xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                          {mealLabel} · {entry.timeLabel}
                          {entry.quantityNote ? ` · ${entry.quantityNote}` : ''}
                        </p>
                        <h4 className="text-sm font-semibold">{entry.title}</h4>
                        <p className="text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">{entry.foods}</p>
                        {famLabels.length > 0 && (
                          <p className="text-[11px] text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                            Repères : {famLabels.join(' · ')}
                          </p>
                        )}
                        {entry.comment && (
                          <p className="text-xs italic text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                            « {entry.comment} »
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteEntry(entry.id)}
                        className="min-h-[38px] min-w-[38px] rounded-xl text-[#07452C]/45 dark:text-[#E4F0E4]/45 hover:text-[#E8774E] flex items-center justify-center shrink-0"
                        aria-label="Supprimer cette entrée"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
