import React, { useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { FoodFamilyTag, FoodLogEntry, FoodMealType } from '../types/app';
import { triggerHaptic } from '../lib/haptics';
import {
  FOOD_FAMILY_META,
  analyzeMealPhoto,
  computeWeeklyFoodSummary,
  isSafeMealPreview,
  isSafeMealThumb,
} from '../lib/mealAnalysis';

interface FoodJournalViewProps {
  entries: FoodLogEntry[];
  gentleMode: boolean;
  onAddEntry: (entry: Omit<FoodLogEntry, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  user?: User;
  diet?: string;
  allergies?: string[];
}

const MEAL_TYPES: { id: FoodMealType; label: string }[] = [
  { id: 'petit-dejeuner', label: 'Petit-déjeuner' },
  { id: 'dejeuner', label: 'Déjeuner' },
  { id: 'diner', label: 'Dîner' },
  { id: 'collation', label: 'Collation' },
  { id: 'boisson', label: 'Boisson' },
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
  user,
  diet,
  allergies,
}) => {
  const [mealType, setMealType] = useState<FoodMealType>('dejeuner');
  const [title, setTitle] = useState('');
  const [foods, setFoods] = useState('');
  const [quantityNote, setQuantityNote] = useState('');
  const [comment, setComment] = useState('');
  const [families, setFamilies] = useState<FoodFamilyTag[]>(['legumes', 'proteines']);
  const [saving, setSaving] = useState(false);

  // Meal photo AI analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoThumb, setPhotoThumb] = useState<string | undefined>(undefined);
  const [analyzedByAi, setAnalyzedByAi] = useState(false);
  const [aiSummary, setAiSummary] = useState('');
  const [aiTip, setAiTip] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const clearPhotoState = () => {
    setPhotoPreview(null);
    setPhotoThumb(undefined);
    setAnalyzedByAi(false);
    setAiSummary('');
    setAiTip('');
    setPhotoError(null);
    setPhotoNotice(null);
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setPhotoNotice(null);
    setAnalyzedByAi(false);
    setAiSummary('');
    setAiTip('');
    setPhotoThumb(undefined);

    if (!user) {
      setPhotoError('Connecte-toi pour analyser une photo de repas.');
      return;
    }

    setAnalyzing(true);
    triggerHaptic('soft');
    try {
      const result = await analyzeMealPhoto(user, file, {
        diet,
        allergies,
        gentleMode,
      });
      if (typeof result.remaining === 'number' && typeof result.limit === 'number') {
        setQuotaInfo({ remaining: result.remaining, limit: result.limit });
      }
      if (!result.ok || !result.analysis) {
        setPhotoPreview(null);
        setPhotoError(
          result.error ||
            'Analyse indisponible pour le moment. Tu peux noter ton repas manuellement.'
        );
        return;
      }

      const a = result.analysis;
      setMealType(a.mealType);
      setTitle(a.title);
      setFoods(a.foods);
      setQuantityNote(a.quantityNote || '');
      if (a.families.length > 0) {
        setFamilies(a.families);
      }
      setAnalyzedByAi(true);
      setAiSummary(a.aiSummary || '');
      setAiTip(a.aiTip || '');
      setPhotoThumb(result.photoThumb);
      setPhotoPreview(result.previewDataUrl || null);
      setPhotoNotice(
        'Assiette analysée : vérifie et ajuste librement les champs avant d’enregistrer.'
      );
      triggerHaptic('success');
    } finally {
      setAnalyzing(false);
    }
  };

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
        analyzedByAi: analyzedByAi || undefined,
        aiSummary: aiSummary.trim().slice(0, 360) || undefined,
        aiTip: aiTip.trim().slice(0, 280) || undefined,
        photoThumb: isSafeMealThumb(photoThumb) ? photoThumb : undefined,
      });
      triggerHaptic('success');
      setTitle('');
      setFoods('');
      setQuantityNote('');
      setComment('');
      setFamilies([]);
      clearPhotoState();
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

  const weeklySummary = useMemo(() => computeWeeklyFoodSummary(entries), [entries]);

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
              : 'Photographie ou note tes repas pour repérer en douceur les familles alimentaires. Tes repas récents éclairent aussi ton suivi et le Coach Shapelift.'}
          </p>
        </div>
        <span className="text-xs font-semibold tabular-nums whitespace-nowrap text-[#07452C] dark:text-[#E4F0E4]">
          {todayCount} repas noté(s) aujourd’hui
        </span>
      </div>

      {/* Add meal form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-5 shadow-sm"
      >
        {/* Photo AI capture block */}
        {user && (
          <div className="rounded-2xl bg-[#071A12] text-[#F4F7F2] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5ECE98]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analyse photo IA · Sans calories</span>
                </div>
                <p className="text-xs sm:text-sm text-[#D6E8DE] leading-relaxed">
                  Prends ton assiette en photo : l’IA reconnaît les aliments, les familles présentes et te propose un repère bienveillant pour ton suivi.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoSelected(e)}
                  className="sr-only"
                  aria-label="Prendre une photo du repas"
                  disabled={analyzing}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handlePhotoSelected(e)}
                  className="sr-only"
                  aria-label="Choisir une photo du repas"
                  disabled={analyzing}
                />
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[42px] rounded-xl bg-[#5ECE98] text-[#071A12] px-4 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60"
                >
                  {analyzing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>{analyzing ? 'Analyse…' : 'Prendre une photo'}</span>
                </button>
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[42px] rounded-xl border border-white/20 text-[#F4F7F2] px-3.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-white/10 disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Choisir une image</span>
                </button>
              </div>
            </div>

            {analyzing && (
              <div
                role="status"
                className="flex items-center gap-2 text-xs text-[#D6E8DE] pt-2 border-t border-white/10"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5ECE98]" />
                <span>Analyse de ton assiette en cours…</span>
              </div>
            )}

            {photoError && (
              <div
                role="alert"
                className="rounded-xl bg-[#E8774E]/20 border border-[#E8774E]/45 px-3.5 py-2.5 text-xs text-[#FFD3C2] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E8774E]" />
                <span>{photoError}</span>
              </div>
            )}

            {photoPreview && isSafeMealPreview(photoPreview) && !analyzing && (
              <div className="flex flex-col sm:flex-row items-start gap-3.5 pt-3 border-t border-white/10">
                <img
                  src={photoPreview}
                  alt="Aperçu du repas analysé"
                  className="w-24 h-24 rounded-xl object-cover shrink-0 border border-white/15"
                />
                <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                  {photoNotice && (
                    <p className="font-semibold text-[#5ECE98]">{photoNotice}</p>
                  )}
                  {aiSummary && (
                    <p className="text-[#F4F7F2]/92 leading-relaxed">{aiSummary}</p>
                  )}
                  {aiTip && (
                    <p className="text-[#D6E8DE] leading-relaxed">
                      <span className="font-semibold text-[#E8774E]">Astuce douce :</span> {aiTip}
                    </p>
                  )}
                  {quotaInfo && (
                    <p className="text-[11px] text-[#D6E8DE]/70 tabular-nums">
                      {quotaInfo.remaining} analyse(s) photo restante(s) aujourd’hui sur {quotaInfo.limit}.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={clearPhotoState}
                  aria-label="Retirer la photo et l’analyse"
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-white/15 text-[#D6E8DE] hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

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
            {FOOD_FAMILY_META.map((fam) => {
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
            <span>{aiTip ? aiTip : buildBalanceFeedback(families)}</span>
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
          disabled={saving || analyzing}
          className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-sm font-medium inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'Enregistrement…' : 'Ajouter à mon journal'}</span>
        </button>
      </form>

      {/* Weekly variety strip */}
      {weeklySummary.totalLast7 > 0 && (
        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Équilibre des 7 derniers jours</h2>
            <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 tabular-nums">
              {weeklySummary.totalLast7} repas noté(s)
              {weeklySummary.photoCountLast7 > 0
                ? ` · ${weeklySummary.photoCountLast7} analysé(s) par photo`
                : ''}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {FOOD_FAMILY_META.map((fam) => {
              const count = weeklySummary.countsByFamily[fam.id];
              const pct = Math.round((count / weeklySummary.maxCount) * 100);
              return (
                <div key={fam.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-1">
                    <span className="truncate text-[#07452C]/80 dark:text-[#E4F0E4]/80">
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
        </section>
      )}

      {/* History */}
      {grouped.length === 0 ? (
        <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
          Aucun repas enregistré pour le moment. Photographie ou note ton prochain repas ci-dessus.
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([dateKey, items]) => (
            <section key={dateKey} className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                {formatDateHeading(dateKey)}
              </h3>
              <div className="space-y-2.5">
                {items.map((entry) => {
                  const mealLabel =
                    MEAL_TYPES.find((m) => m.id === entry.mealType)?.label || entry.mealType;
                  const famLabels = entry.families
                    .map((f) => FOOD_FAMILY_META.find((x) => x.id === f)?.label)
                    .filter(Boolean);
                  const thumb = isSafeMealThumb(entry.photoThumb) ? entry.photoThumb : null;
                  return (
                    <article
                      key={entry.id}
                      className="rounded-2xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 flex items-start justify-between gap-3.5"
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        {thumb && (
                          <img
                            src={thumb}
                            alt={entry.title}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-[#07452C]/10 dark:border-[#E4F0E4]/10"
                            loading="lazy"
                          />
                        )}
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                            {mealLabel} · {entry.timeLabel}
                            {entry.quantityNote ? ` · ${entry.quantityNote}` : ''}
                            {entry.analyzedByAi ? ' · Analysé par photo' : ''}
                          </p>
                          <h4 className="text-sm font-semibold">{entry.title}</h4>
                          <p className="text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">
                            {entry.foods}
                          </p>
                          {famLabels.length > 0 && (
                            <p className="text-[11px] text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                              Repères : {famLabels.join(' · ')}
                            </p>
                          )}
                          {(entry.aiSummary || entry.aiTip) && (
                            <div className="pt-1 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/82 space-y-0.5">
                              {entry.aiSummary && <p>{entry.aiSummary}</p>}
                              {entry.aiTip && (
                                <p className="text-[#1B6849] dark:text-[#5ECE98] inline-flex items-start gap-1">
                                  <Sparkles className="w-3 h-3 shrink-0 mt-0.5" />
                                  <span>{entry.aiTip}</span>
                                </p>
                              )}
                            </div>
                          )}
                          {entry.comment && (
                            <p className="text-xs italic text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                              « {entry.comment} »
                            </p>
                          )}
                        </div>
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
