import { User } from 'firebase/auth';
import { FoodFamilyTag, FoodLogEntry, MealPhotoAnalysis } from '../types/app';

export const MEAL_THUMB_REGEX = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_THUMB_LENGTH = 30000;
const MAX_RAW_FILE_BYTES = 12 * 1024 * 1024;
const ALLOWED_INPUT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/jpg']);

export interface FoodFamilyMeta {
  id: FoodFamilyTag;
  label: string;
  shortLabel: string;
  hint: string;
}

export const FOOD_FAMILY_META: FoodFamilyMeta[] = [
  {
    id: 'legumes',
    label: 'Légumes & fibres',
    shortLabel: 'Légumes',
    hint: 'Crudités, légumes cuits, fruits, gombo, épinards…',
  },
  {
    id: 'proteines',
    label: 'Protéines',
    shortLabel: 'Protéines',
    hint: 'Poisson, volaille, œufs, niébé, lentilles, tofu, yaourt…',
  },
  {
    id: 'feculents',
    label: 'Féculents',
    shortLabel: 'Féculents',
    hint: 'Riz, patate douce, attiéké, mil, pain complet, quinoa…',
  },
  {
    id: 'bonnes-graisses',
    label: 'Bonnes graisses',
    shortLabel: 'Bonnes graisses',
    hint: 'Huile d’olive, avocat, arachide modérée, graines…',
  },
  {
    id: 'hydratation',
    label: 'Hydratation',
    shortLabel: 'Hydratation',
    hint: 'Eau, tisane, infusion, bissap peu sucré…',
  },
];

export function isSafeMealThumb(value: string | undefined | null): value is string {
  return typeof value === 'string' && value.length <= 32000 && MEAL_THUMB_REGEX.test(value);
}

export function isSafeMealPreview(value: string | undefined | null): value is string {
  return typeof value === 'string' && value.length <= 4_000_000 && MEAL_THUMB_REGEX.test(value);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire cette image.'));
    };
    img.src = objectUrl;
  });
}

function renderResizedJpeg(img: HTMLImageElement, maxDim: number, quality: number): string {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(1, srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Traitement image indisponible sur cet appareil.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressMealImage(file: File): Promise<{
  mimeType: 'image/jpeg';
  base64: string;
  previewDataUrl: string;
  photoThumb?: string;
}> {
  if (!file) {
    throw new Error('Aucune image sélectionnée.');
  }
  if (file.type && !ALLOWED_INPUT_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Format non supporté. Utilise une photo JPG, PNG ou WebP.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image trop volumineuse (12 Mo maximum).');
  }

  const img = await loadImageElement(file);
  const analysisDataUrl = renderResizedJpeg(img, 1024, 0.78);
  const commaIdx = analysisDataUrl.indexOf(',');
  if (commaIdx <= 0) {
    throw new Error('Impossible de préparer la photo pour analyse.');
  }
  const base64 = analysisDataUrl.slice(commaIdx + 1);

  let thumb = renderResizedJpeg(img, 240, 0.6);
  if (thumb.length > MAX_THUMB_LENGTH) {
    thumb = renderResizedJpeg(img, 180, 0.45);
  }
  const photoThumb = isSafeMealThumb(thumb) && thumb.length <= MAX_THUMB_LENGTH ? thumb : undefined;

  return {
    mimeType: 'image/jpeg',
    base64,
    previewDataUrl: analysisDataUrl,
    photoThumb,
  };
}

export interface AnalyzeMealPhotoResult {
  ok: boolean;
  analysis?: MealPhotoAnalysis;
  photoThumb?: string;
  previewDataUrl?: string;
  remaining?: number;
  limit?: number;
  notFood?: boolean;
  error?: string;
}

export async function analyzeMealPhoto(
  user: User,
  file: File,
  context: {
    diet?: string;
    allergies?: string[];
    gentleMode?: boolean;
  }
): Promise<AnalyzeMealPhotoResult> {
  let prepared: Awaited<ReturnType<typeof compressMealImage>>;
  try {
    prepared = await compressMealImage(file);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Impossible de préparer cette photo.',
    };
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/meals/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        mimeType: prepared.mimeType,
        imageBase64: prepared.base64,
        context: {
          diet: context.diet || 'tout',
          allergies: Array.isArray(context.allergies) ? context.allergies.slice(0, 12) : [],
          gentleMode: Boolean(context.gentleMode),
        },
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      notFood?: boolean;
      analysis?: MealPhotoAnalysis;
      remaining?: number;
      limit?: number;
      error?: string;
    };

    if (!res.ok || !data.ok) {
      return {
        ok: false,
        notFood: Boolean(data.notFood),
        previewDataUrl: prepared.previewDataUrl,
        remaining: data.remaining,
        limit: data.limit,
        error:
          data.error ||
          'L’analyse photo est momentanément indisponible. Tu peux quand même noter ton repas manuellement.',
      };
    }

    return {
      ok: true,
      analysis: data.analysis,
      photoThumb: prepared.photoThumb,
      previewDataUrl: prepared.previewDataUrl,
      remaining: data.remaining,
      limit: data.limit,
    };
  } catch {
    return {
      ok: false,
      previewDataUrl: prepared.previewDataUrl,
      error:
        'Impossible de joindre le service d’analyse photo. Vérifie ta connexion ou remplis le repas manuellement.',
    };
  }
}

function getLocalDateKeyOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() - offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface WeeklyFoodSummary {
  totalLast7: number;
  photoCountLast7: number;
  countsByFamily: Record<FoodFamilyTag, number>;
  maxCount: number;
  latestAiTip: string | null;
  latestAiTitle: string | null;
  topFamily: FoodFamilyMeta | null;
  leastFamily: FoodFamilyMeta | null;
}

export function computeWeeklyFoodSummary(foodLogs: FoodLogEntry[]): WeeklyFoodSummary {
  const validKeys = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    validKeys.add(getLocalDateKeyOffset(i));
  }

  const countsByFamily: Record<FoodFamilyTag, number> = {
    legumes: 0,
    proteines: 0,
    feculents: 0,
    'bonnes-graisses': 0,
    hydratation: 0,
  };

  let totalLast7 = 0;
  let photoCountLast7 = 0;
  let latestAiTip: string | null = null;
  let latestAiTitle: string | null = null;

  for (const entry of foodLogs) {
    if (!validKeys.has(entry.dateKey)) continue;
    totalLast7 += 1;
    if (entry.analyzedByAi) photoCountLast7 += 1;
    if (!latestAiTip && entry.aiTip) {
      latestAiTip = entry.aiTip;
      latestAiTitle = entry.title;
    }
    for (const fam of entry.families || []) {
      if (fam in countsByFamily) {
        countsByFamily[fam] += 1;
      }
    }
  }

  const values = Object.values(countsByFamily);
  const maxCount = Math.max(1, ...values);

  let topFamily: FoodFamilyMeta | null = null;
  let leastFamily: FoodFamilyMeta | null = null;
  if (totalLast7 > 0) {
    const sorted = [...FOOD_FAMILY_META].sort(
      (a, b) => countsByFamily[b.id] - countsByFamily[a.id]
    );
    if (countsByFamily[sorted[0].id] > 0) {
      topFamily = sorted[0];
    }
    leastFamily = sorted[sorted.length - 1];
  }

  return {
    totalLast7,
    photoCountLast7,
    countsByFamily,
    maxCount,
    latestAiTip,
    latestAiTitle,
    topFamily,
    leastFamily,
  };
}

export function summarizeRecentMealsForCoach(foodLogs: FoodLogEntry[]): string {
  if (!Array.isArray(foodLogs) || foodLogs.length === 0) return '';
  const summary = computeWeeklyFoodSummary(foodLogs);
  const validKeys = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    validKeys.add(getLocalDateKeyOffset(i));
  }

  const recent = foodLogs.filter((e) => validKeys.has(e.dateKey)).slice(0, 6);
  if (recent.length === 0) return '';

  const mealLines = recent.map((m) => {
    const fams = (m.families || [])
      .map((id) => FOOD_FAMILY_META.find((f) => f.id === id)?.shortLabel || '')
      .filter(Boolean)
      .join('/');
    const cleanTitle = m.title.replace(/[\r\n]+/g, ' ').slice(0, 48);
    return `${m.dateKey.slice(5)} ${m.mealType}: ${cleanTitle}${fams ? ` (${fams})` : ''}`;
  });

  const famTotals = FOOD_FAMILY_META.map(
    (f) => `${f.shortLabel}:${summary.countsByFamily[f.id]}`
  ).join(', ');

  return `${summary.totalLast7} repas sur 7 j (${summary.photoCountLast7} par photo). Familles: ${famTotals}. Derniers: ${mealLines.join(' ; ')}.`.slice(
    0,
    580
  );
}
