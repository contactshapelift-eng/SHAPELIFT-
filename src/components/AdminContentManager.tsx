import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileUp,
  Plus,
  Save,
  Trash2,
  Utensils,
} from 'lucide-react';
import { DEMO_PROGRAMS } from '../data/demoPrograms';
import {
  adminDeleteAppRecipe,
  adminSaveAppRecipe,
  adminSaveProgramBundle,
  fetchProgramBundleOnce,
} from '../lib/firestoreService';
import {
  ProgramBundle,
  ProgramDayMission,
  ProgramId,
  ProgramWeekGoal,
  Recipe,
  RecipeCategory,
} from '../types/app';

interface AdminContentManagerProps {
  recipes: Recipe[];
  onContentChanged: () => Promise<void>;
}

const VALID_CATEGORIES: RecipeCategory[] = [
  'Jus',
  'Smoothies',
  'Tisanes',
  'Petits-déjeuners',
  'Déjeuners',
  'Dîners',
  'Soupes',
  'Collations',
  'Desserts',
];

interface ParsedImportPreview {
  errors: string[];
  programBundle?: ProgramBundle;
  recipes: Recipe[];
}

function validateImportJson(rawText: string): ParsedImportPreview {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      errors: [`JSON invalide : ${err instanceof Error ? err.message : 'syntaxe incorrecte'}`],
      recipes: [],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { errors: ['Le fichier JSON doit contenir un objet racine ou un tableau de recettes.'], recipes: [] };
  }

  const importedRecipes: Recipe[] = [];
  let importedBundle: ProgramBundle | undefined;

  const inspectRecipe = (item: unknown, index: number) => {
    if (!item || typeof item !== 'object') {
      errors.push(`Recette #${index + 1} : objet attendu.`);
      return;
    }
    const r = item as Partial<Recipe>;
    const id = typeof r.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(r.id) ? r.id : '';
    if (!id) errors.push(`Recette #${index + 1} : champ "id" alphanumérique (avec tirets) manquant.`);
    if (!r.title || typeof r.title !== 'string' || r.title.trim().length < 2) {
      errors.push(`Recette #${index + 1} : champ "title" requis.`);
    }
    if (!r.category || !VALID_CATEGORIES.includes(r.category)) {
      errors.push(
        `Recette #${index + 1} : "category" invalide (attendu : ${VALID_CATEGORIES.join(', ')}).`
      );
    }
    if (typeof r.durationMin !== 'number' || r.durationMin < 1 || r.durationMin > 240) {
      errors.push(`Recette #${index + 1} : "durationMin" doit être un nombre entre 1 et 240.`);
    }
    if (!Array.isArray(r.ingredients) || r.ingredients.length === 0) {
      errors.push(`Recette #${index + 1} : tableau "ingredients" non vide requis.`);
    }
    if (!Array.isArray(r.steps) || r.steps.length === 0) {
      errors.push(`Recette #${index + 1} : tableau "steps" non vide requis.`);
    }

    if (
      id &&
      r.title &&
      r.category &&
      VALID_CATEGORIES.includes(r.category) &&
      typeof r.durationMin === 'number' &&
      Array.isArray(r.ingredients) &&
      r.ingredients.length > 0 &&
      Array.isArray(r.steps) &&
      r.steps.length > 0
    ) {
      importedRecipes.push({
        id,
        title: r.title.trim().slice(0, 140),
        category: r.category,
        durationMin: Math.round(r.durationMin),
        servings: typeof r.servings === 'number' && r.servings >= 1 ? Math.round(r.servings) : 1,
        vegetarian: Boolean(r.vegetarian),
        express: typeof r.express === 'boolean' ? r.express : r.durationMin <= 12,
        noCook: Boolean(r.noCook),
        accentColor: typeof r.accentColor === 'string' ? r.accentColor.slice(0, 20) : '#1B6849',
        description: typeof r.description === 'string' ? r.description.slice(0, 500) : '',
        ingredients: r.ingredients.slice(0, 30),
        steps: r.steps.slice(0, 25),
        kcalEstimate: typeof r.kcalEstimate === 'number' ? r.kcalEstimate : undefined,
      });
    }
  };

  if (Array.isArray(parsed)) {
    parsed.forEach((item, idx) => inspectRecipe(item, idx));
  } else {
    const obj = parsed as {
      programId?: unknown;
      title?: unknown;
      subtitle?: unknown;
      days?: unknown;
      weeks?: unknown;
      dailyMessages?: unknown;
      recipes?: unknown;
    };

    if (obj.recipes !== undefined) {
      if (!Array.isArray(obj.recipes)) {
        errors.push('Le champ "recipes" doit être un tableau.');
      } else {
        obj.recipes.forEach((item, idx) => inspectRecipe(item, idx));
      }
    }

    if (obj.programId !== undefined || obj.days !== undefined || obj.weeks !== undefined || obj.dailyMessages !== undefined) {
      const pid = obj.programId;
      if (pid !== 'objectif-forme-30' && pid !== 'minceur-maison-90') {
        errors.push('Programme : "programId" doit être "objectif-forme-30" ou "minceur-maison-90".');
      } else {
        const base = DEMO_PROGRAMS[pid];
        const days = Array.isArray(obj.days) ? (obj.days as ProgramDayMission[]) : base.days;
        const weeks = Array.isArray(obj.weeks) ? (obj.weeks as ProgramWeekGoal[]) : base.weeks;
        const dailyMessages = Array.isArray(obj.dailyMessages)
          ? obj.dailyMessages.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
          : base.dailyMessages;

        if (!Array.isArray(days) || days.length === 0) {
          errors.push('Programme : le tableau "days" doit contenir au moins un jour.');
        } else {
          days.forEach((d, idx) => {
            if (!d || typeof d.title !== 'string' || typeof d.sessionTitle !== 'string') {
              errors.push(`Jour #${idx + 1} : "title" et "sessionTitle" sont requis.`);
            }
          });
        }

        if (errors.length === 0) {
          importedBundle = {
            programId: pid,
            title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : base.title,
            subtitle: typeof obj.subtitle === 'string' && obj.subtitle.trim() ? obj.subtitle.trim() : base.subtitle,
            version: base.version,
            days,
            weeks,
            dailyMessages,
          };
        }
      }
    }

    if (obj.recipes === undefined && obj.programId === undefined) {
      errors.push('Aucune clé reconnue ("recipes" ou "programId") trouvée dans le JSON.');
    }
  }

  return {
    errors,
    programBundle: importedBundle,
    recipes: importedRecipes,
  };
}

export const AdminContentManager: React.FC<AdminContentManagerProps> = ({
  recipes,
  onContentChanged,
}) => {
  const [subTab, setSubTab] = useState<'import' | 'program' | 'recipes'>('import');
  const [jsonInput, setJsonInput] = useState('');
  const [preview, setPreview] = useState<ParsedImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Program Editor State
  const [editProgramId, setEditProgramId] = useState<ProgramId>('objectif-forme-30');
  const [bundleDraft, setBundleDraft] = useState<ProgramBundle>(DEMO_PROGRAMS['objectif-forme-30']);

  // Recipe Editor State
  const [newRecipeTitle, setNewRecipeTitle] = useState('');
  const [newRecipeCat, setNewRecipeCat] = useState<RecipeCategory>('Déjeuners');
  const [newRecipeDuration, setNewRecipeDuration] = useState(15);
  const [newRecipeVeg, setNewRecipeVeg] = useState(true);
  const [newRecipeNoCook, setNewRecipeNoCook] = useState(false);
  const [newRecipeDesc, setNewRecipeDesc] = useState('');
  const [newRecipeIngText, setNewRecipeIngText] = useState('Courgette, 1, pièce, Fruits & Légumes');
  const [newRecipeStepText, setNewRecipeStepText] = useState('Coupe les légumes et fais revenir 8 minutes à feu doux.');

  const loadBundleForEdit = async (pid: ProgramId) => {
    setEditProgramId(pid);
    const loaded = await fetchProgramBundleOnce(pid, true);
    setBundleDraft(loaded);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = typeof reader.result === 'string' ? reader.result : '';
      setJsonInput(txt);
      setPreview(validateImportJson(txt));
      setStatusMsg(null);
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.errors.length > 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      if (preview.programBundle) {
        await adminSaveProgramBundle(preview.programBundle);
      }
      for (const r of preview.recipes) {
        await adminSaveAppRecipe(r);
      }
      await onContentChanged();
      setStatusMsg(
        `Import réussi : ${preview.programBundle ? `programme ${preview.programBundle.programId}` : ''} ${preview.recipes.length} recette(s) publiée(s).`
      );
      setPreview(null);
      setJsonInput('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Erreur lors de l’import Firestore.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProgramDraft = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await adminSaveProgramBundle(bundleDraft);
      await onContentChanged();
      setStatusMsg(`Programme ${bundleDraft.title} publié dans Firestore.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateQuickRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRecipeTitle.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const slug = newRecipeTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const id = `custom-${slug || Date.now()}`;
      const ingredients = newRecipeIngText
        .split('\n')
        .map((line) => line.split(',').map((s) => s.trim()))
        .filter((parts) => parts[0])
        .map((parts) => ({
          name: parts[0],
          qty: Number(parts[1]) || 1,
          unit: parts[2] || 'portion',
          aisle: (parts[3] as Recipe['ingredients'][0]['aisle']) || 'Fruits & Légumes',
        }));

      const steps = newRecipeStepText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((instruction) => ({ instruction }));

      const newRec: Recipe = {
        id,
        title: newRecipeTitle.trim(),
        category: newRecipeCat,
        durationMin: Math.max(1, newRecipeDuration),
        servings: 1,
        vegetarian: newRecipeVeg,
        express: newRecipeDuration <= 12,
        noCook: newRecipeNoCook,
        accentColor: '#1B6849',
        description: newRecipeDesc.trim() || 'Recette ajoutée depuis l’espace Shapelift.',
        ingredients:
          ingredients.length > 0
            ? ingredients
            : [{ name: 'Ingrédient principal', qty: 1, unit: 'portion', aisle: 'Fruits & Légumes' }],
        steps: steps.length > 0 ? steps : [{ instruction: 'Préparer avec soin et déguster.' }],
      };

      await adminSaveAppRecipe(newRec);
      await onContentChanged();
      setNewRecipeTitle('');
      setNewRecipeDesc('');
      setStatusMsg(`Recette « ${newRec.title} » enregistrée dans Firestore.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Erreur lors de l’ajout.');
    } finally {
      setBusy(false);
    }
  };

  const sampleJsonTemplate = useMemo(
    () =>
      JSON.stringify(
        {
          recipes: [
            {
              id: 'tisane-fleur-lavande',
              title: 'Infusion lavande & miel doux',
              category: 'Tisanes',
              durationMin: 6,
              servings: 1,
              vegetarian: true,
              express: true,
              noCook: false,
              description: 'Idéale pour préparer une soirée apaisée.',
              ingredients: [
                { name: 'Fleurs de lavande bio', qty: 1, unit: 'c. à café', aisle: 'Herbes, Épices & Boissons' },
              ],
              steps: [{ instruction: 'Laisser infuser 5 minutes dans 250 ml d’eau frémissante.', timerSec: 300 }],
            },
          ],
        },
        null,
        2
      ),
    []
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['import', 'Import JSON & Aperçu'],
            ['program', 'Programmes, Jours, Semaines & Messages'],
            ['recipes', `Recettes (${recipes.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium transition-colors ${
              subTab === id
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'bg-[#E4F0E4]/70 dark:bg-[#061810]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 py-3 text-xs font-medium">
          {statusMsg}
        </div>
      )}

      {subTab === 'import' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white/80 dark:bg-[#061810]/70 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                <FileUp className="w-4 h-4" />
                <span>Charger un fichier .json</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setJsonInput(sampleJsonTemplate);
                  setPreview(validateImportJson(sampleJsonTemplate));
                }}
                className="min-h-[38px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-3 text-xs font-medium"
              >
                Charger un modèle JSON
              </button>
            </div>

            <textarea
              rows={8}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder="Colle ici un JSON de recettes ou de programme…"
              className="w-full rounded-2xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3 font-mono text-xs"
            />

            <button
              type="button"
              disabled={!jsonInput.trim()}
              onClick={() => setPreview(validateImportJson(jsonInput))}
              className="min-h-[42px] rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-45"
            >
              <Eye className="w-4 h-4" />
              <span>Analyser et prévisualiser avant import</span>
            </button>
          </div>

          {/* Preview & Validation Errors Report */}
          {preview && (
            <div className="rounded-2xl bg-white/90 dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-4 space-y-3">
              {preview.errors.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#B3431D] dark:text-[#FFB79D]">
                    <AlertTriangle className="w-4 h-4" />
                    <span>{preview.errors.length} erreur(s) détectée(s) — import bloqué :</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs text-[#B3431D] dark:text-[#FFB79D] space-y-1">
                    {preview.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1B6849] dark:text-[#E4F0E4]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Aperçu validé — prêt à publier dans Firestore</span>
                  </div>

                  {preview.programBundle && (
                    <div className="rounded-xl bg-[#E4F0E4]/55 dark:bg-[#0C291C] p-3 text-xs space-y-1">
                      <div className="font-semibold">
                        Programme : {preview.programBundle.title} ({preview.programBundle.programId})
                      </div>
                      <div>
                        {preview.programBundle.days.length} jour(s) ·{' '}
                        {preview.programBundle.weeks?.length || 0} semaine(s) ·{' '}
                        {preview.programBundle.dailyMessages.length} message(s) du jour
                      </div>
                    </div>
                  )}

                  {preview.recipes.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold">
                        {preview.recipes.length} recette(s) détectée(s) :
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {preview.recipes.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] px-3 py-2 text-xs flex items-center justify-between"
                          >
                            <span className="font-medium">{r.title}</span>
                            <span className="opacity-70">
                              {r.category} · {r.durationMin} min
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmImport}
                    className="min-h-[44px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-semibold"
                  >
                    {busy ? 'Publication…' : 'Confirmer et publier ce contenu'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {subTab === 'program' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['objectif-forme-30', 'minceur-maison-90'] as ProgramId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => void loadBundleForEdit(pid)}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-medium border ${
                  editProgramId === pid
                    ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                    : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                }`}
              >
                {DEMO_PROGRAMS[pid].title}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white/80 dark:bg-[#061810]/70 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs space-y-1">
                <span className="font-medium">Titre du programme</span>
                <input
                  type="text"
                  value={bundleDraft.title}
                  onChange={(e) => setBundleDraft({ ...bundleDraft, title: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-3 text-xs"
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="font-medium">Sous-titre</span>
                <input
                  type="text"
                  value={bundleDraft.subtitle}
                  onChange={(e) => setBundleDraft({ ...bundleDraft, subtitle: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-3 text-xs"
                />
              </label>
            </div>

            {/* Daily Messages Editor */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Messages quotidiens (1 par ligne)</div>
              <textarea
                rows={4}
                value={bundleDraft.dailyMessages.join('\n')}
                onChange={(e) =>
                  setBundleDraft({
                    ...bundleDraft,
                    dailyMessages: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                  })
                }
                className="w-full rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 p-3 text-xs"
              />
            </div>

            {/* Days Summary & Quick Edit */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Jours du programme ({bundleDraft.days.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setBundleDraft({
                      ...bundleDraft,
                      days: [
                        ...bundleDraft.days,
                        {
                          day: bundleDraft.days.length + 1,
                          title: `Jour ${bundleDraft.days.length + 1}`,
                          sessionTitle: 'Marche douce ou mobilité',
                          durationMin: 12,
                          intensity: 'douce',
                          nutritionFocus: 'Une assiette colorée à ton rythme.',
                          hydrationTip: 'Bois selon ta soif.',
                          mindfulnessTip: 'Respire 2 minutes.',
                        },
                      ],
                    })
                  }
                  className="min-h-[34px] rounded-lg bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-3 text-xs font-medium inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter un jour</span>
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {bundleDraft.days.map((d, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/10 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <span className="sm:col-span-2 text-xs font-semibold tabular-nums">
                      Jour {d.day}
                    </span>
                    <input
                      type="text"
                      value={d.title}
                      onChange={(e) => {
                        const nextDays = [...bundleDraft.days];
                        nextDays[idx] = { ...d, title: e.target.value };
                        setBundleDraft({ ...bundleDraft, days: nextDays });
                      }}
                      className="sm:col-span-5 min-h-[36px] rounded-lg bg-white dark:bg-[#061810] border border-[#07452C]/15 px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={d.sessionTitle}
                      onChange={(e) => {
                        const nextDays = [...bundleDraft.days];
                        nextDays[idx] = { ...d, sessionTitle: e.target.value };
                        setBundleDraft({ ...bundleDraft, days: nextDays });
                      }}
                      className="sm:col-span-5 min-h-[36px] rounded-lg bg-white dark:bg-[#061810] border border-[#07452C]/15 px-2.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Weeks Editor if applicable */}
            {bundleDraft.weeks && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Semaines ({bundleDraft.weeks.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBundleDraft({
                        ...bundleDraft,
                        weeks: [
                          ...(bundleDraft.weeks || []),
                          {
                            week: (bundleDraft.weeks?.length || 0) + 1,
                            title: `Semaine ${(bundleDraft.weeks?.length || 0) + 1} — Nouvel élan`,
                            intention: 'Poursuivre avec régularité douce.',
                            focusPillars: ['Repas calme', 'Marche 10 min', 'Sommeil régulier'],
                          },
                        ],
                      })
                    }
                    className="min-h-[34px] rounded-lg bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-3 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter une semaine</span>
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-2">
                  {bundleDraft.weeks.map((w, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/10 p-3 space-y-1.5"
                    >
                      <input
                        type="text"
                        value={w.title}
                        onChange={(e) => {
                          const nextWeeks = [...(bundleDraft.weeks || [])];
                          nextWeeks[idx] = { ...w, title: e.target.value };
                          setBundleDraft({ ...bundleDraft, weeks: nextWeeks });
                        }}
                        className="w-full min-h-[36px] rounded-lg bg-white dark:bg-[#061810] border border-[#07452C]/15 px-2.5 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={w.intention}
                        onChange={(e) => {
                          const nextWeeks = [...(bundleDraft.weeks || [])];
                          nextWeeks[idx] = { ...w, intention: e.target.value };
                          setBundleDraft({ ...bundleDraft, weeks: nextWeeks });
                        }}
                        className="w-full min-h-[34px] rounded-lg bg-white dark:bg-[#061810] border border-[#07452C]/15 px-2.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleSaveProgramDraft}
              className="min-h-[44px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-semibold inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer et publier le programme</span>
            </button>
          </div>
        </div>
      )}

      {subTab === 'recipes' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateQuickRecipe}
            className="rounded-2xl bg-white/80 dark:bg-[#061810]/70 border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-4 space-y-3"
          >
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#E8774E]" />
              <span>Ajouter ou mettre à jour une recette Firestore</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={newRecipeTitle}
                onChange={(e) => setNewRecipeTitle(e.target.value)}
                placeholder="Titre de la recette"
                className="sm:col-span-2 min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-3 text-xs"
              />
              <select
                value={newRecipeCat}
                onChange={(e) => setNewRecipeCat(e.target.value as RecipeCategory)}
                className="min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-3 text-xs"
              >
                {VALID_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <span>Durée (min) :</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={newRecipeDuration}
                  onChange={(e) => setNewRecipeDuration(Number(e.target.value) || 10)}
                  className="w-16 min-h-[34px] rounded-lg bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-2 tabular-nums"
                />
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={newRecipeVeg}
                  onChange={(e) => setNewRecipeVeg(e.target.checked)}
                />
                <span>Végétarienne</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={newRecipeNoCook}
                  onChange={(e) => setNewRecipeNoCook(e.target.checked)}
                />
                <span>Sans cuisson</span>
              </label>
            </div>

            <input
              type="text"
              value={newRecipeDesc}
              onChange={(e) => setNewRecipeDesc(e.target.value)}
              placeholder="Description courte bienveillante…"
              className="w-full min-h-[38px] rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 px-3 text-xs"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <textarea
                rows={3}
                value={newRecipeIngText}
                onChange={(e) => setNewRecipeIngText(e.target.value)}
                placeholder="Ingrédients (Nom, Qté, Unité, Rayon)"
                className="rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 p-2.5 text-xs"
              />
              <textarea
                rows={3}
                value={newRecipeStepText}
                onChange={(e) => setNewRecipeStepText(e.target.value)}
                placeholder="Étapes (une par ligne)"
                className="rounded-xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 p-2.5 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Publier cette recette</span>
            </button>
          </form>

          <div className="max-h-56 overflow-y-auto divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 bg-white/70 dark:bg-[#061810]/60">
            {recipes.map((r) => (
              <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold truncate block">{r.title}</span>
                  <span className="opacity-65">
                    {r.category} · {r.durationMin} min
                  </span>
                </div>
                {r.id.startsWith('custom-') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteAppRecipe(r.id);
                      await onContentChanged();
                    }}
                    className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#B3431D]"
                    title="Supprimer cette recette personnalisée"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
