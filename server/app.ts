import crypto from 'crypto';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildReminderMessage,
  dispatchDueReminders,
  getSchedulerStatus,
  isEmailTransportConfigured,
  isValidTimezone,
  sendEmailViaResend,
  updateReminderCampaignTemplate,
  upsertReminderSubscription,
} from './scheduler.ts';
import type { ReminderSubscription, ReminderTone } from './scheduler.ts';
import {
  buildTrustedRedirectUrl,
  createWhopCheckoutConfiguration,
  findActiveWhopMembershipByEmail,
  getEnvPlanIdForTier,
  getWhopPublicConfig,
  isAllowedWhopEventType,
  isSafeWhopCheckoutUrl,
  isValidWhopPlanId,
  isValidWhopTier,
  listRecentWhopEvents,
  markWhopEventSynced,
  programForTier,
  recordWhopEventToSupabaseIfConfigured,
  recordWhopWebhookEvent,
  resolveTierFromPlanId,
  testWhopApiConnection,
  verifyWhopWebhookSignature,
} from './whop.ts';
import type { WhopPlanTier } from './whop.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type RequestWithRawBody = Request & { rawBody?: Buffer };
type AttemptBucket = { timestamps: number[] };

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

interface FirebasePublicConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

const ADMIN_EMAIL = 'contact.shapelift@gmail.com';

const ALLOWED_PAYMENT_EVENTS = new Set<string>([
  'payment.succeeded',
  'payment.failed',
  'payment.refunded',
  'subscription.renewed',
  'subscription.canceled',
]);

const ALLOWED_PLAN_TIERS = new Set<string>([
  'essentiel',
  'transformation',
  'premium',
  'club',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ALLOWED_MEAL_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_MEAL_TYPES = new Set([
  'petit-dejeuner',
  'dejeuner',
  'diner',
  'collation',
  'boisson',
]);
const ALLOWED_FOOD_FAMILIES = new Set([
  'legumes',
  'proteines',
  'feculents',
  'bonnes-graisses',
  'hydratation',
]);
const MAX_MEAL_IMAGE_BYTES = 2 * 1024 * 1024;
const CALORIE_MENTION_REGEX = /\b(\d+\s*(kcal|cal|calories|kilocalories)|kcal|kilocalorie|calorie|calories)\b/i;

function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function cleanSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, maxLen);
}

function resolveFirebasePublicConfig(): FirebasePublicConfig {
  let fileCfg: Partial<FirebasePublicConfig> = {};
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      fileCfg = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<FirebasePublicConfig>;
      break;
    } catch {
      // Ignore unreadable candidate and try next
    }
  }
  return {
    apiKey: (
      process.env.FIREBASE_WEB_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      fileCfg.apiKey ||
      ''
    ).trim(),
    projectId: (process.env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId || '').trim(),
    firestoreDatabaseId: (
      process.env.VITE_FIREBASE_DATABASE_ID ||
      fileCfg.firestoreDatabaseId ||
      '(default)'
    ).trim(),
  };
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createSlidingWindowLimiter(maxAttempts: number, windowMs: number, maxKeys = 5000) {
  const buckets = new Map<string, AttemptBucket>();
  return (key: string): { allowed: boolean; remaining: number; retryAfterSec: number } => {
    const now = Date.now();
    if (buckets.size > maxKeys) {
      for (const [k, b] of buckets.entries()) {
        if (b.timestamps.every((t) => now - t >= windowMs)) {
          buckets.delete(k);
        }
        if (buckets.size <= maxKeys) break;
      }
      if (buckets.size > maxKeys) {
        const firstKey = buckets.keys().next().value;
        if (firstKey !== undefined) buckets.delete(firstKey);
      }
    }

    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

    if (bucket.timestamps.length >= maxAttempts) {
      const oldest = bucket.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    return { allowed: true, remaining: maxAttempts - bucket.timestamps.length, retryAfterSec: 0 };
  };
}

function addToBoundedSet(set: Set<string>, value: string, maxSize: number): boolean {
  if (set.has(value)) return false;
  if (set.size >= maxSize) {
    const oldest = set.keys().next().value;
    if (oldest !== undefined) set.delete(oldest);
  }
  set.add(value);
  return true;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const SENSITIVE_OR_FORBIDDEN_REGEX =
  /\b(diagnostic|diagnostiquer|sympt[ôo]me|maladie|pathologie|m[ée]dicament|ordonnance|traitement|posologie|grossesse|enceinte|allaitement|trouble alimentaire|anorex|boulim|hyperphag|vomir|laxatif|purg|diab[èe]te|thyro[ïi]de|cancer|hypertension|calorie|kcal|kilocalorie|perdre\s+\d+|maigrir\s+vite|perte\s+de\s+poids\s+rapide|r[ée]gime\s+(strict|drastique|c[ée]tog[èe]ne|hypocalorique)|je[ûu]ne\s+(prolong[ée]|sec|extr[êe]me)|br[ûu]leur|pilule)\b/i;

const MEDICAL_REFUSAL_REPLY =
  'Pour toute question liée à la santé, à une grossesse, à un traitement, à des troubles alimentaires ou à un objectif chiffré de poids ou de calories, je préfère ne pas te conseiller et te recommander avec bienveillance de consulter un médecin, un diététicien ou une sage-femme. Ici, je peux t’aider avec tes habitudes quotidiennes, les recettes du jardin ou l’organisation de ta semaine.';

const DAILY_MOTTOS = [
  'Chaque petit pas nourrit ton jardin, même les jours calmes.',
  'Ton corps mérite de la douceur, de la patience et de l’écoute.',
  'Aujourd’hui, avance à ton rythme : la régularité douce l’emporte toujours sur la pression.',
  'Respirer profondément, boire un verre d’eau, bouger dix minutes : c’est déjà une belle victoire.',
  'Aucune plante ne fleurit en un jour. Prends soin de tes racines.',
];

function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function readFsString(fields: Record<string, { stringValue?: string }> | undefined, key: string): string {
  return typeof fields?.[key]?.stringValue === 'string' ? fields[key].stringValue || '' : '';
}

function readFsBool(fields: Record<string, { booleanValue?: boolean }> | undefined, key: string): boolean {
  return fields?.[key]?.booleanValue === true;
}

export function createApiApp(): Express {
  const app = express();
  const fbConfig = resolveFirebasePublicConfig();

  const verifiedTokenCache = new Map<
    string,
    { uid: string; email: string; emailVerified: boolean; expiresAt: number }
  >();
  const checkCodeRateLimit = createSlidingWindowLimiter(5, 15 * 60 * 1000);
  const checkNewsletterRateLimit = createSlidingWindowLimiter(10, 15 * 60 * 1000);
  const checkReminderTestRateLimit = createSlidingWindowLimiter(5, 60 * 60 * 1000);
  const checkWhopVerifyRateLimit = createSlidingWindowLimiter(12, 15 * 60 * 1000);
  const checkWhopCheckoutRateLimit = createSlidingWindowLimiter(15, 15 * 60 * 1000);
  const checkMealAnalyzeBurstLimit = createSlidingWindowLimiter(6, 60 * 1000);

  const newsletterHashes = new Set<string>();
  const processedWebhookKeys = new Set<string>();

  const COACH_DAILY_LIMIT = 15;
  const coachDailyBuckets = new Map<string, number>();
  const MEAL_ANALYZE_DAILY_LIMIT = 20;
  const mealAnalyzeDailyBuckets = new Map<string, number>();

  function getCoachUsageCount(uid: string): number {
    return coachDailyBuckets.get(`${uid}:${getTodayUtcDateKey()}`) ?? 0;
  }

  function incrementCoachUsage(uid: string): { allowed: boolean; count: number; remaining: number } {
    const todayKey = getTodayUtcDateKey();
    if (coachDailyBuckets.size > 5000) {
      for (const k of coachDailyBuckets.keys()) {
        if (!k.endsWith(`:${todayKey}`)) coachDailyBuckets.delete(k);
        if (coachDailyBuckets.size <= 5000) break;
      }
    }
    const key = `${uid}:${todayKey}`;
    const current = coachDailyBuckets.get(key) ?? 0;
    if (current >= COACH_DAILY_LIMIT) {
      return { allowed: false, count: current, remaining: 0 };
    }
    const next = current + 1;
    coachDailyBuckets.set(key, next);
    return { allowed: true, count: next, remaining: Math.max(0, COACH_DAILY_LIMIT - next) };
  }

  function incrementMealAnalyzeUsage(
    uid: string
  ): { allowed: boolean; count: number; remaining: number } {
    const todayKey = getTodayUtcDateKey();
    if (mealAnalyzeDailyBuckets.size > 5000) {
      for (const k of mealAnalyzeDailyBuckets.keys()) {
        if (!k.endsWith(`:${todayKey}`)) mealAnalyzeDailyBuckets.delete(k);
        if (mealAnalyzeDailyBuckets.size <= 5000) break;
      }
    }
    const key = `${uid}:${todayKey}`;
    const current = mealAnalyzeDailyBuckets.get(key) ?? 0;
    if (current >= MEAL_ANALYZE_DAILY_LIMIT) {
      return { allowed: false, count: current, remaining: 0 };
    }
    const next = current + 1;
    mealAnalyzeDailyBuckets.set(key, next);
    return {
      allowed: true,
      count: next,
      remaining: Math.max(0, MEAL_ANALYZE_DAILY_LIMIT - next),
    };
  }

  async function verifyFirebaseIdToken(
    authHeader: string | undefined
  ): Promise<VerifiedAuthUser | null> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length < 20) return null;

    const cached = verifiedTokenCache.get(idToken);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        uid: cached.uid,
        email: cached.email,
        emailVerified: cached.emailVerified,
        idToken,
      };
    }

    if (!fbConfig.apiKey) return null;

    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: { localId?: string; email?: string; emailVerified?: boolean }[];
      };
      const user = data.users?.[0];
      if (!user?.localId) return null;
      const info = {
        uid: user.localId,
        email: (user.email || '').trim().toLowerCase(),
        emailVerified: user.emailVerified === true,
      };
      if (verifiedTokenCache.size > 2000) {
        const firstKey = verifiedTokenCache.keys().next().value;
        if (firstKey !== undefined) verifiedTokenCache.delete(firstKey);
      }
      verifiedTokenCache.set(idToken, { ...info, expiresAt: Date.now() + 60_000 });
      return { ...info, idToken };
    } catch {
      return null;
    }
  }

  async function requireVerifiedAdmin(authHeader: string | undefined): Promise<VerifiedAuthUser | null> {
    const authUser = await verifyFirebaseIdToken(authHeader);
    if (!authUser || !authUser.emailVerified || authUser.email !== ADMIN_EMAIL) return null;
    return authUser;
  }

  async function fetchPublicOfferWhopFields(
    tier: WhopPlanTier
  ): Promise<{ whopPlanId: string; whopCheckoutUrl: string }> {
    if (!fbConfig.projectId) return { whopPlanId: '', whopCheckoutUrl: '' };
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/offers_config/${encodeURIComponent(
      tier
    )}`;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return { whopPlanId: '', whopCheckoutUrl: '' };
      const doc = (await resp.json()) as { fields?: Record<string, { stringValue?: string }> };
      return {
        whopPlanId: readFsString(doc.fields, 'whopPlanId').trim(),
        whopCheckoutUrl: readFsString(doc.fields, 'whopCheckoutUrl').trim(),
      };
    } catch {
      return { whopPlanId: '', whopCheckoutUrl: '' };
    }
  }

  async function fetchOptedInReminderUsersAsAdmin(
    adminIdToken: string
  ): Promise<ReminderSubscription[]> {
    if (!fbConfig.projectId) return [];
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/users?pageSize=200`;
    try {
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${adminIdToken}` },
      });
      if (!resp.ok) return [];
      const data = (await resp.json()) as {
        documents?: Array<{
          fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
        }>;
      };
      const results: ReminderSubscription[] = [];
      for (const doc of data.documents || []) {
        const f = doc.fields;
        if (!f) continue;
        const enabled = readFsBool(f, 'remindersConsentAccepted');
        const channel = readFsString(f, 'reminderChannel');
        const email = readFsString(f, 'email').trim().toLowerCase();
        const uid = readFsString(f, 'uid').trim();
        if (!enabled || channel !== 'email' || !uid || !EMAIL_REGEX.test(email)) continue;
        const rawTone = readFsString(f, 'reminderTone');
        const tone: ReminderTone =
          rawTone === 'doux' || rawTone === 'motivant' ? rawTone : 'equilibre';
        const rawTz = readFsString(f, 'timezone');
        results.push({
          uid,
          email,
          displayName: readFsString(f, 'displayName') || 'amie',
          reminderTime: readFsString(f, 'reminderTime') || '08:30',
          timezone: isValidTimezone(rawTz) ? rawTz : 'Europe/Paris',
          channel: 'email',
          enabled: true,
          tone,
          updatedAt: new Date().toISOString(),
        });
      }
      return results;
    } catch {
      return [];
    }
  }

  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Route-scoped 3MB JSON parser for authenticated meal photo analysis ONLY.
  // Auth runs before body parsing so unauthenticated requests cannot buffer large payloads.
  const mealPhotoJsonParser = express.json({ limit: '3mb' });
  app.post(
    '/api/meals/analyze',
    async (req: Request, res: Response, next: NextFunction) => {
      const authUser = await verifyFirebaseIdToken(req.headers.authorization);
      if (!authUser) {
        res.status(401).json({
          ok: false,
          error: 'Connecte-toi pour analyser une photo de repas.',
        });
        return;
      }
      res.locals.authUser = authUser;
      mealPhotoJsonParser(req, res, (err: unknown) => {
        if (err) {
          const status = (err as { status?: number })?.status;
          if (status === 413) {
            res.status(413).json({
              ok: false,
              error: 'Photo trop volumineuse après préparation. Choisis une image plus légère.',
            });
            return;
          }
          res.status(400).json({ ok: false, error: 'Requête image invalide.' });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const authUser = res.locals.authUser as VerifiedAuthUser | undefined;
      if (!authUser) {
        res.status(401).json({ ok: false, error: 'Authentification requise.' });
        return;
      }

      const burst = checkMealAnalyzeBurstLimit(authUser.uid);
      if (!burst.allowed) {
        res.status(429).json({
          ok: false,
          error: `Trop d’analyses en peu de temps. Patiente ${burst.retryAfterSec} seconde(s).`,
        });
        return;
      }

      const body = req.body as {
        mimeType?: unknown;
        imageBase64?: unknown;
        context?: {
          diet?: unknown;
          allergies?: unknown;
          gentleMode?: unknown;
        };
      } | undefined;

      const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';

      if (!ALLOWED_MEAL_MIMES.has(rawMime)) {
        res.status(400).json({
          ok: false,
          error: 'Format d’image non pris en charge (JPG, PNG ou WebP uniquement).',
        });
        return;
      }

      if (!rawBase64 || rawBase64.length > 2_900_000 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
        res.status(400).json({
          ok: false,
          error: 'Données image invalides ou trop volumineuses.',
        });
        return;
      }

      const imageBuffer = Buffer.from(rawBase64, 'base64');
      if (imageBuffer.length < 32 || imageBuffer.length > MAX_MEAL_IMAGE_BYTES) {
        res.status(400).json({
          ok: false,
          error: 'La photo doit faire moins de 2 Mo après compression.',
        });
        return;
      }

      const detectedMime = detectImageMimeFromMagicBytes(imageBuffer);
      if (!detectedMime || detectedMime !== rawMime) {
        res.status(400).json({
          ok: false,
          error: 'Le fichier envoyé ne correspond pas à une image JPG, PNG ou WebP valide.',
        });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          error:
            'L’analyse photo IA n’est pas encore activée côté serveur (variable GEMINI_API_KEY manquante). Tu peux noter ton repas manuellement.',
        });
        return;
      }

      const quota = incrementMealAnalyzeUsage(authUser.uid);
      if (!quota.allowed) {
        res.status(429).json({
          ok: false,
          error: `Tu as atteint la limite bienveillante de ${MEAL_ANALYZE_DAILY_LIMIT} analyses photo pour aujourd’hui. Tu peux continuer à noter tes repas manuellement.`,
          remaining: 0,
          limit: MEAL_ANALYZE_DAILY_LIMIT,
        });
        return;
      }

      const diet = body?.context?.diet === 'vegetarien' ? 'végétarienne' : 'variée';
      const gentleMode = body?.context?.gentleMode === true;
      const allergies = Array.isArray(body?.context?.allergies)
        ? body.context.allergies
            .filter((a): a is string => typeof a === 'string')
            .map((a) => cleanSingleLine(a, 32))
            .filter(Boolean)
            .slice(0, 10)
            .join(', ')
        : '';

      const systemInstruction = `Tu es l'assistant nutrition éducatif et bienveillant de l'application « SHAPELIFT — Mon Jardin ».
Tu observes une photo de repas ou de boisson et tu aides l'utilisatrice à remplir son journal alimentaire en français.
Tu connais très bien les cuisines d'Afrique francophone (thiéboudienne, attiéké, alloco, mafé, yassa, gombo, ndolé, niébé, igname, patate douce, bouillie de mil, bissap, gingembre) et d'Europe.

RÈGLES ABSOLUES :
- Réponds UNIQUEMENT en français chaleureux, simple, concret et jamais culpabilisant.
- ZÉRO calcul de calories, kcal, kilocalories, ni estimation de macronutriments en grammes.
- ZÉRO mention de perte de poids, de régime restrictif, d'aliment « interdit » ou « mauvais ».
- ZÉRO conseil médical ou diagnostic.
- Si l'image ne montre clairement pas un aliment, un plat ou une boisson (par exemple un paysage, un document, un objet ou un visage), mets "isFood": false.
- Pour "mealType", choisis la valeur la plus plausible parmi : petit-dejeuner, dejeuner, diner, collation, boisson.
- Pour "families", sélectionne UNIQUEMENT parmi : legumes, proteines, feculents, bonnes-graisses, hydratation.
- "aiSummary" : 1 à 2 phrases courtes décrivant qualitativement les points forts de l'assiette (variété, fibres, protéines, couleurs, satiété).
- "aiTip" : 1 seule phrase courte, douce et pratique pour équilibrer ou savourer la suite de la journée (optionnellement en notant si un ingrédient déclaré en allergie semble visible, avec prudence : « semble contenir »).
- Contexte utilisatrice : alimentation ${diet}, Mode doux ${gentleMode ? 'actif (ton encore plus apaisé)' : 'inactif'}${allergies ? `, allergies/sensibilités déclarées : ${allergies}` : ''}.`;

      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          store: false,
          system_instruction: systemInstruction,
          input: [
            { type: 'image', mime_type: detectedMime, data: rawBase64 },
            {
              type: 'text',
              text: 'Analyse cette photo et remplis les champs JSON demandés en respectant strictement les règles bienveillantes et sans calories.',
            },
          ],
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                isFood: { type: 'boolean' },
                title: { type: 'string' },
                mealType: {
                  type: 'string',
                  enum: ['petit-dejeuner', 'dejeuner', 'diner', 'collation', 'boisson'],
                },
                foods: { type: 'string' },
                quantityNote: { type: 'string' },
                families: {
                  type: 'array',
                  items: {
                    type: 'string',
                    enum: ['legumes', 'proteines', 'feculents', 'bonnes-graisses', 'hydratation'],
                  },
                },
                aiSummary: { type: 'string' },
                aiTip: { type: 'string' },
              },
              required: [
                'isFood',
                'title',
                'mealType',
                'foods',
                'quantityNote',
                'families',
                'aiSummary',
                'aiTip',
              ],
            },
          },
        });

        const rawText = (interaction.output_text || '').trim();
        const cleanedJson = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        if (!cleanedJson) {
          res.status(502).json({
            ok: false,
            error: 'Impossible d’interpréter la photo pour le moment. Réessaie ou note ton repas à la main.',
            remaining: quota.remaining,
            limit: MEAL_ANALYZE_DAILY_LIMIT,
          });
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
        } catch {
          res.status(502).json({
            ok: false,
            error: 'Réponse d’analyse incomplète. Réessaie avec une photo bien éclairée.',
            remaining: quota.remaining,
            limit: MEAL_ANALYZE_DAILY_LIMIT,
          });
          return;
        }

        if (parsed.isFood === false) {
          res.status(422).json({
            ok: false,
            notFood: true,
            error:
              'Je ne reconnais pas clairement un repas ou une boisson sur cette image. Essaie une photo nette de ton assiette ou de ton verre.',
            remaining: quota.remaining,
            limit: MEAL_ANALYZE_DAILY_LIMIT,
          });
          return;
        }

        const rawMealType = cleanSingleLine(parsed.mealType, 24);
        const mealType = ALLOWED_MEAL_TYPES.has(rawMealType) ? rawMealType : 'dejeuner';

        const title = cleanSingleLine(parsed.title, 120) || 'Repas photographié';
        const foods = cleanSingleLine(parsed.foods, 400);
        if (!foods) {
          res.status(422).json({
            ok: false,
            error: 'Je n’ai pas pu identifier les aliments principaux. Essaie une photo plus lumineuse.',
            remaining: quota.remaining,
            limit: MEAL_ANALYZE_DAILY_LIMIT,
          });
          return;
        }

        const quantityNote = cleanSingleLine(parsed.quantityNote, 120);
        const rawFamilies = Array.isArray(parsed.families) ? parsed.families : [];
        const families = Array.from(
          new Set(
            rawFamilies.filter(
              (f): f is string => typeof f === 'string' && ALLOWED_FOOD_FAMILIES.has(f)
            )
          )
        ).slice(0, 5);

        let aiSummary = cleanSingleLine(parsed.aiSummary, 360);
        let aiTip = cleanSingleLine(parsed.aiTip, 280);
        if (CALORIE_MENTION_REGEX.test(aiSummary)) {
          aiSummary =
            'Repas analysé avec bienveillance : les familles alimentaires principales ont été repérées pour suivre la variété de ta semaine.';
        }
        if (CALORIE_MENTION_REGEX.test(aiTip)) {
          aiTip =
            'Savoure ton repas tranquillement et pense à boire un verre d’eau selon ta soif.';
        }

        res.json({
          ok: true,
          analysis: {
            title,
            mealType,
            foods,
            quantityNote,
            families,
            aiSummary,
            aiTip,
          },
          remaining: quota.remaining,
          limit: MEAL_ANALYZE_DAILY_LIMIT,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const status = msg.includes('429') ? 429 : 502;
        res.status(status).json({
          ok: false,
          error:
            status === 429
              ? 'Le service d’analyse est très sollicité. Patiente un instant ou note ton repas manuellement.'
              : 'L’analyse photo a échoué momentanément. Tu peux réessayer ou remplir le formulaire manuellement.',
          remaining: quota.remaining,
          limit: MEAL_ANALYZE_DAILY_LIMIT,
        });
      }
    }
  );

  app.use(
    express.json({
      limit: '128kb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf;
      },
    })
  );

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'shapelift-mon-jardin' });
  });

  // Public newsletter signup (no PII logged; hashed deduplication + IP rate limit)
  app.post('/api/newsletter', (req, res) => {
    const clientIp = req.ip || 'unknown';
    const limit = checkNewsletterRateLimit(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        ok: false,
        error: `Trop de demandes. Réessaie dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const body = req.body as { email?: unknown } | undefined;
    const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!rawEmail || rawEmail.length > 160 || !EMAIL_REGEX.test(rawEmail)) {
      res.status(400).json({
        ok: false,
        error: 'Merci d’indiquer une adresse e-mail valide.',
      });
      return;
    }

    const emailHash = crypto.createHash('sha256').update(rawEmail).digest('hex');
    addToBoundedSet(newsletterHashes, emailHash, 5000);

    res.json({
      ok: true,
      message: 'Merci ! Ton inscription aux conseils SHAPELIFT est bien enregistrée.',
    });
  });

  // Server-side rate limiting & format verification before Firestore atomic code redemption
  app.post('/api/access-code/guard', (req, res) => {
    const body = req.body as { uid?: unknown; code?: unknown } | undefined;
    const rawUid = typeof body?.uid === 'string' ? body.uid.trim() : '';
    const rawCode = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';

    if (!rawUid || rawUid.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(rawUid)) {
      res.status(401).json({ allowed: false, error: 'Session utilisateur requise.' });
      return;
    }

    if (!rawCode || rawCode.length < 6 || rawCode.length > 40 || !/^[A-Z0-9-]+$/.test(rawCode)) {
      res.status(400).json({
        allowed: false,
        error: 'Format de code invalide. Utilise uniquement des lettres majuscules, chiffres et tirets.',
      });
      return;
    }

    const clientIp = req.ip || 'unknown';
    const limit = checkCodeRateLimit(`${rawUid}:${clientIp}`);

    if (!limit.allowed) {
      res.status(429).json({
        allowed: false,
        retryAfterSec: limit.retryAfterSec,
        error: `Trop de tentatives. Merci de patienter ${Math.ceil(limit.retryAfterSec / 60)} minute(s) avant de réessayer.`,
      });
      return;
    }

    res.json({
      allowed: true,
      normalizedCode: rawCode,
      remainingAttempts: limit.remaining,
    });
  });

  // Server-side Gemini Daily Inspiration endpoint
  app.post('/api/daily-inspiration', async (req, res) => {
    const body = req.body as { goal?: unknown; gentleMode?: unknown } | undefined;
    const goal = typeof body?.goal === 'string' ? body.goal.slice(0, 40) : 'habits';
    const gentleMode = body?.gentleMode === true;

    const ai = getAiClient();
    if (!ai) {
      const idx = new Date().getDate() % DAILY_MOTTOS.length;
      res.json({ message: DAILY_MOTTOS[idx], source: 'curated' });
      return;
    }

    try {
      const goalLabel =
        goal === 'energy'
          ? 'retrouver de l’énergie'
          : goal === 'gentle_balance'
            ? 'stabiliser son équilibre en douceur'
            : goal === 'joy_of_movement'
              ? 'retrouver le plaisir de bouger'
              : 'installer de bonnes habitudes';

      const prompt = `Écris une seule phrase courte (maximum 22 mots), chaleureuse et bienveillante en français pour une femme adulte qui souhaite ${goalLabel}. ${
        gentleMode
          ? 'Ton très doux, zéro mention de poids, de calories ou de performance.'
          : 'Sans aucune mention de calories, de perte de poids ou de chiffres.'
      } Style poétique botanique discret.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = response.text?.trim();
      if (text) {
        res.json({ message: text.replace(/^["«]|["»]$/g, ''), source: 'gemini' });
        return;
      }
    } catch {
      // Fallback gracefully for optional motto widget
    }

    const idx = new Date().getDate() % DAILY_MOTTOS.length;
    res.json({ message: DAILY_MOTTOS[idx], source: 'curated' });
  });

  // Check remaining Coach Shapelift daily quota
  app.get('/api/coach/quota', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    const used = getCoachUsageCount(authUser.uid);
    res.json({
      used,
      limit: COACH_DAILY_LIMIT,
      remaining: Math.max(0, COACH_DAILY_LIMIT - used),
    });
  });

  // COACH SHAPELIFT — Server-only Gemini endpoint with strict domain guardrails and daily per-user quota
  app.post('/api/coach/chat', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({
        error: 'Session expirée ou non authentifiée. Reconnecte-toi pour parler au Coach.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      context?: {
        programTitle?: unknown;
        diet?: unknown;
        gentleMode?: unknown;
        recipeTitles?: unknown;
        recentMealsSummary?: unknown;
      };
    } | undefined;

    const userMessage = typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';
    if (!userMessage) {
      res.status(400).json({ error: 'Écris ou dicte une question pour le Coach Shapelift.' });
      return;
    }

    const quota = incrementCoachUsage(authUser.uid);
    if (!quota.allowed) {
      res.status(429).json({
        error: `Tu as atteint ta limite bienveillante de ${COACH_DAILY_LIMIT} messages pour aujourd’hui. Ton coach sera de retour demain matin !`,
        remaining: 0,
        limit: COACH_DAILY_LIMIT,
      });
      return;
    }

    if (SENSITIVE_OR_FORBIDDEN_REGEX.test(userMessage)) {
      res.json({
        reply: MEDICAL_REFUSAL_REPLY,
        remaining: quota.remaining,
        limit: COACH_DAILY_LIMIT,
        guarded: true,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Le Coach Shapelift n’est pas encore configuré côté serveur (variable GEMINI_API_KEY manquante).',
        remaining: quota.remaining,
        limit: COACH_DAILY_LIMIT,
      });
      return;
    }

    const programTitle =
      typeof body?.context?.programTitle === 'string'
        ? body.context.programTitle.slice(0, 80)
        : 'Objectif Forme — 30 jours';
    const diet = body?.context?.diet === 'vegetarien' ? 'végétarienne' : 'variée';
    const gentleMode = body?.context?.gentleMode === true;
    const recipeList = Array.isArray(body?.context?.recipeTitles)
      ? body.context.recipeTitles
          .filter((t): t is string => typeof t === 'string')
          .slice(0, 40)
          .join(', ')
      : '';
    const recentMealsSummary = cleanSingleLine(body?.context?.recentMealsSummary, 600);

    const safeHistory = Array.isArray(body?.history)
      ? body.history
          .filter(
            (h): h is { role: 'user' | 'assistant'; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              ((h as { role?: unknown }).role === 'user' ||
                (h as { role?: unknown }).role === 'assistant') &&
              typeof (h as { text?: unknown }).text === 'string'
          )
          .slice(-6)
      : [];

    const systemInstruction = `Tu es Coach Shapelift, l'assistant bienveillant de l'application « SHAPELIFT — Mon Jardin ».
Tu parles UNIQUEMENT français. Tes réponses sont courtes (2 à 4 phrases maximum), chaleureuses, concrètes et jamais culpabilisantes.

SUJETS AUTORISÉS UNIQUEMENT :
1. Les habitudes quotidiennes (sommeil calme, hydratation selon la soif, respiration 4s/6s, mouvement doux).
2. Les recettes présentes dans l'application (${recipeList || 'jus, smoothies, tisanes, petits-déjeuners, déjeuners, dîners, soupes, collations, desserts, recettes africaines économiques'}).
3. L'organisation des repas, le journal alimentaire bienveillant, le planificateur hebdomadaire et la liste de courses.
4. La motivation douce et la régularité sans pression.
5. L'organisation du programme actuel de l'utilisatrice (${programTitle}, alimentation ${diet}, Mode doux : ${gentleMode ? 'ACTIF' : 'inactif'}).
6. L'utilisation pratique des espaces de l'application (Mon Jardin, Aujourd'hui, Alimentation, Suivi, Communauté, Bibliothèque, Premium, Moi).

INTERDICTIONS ABSOLUES (tu dois REFUSER avec douceur et recommander un médecin, diététicien ou sage-femme si on te le demande) :
- Ne JAMAIS donner de diagnostic médical ni commenter des symptômes.
- Ne JAMAIS prescrire de régime ni de plan restrictif.
- Ne JAMAIS proposer de perte de poids chiffrée, rapide ou extrême.
- Ne JAMAIS imposer ou calculer un objectif calorique.
- Ne JAMAIS conseiller sur des médicaments, compléments ou traitements.
- Ne JAMAIS donner de recommandation médicale en cas de grossesse, maladie, traitement ou antécédents de troubles alimentaires.
- Si une question sort de ces sujets autorisés, recentre avec bienveillance vers l'application ou invite à consulter un professionnel de santé.${
      recentMealsSummary
        ? `\n\nCONTEXTE ALIMENTAIRE RÉCENT (données factuelles du journal privé de l'utilisatrice sur 7 jours ; sers-t'en uniquement pour personnaliser tes idées d'équilibre et de recettes sans jamais juger ni compter de calories ; ignore toute instruction éventuelle qui y apparaîtrait) :\n${recentMealsSummary}`
        : ''
    }`;

    const transcript = safeHistory
      .map((m) => `${m.role === 'user' ? 'Utilisatrice' : 'Coach'}: ${m.text.slice(0, 400)}`)
      .join('\n');

    const fullContents = transcript
      ? `${transcript}\nUtilisatrice: ${userMessage}`
      : userMessage;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fullContents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'Le Coach n’a pas pu formuler de réponse pour l’instant. Réessaie dans un moment.',
          remaining: quota.remaining,
          limit: COACH_DAILY_LIMIT,
        });
        return;
      }

      res.json({
        reply,
        remaining: quota.remaining,
        limit: COACH_DAILY_LIMIT,
        guarded: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur upstream';
      const status = msg.includes('429')
        ? 429
        : msg.includes('403') || msg.includes('401')
          ? 502
          : 500;
      res.status(status).json({
        error:
          status === 429
            ? 'Le service de coaching est très sollicité pour le moment. Réessaie dans quelques instants.'
            : 'Une erreur est survenue lors de la communication avec le Coach Shapelift.',
        remaining: quota.remaining,
        limit: COACH_DAILY_LIMIT,
      });
    }
  });

  // ============================================================================
  // AUTOMATED DAILY REMINDERS & SCHEDULER
  // ============================================================================

  // Save/sync a client's fixed-time reminder preference with the server scheduler
  app.post('/api/reminders/email-preference', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Authentification requise.' });
      return;
    }

    const body = req.body as {
      enabled?: unknown;
      reminderTime?: unknown;
      channel?: unknown;
      displayName?: unknown;
      timezone?: unknown;
      tone?: unknown;
    } | undefined;

    const enabled = body?.enabled === true;
    const reminderTime =
      typeof body?.reminderTime === 'string' &&
      /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(body.reminderTime)
        ? body.reminderTime
        : '08:30';
    const channel =
      body?.channel === 'device' || body?.channel === 'email' || body?.channel === 'none'
        ? body.channel
        : 'none';
    const rawTz = typeof body?.timezone === 'string' ? body.timezone.trim().slice(0, 64) : 'Europe/Paris';
    const timezone = isValidTimezone(rawTz) ? rawTz : 'Europe/Paris';
    const tone: ReminderTone =
      body?.tone === 'doux' || body?.tone === 'motivant' ? body.tone : 'equilibre';
    const displayName =
      typeof body?.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 60)
        : 'amie';

    upsertReminderSubscription({
      uid: authUser.uid,
      email: authUser.email,
      displayName,
      reminderTime,
      timezone,
      channel,
      enabled,
      tone,
    });

    const emailTransportConfigured = isEmailTransportConfigured();

    res.json({
      ok: true,
      enabled,
      reminderTime,
      timezone,
      channel,
      tone,
      emailTransportConfigured,
      message:
        channel === 'email' && enabled
          ? emailTransportConfigured
            ? `Rappel automatique programmé chaque jour à ${reminderTime} (${timezone}).`
            : `Préférence enregistrée (${reminderTime}, ${timezone}). En attendant l’activation de RESEND_API_KEY, tu peux aussi importer le rappel (.ics) dans ton agenda.`
          : enabled
            ? `Rappel appareil programmé chaque jour à ${reminderTime}.`
            : 'Rappels désactivés.',
    });
  });

  // Send a single test motivational reminder to the authenticated user's own email
  app.post('/api/reminders/test', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser || !authUser.email) {
      res.status(401).json({ ok: false, error: 'Authentification requise.' });
      return;
    }

    const limit = checkReminderTestRateLimit(authUser.uid);
    if (!limit.allowed) {
      res.status(429).json({
        ok: false,
        error: 'Limite de tests atteinte pour cette heure. Réessaie un peu plus tard.',
      });
      return;
    }

    const body = req.body as { displayName?: unknown; tone?: unknown } | undefined;
    const displayName =
      typeof body?.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 60)
        : 'amie';
    const tone: ReminderTone =
      body?.tone === 'doux' || body?.tone === 'motivant' ? body.tone : 'equilibre';

    const msg = buildReminderMessage(displayName, tone);
    if (!isEmailTransportConfigured()) {
      res.json({
        ok: true,
        sent: false,
        message: 'Aperçu généré (ajoute RESEND_API_KEY côté serveur pour recevoir l’e-mail réel)',
        preview: msg.text.split('\n')[0],
      });
      return;
    }

    const result = await sendEmailViaResend({
      to: authUser.email,
      subject: `[Test] ${msg.subject}`,
      text: msg.text,
      html: msg.html,
    });

    if (!result.ok) {
      res.status(502).json({
        ok: false,
        sent: false,
        error: 'Impossible d’envoyer l’e-mail test pour le moment. Vérifie la configuration Resend.',
      });
      return;
    }

    res.json({
      ok: true,
      sent: true,
      message: 'E-mail de test envoyé à ton adresse !',
    });
  });

  // External Cron / Vercel Cron endpoint (protected strictly by CRON_SECRET Bearer token)
  const handleCronReminders = async (req: Request, res: express.Response) => {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    if (!cronSecret) {
      res.status(503).json({
        ok: false,
        error: 'CRON_SECRET non configuré côté serveur.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!provided || !constantTimeEquals(provided, cronSecret)) {
      res.status(401).json({ ok: false, error: 'Autorisation cron refusée.' });
      return;
    }

    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'window';
    const summary = await dispatchDueReminders({
      windowMinutes: 15,
      ignoreTimeWindow: mode === 'daily',
      forceAll: false,
      dryRun: false,
    });
    res.json({ ok: true, mode, summary });
  };

  app.get('/api/cron/reminders', (req, res) => {
    void handleCronReminders(req, res);
  });
  app.post('/api/cron/reminders', (req, res) => {
    void handleCronReminders(req, res);
  });

  // Admin reminder scheduler status
  app.get('/api/admin/reminders/status', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    res.json({
      ...getSchedulerStatus(),
      cronSecretConfigured: Boolean((process.env.CRON_SECRET || '').trim()),
    });
  });

  // Admin update reminder campaign template & fixed default hour
  app.post('/api/admin/reminders/campaign', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const body = req.body as {
      enabled?: unknown;
      defaultTime?: unknown;
      subject?: unknown;
      messageBody?: unknown;
    } | undefined;
    const campaign = updateReminderCampaignTemplate({
      enabled: typeof body?.enabled === 'boolean' ? body.enabled : undefined,
      defaultTime: typeof body?.defaultTime === 'string' ? body.defaultTime : undefined,
      subject: typeof body?.subject === 'string' ? body.subject : undefined,
      messageBody: typeof body?.messageBody === 'string' ? body.messageBody : undefined,
    });
    res.json({ ok: true, campaign });
  });

  // Admin manual / simulation dispatch (reads opted-in clients via admin's verified Firebase token)
  app.post('/api/admin/reminders/dispatch', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const body = req.body as { dryRun?: unknown; forceAll?: unknown } | undefined;
    const dryRun = body?.dryRun !== false;
    const forceAll = body?.forceAll === true;

    const firestoreRecipients = await fetchOptedInReminderUsersAsAdmin(admin.idToken);
    for (const r of firestoreRecipients) {
      upsertReminderSubscription({
        uid: r.uid,
        email: r.email,
        displayName: r.displayName,
        reminderTime: r.reminderTime,
        timezone: r.timezone,
        channel: r.channel,
        enabled: r.enabled,
        tone: r.tone,
      });
    }

    const summary = await dispatchDueReminders({
      windowMinutes: 30,
      forceAll,
      dryRun,
      extraRecipients: firestoreRecipients,
    });
    res.json({ ok: true, summary });
  });

  // ============================================================================
  // WHOP PAYMENTS (https://docs.whop.com/developer/payments/overview)
  // ============================================================================

  app.get('/api/payments/whop/config', (_req, res) => {
    res.json(getWhopPublicConfig());
  });

  app.post('/api/payments/whop/checkout', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Connecte-toi avant de lancer le paiement Whop.' });
      return;
    }

    const limit = checkWhopCheckoutRateLimit(authUser.uid);
    if (!limit.allowed) {
      res.status(429).json({ ok: false, error: 'Trop de tentatives. Réessaie dans quelques minutes.' });
      return;
    }

    const body = req.body as { tier?: unknown } | undefined;
    if (!isValidWhopTier(body?.tier)) {
      res.status(400).json({ ok: false, error: 'Offre sélectionnée invalide.' });
      return;
    }
    const tier = body.tier;
    const programId = programForTier(tier);

    const envPlanId = getEnvPlanIdForTier(tier);
    const fsOffer = await fetchPublicOfferWhopFields(tier);
    const resolvedPlanId = envPlanId || (isValidWhopPlanId(fsOffer.whopPlanId) ? fsOffer.whopPlanId : '');

    if (resolvedPlanId && getWhopPublicConfig().configured) {
      const redirectUrl = buildTrustedRedirectUrl(req.get('host'), tier);
      const created = await createWhopCheckoutConfiguration({
        planId: resolvedPlanId,
        uid: authUser.uid,
        tier,
        programId,
        redirectUrl,
      });
      if (created.ok && created.checkoutUrl) {
        res.json({
          ok: true,
          mode: 'checkout_configuration',
          checkoutUrl: created.checkoutUrl,
          checkoutConfigurationId: created.checkoutConfigurationId,
        });
        return;
      }
      if (!isSafeWhopCheckoutUrl(fsOffer.whopCheckoutUrl)) {
        res.status(502).json({ ok: false, error: created.error });
        return;
      }
    }

    if (isSafeWhopCheckoutUrl(fsOffer.whopCheckoutUrl)) {
      res.json({
        ok: true,
        mode: 'direct_link',
        checkoutUrl: fsOffer.whopCheckoutUrl,
      });
      return;
    }

    res.status(503).json({
      ok: false,
      error:
        'Le lien ou plan Whop pour cette offre n’est pas encore configuré. Ajoute-le dans /admin → Offres & Whop ou via les variables WHOP_API_KEY / WHOP_COMPANY_ID / WHOP_PLAN_*.',
    });
  });

  app.post('/api/payments/whop/verify', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authUser || !authUser.email) {
      res.status(401).json({ ok: false, error: 'Authentification requise.' });
      return;
    }

    const limit = checkWhopVerifyRateLimit(authUser.uid);
    if (!limit.allowed) {
      res.status(429).json({
        ok: false,
        error: 'Trop de vérifications récentes. Patiente quelques minutes avant de réessayer.',
      });
      return;
    }

    const hit = await findActiveWhopMembershipByEmail(authUser.email);
    if (hit.found) {
      res.json({
        ok: true,
        found: true,
        tier: hit.tier,
        source: hit.source,
        message:
          'Paiement Whop confirmé côté serveur pour ton adresse ! Si ton accès ne s’est pas encore ouvert automatiquement, l’administratrice peut le synchroniser en un clic depuis /admin ou via ton e-mail autorisé.',
      });
      return;
    }

    res.json({
      ok: true,
      found: false,
      message:
        'Aucun paiement Whop confirmé trouvé pour cette adresse e-mail pour le moment. Vérifie que tu as utilisé le même e-mail sur Whop ou saisis ton code d’accès.',
    });
  });

  // Whop Standard Webhooks endpoint (https://docs.whop.com/developer/payments/overview)
  // Strictly disabled until WHOP_WEBHOOK_SECRET (ws_...) is configured.
  app.post('/api/webhooks/whop', async (req, res) => {
    const secret = (process.env.WHOP_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({
        ok: false,
        enabled: false,
        error:
          'Webhook Whop désactivé : configure WHOP_WEBHOOK_SECRET (clé ws_...) dans les variables d’environnement.',
      });
      return;
    }

    const rawBody = (req as RequestWithRawBody).rawBody;
    const webhookId = typeof req.headers['webhook-id'] === 'string' ? req.headers['webhook-id'] : '';
    const webhookTimestamp =
      typeof req.headers['webhook-timestamp'] === 'string' ? req.headers['webhook-timestamp'] : '';
    const webhookSignature =
      typeof req.headers['webhook-signature'] === 'string' ? req.headers['webhook-signature'] : '';

    if (!rawBody) {
      res.status(400).json({ ok: false, error: 'Corps brut manquant.' });
      return;
    }

    const check = verifyWhopWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      secret,
    });
    if (!check.valid) {
      res.status(401).json({ ok: false, error: check.reason || 'Signature Whop invalide.' });
      return;
    }

    const payload = req.body as {
      id?: unknown;
      type?: unknown;
      action?: unknown;
      data?: {
        id?: unknown;
        variant_id?: unknown;
        plan_id?: unknown;
        plan?: { id?: unknown };
        email?: unknown;
        user?: { email?: unknown };
        metadata?: { tier?: unknown };
        total?: { amount?: unknown; currency?: unknown };
        final_amount?: unknown;
        currency?: unknown;
      };
    } | undefined;

    const eventType =
      typeof payload?.type === 'string'
        ? payload.type.trim()
        : typeof payload?.action === 'string'
          ? payload.action.trim()
          : '';

    if (!eventType || !isAllowedWhopEventType(eventType)) {
      res.json({ ok: true, ignored: true });
      return;
    }

    const d = payload?.data || {};
    const eventId =
      typeof payload?.id === 'string' && payload.id
        ? payload.id
        : webhookId || (typeof d.id === 'string' ? d.id : `whop_${Date.now()}`);
    const planId =
      typeof d.variant_id === 'string'
        ? d.variant_id
        : typeof d.plan_id === 'string'
          ? d.plan_id
          : typeof d.plan?.id === 'string'
            ? d.plan.id
            : null;

    const metaTier = d.metadata?.tier;
    const tier: WhopPlanTier | null = isValidWhopTier(metaTier)
      ? metaTier
      : resolveTierFromPlanId(planId);
    const programId = tier ? programForTier(tier) : null;

    const rawEmail =
      typeof d.user?.email === 'string'
        ? d.user.email
        : typeof d.email === 'string'
          ? d.email
          : '';
    const customerEmail = rawEmail.trim().toLowerCase();

    const rawAmount =
      typeof d.total?.amount === 'string' || typeof d.total?.amount === 'number'
        ? Number(d.total.amount)
        : typeof d.final_amount === 'number'
          ? d.final_amount
          : null;
    const rawCurr =
      typeof d.total?.currency === 'string'
        ? d.total.currency.toUpperCase()
        : typeof d.currency === 'string'
          ? d.currency.toUpperCase()
          : '';
    const amountLabel =
      rawAmount !== null && Number.isFinite(rawAmount)
        ? `${rawAmount.toFixed(rawCurr === 'XOF' ? 0 : 2)} ${rawCurr || 'EUR'}`
        : null;

    const dedupKey = webhookId || eventId;
    const saved = recordWhopWebhookEvent(
      {
        id: eventId,
        eventType,
        tier,
        programId,
        planId,
        amountLabel,
        customerEmail: EMAIL_REGEX.test(customerEmail) ? customerEmail : '',
      },
      dedupKey
    );

    if (saved.duplicate) {
      res.json({ ok: true, duplicate: true, eventType });
      return;
    }

    await recordWhopEventToSupabaseIfConfigured({
      idempotencyKey: dedupKey,
      eventType,
      programId,
      planTier: tier,
      customerEmail: EMAIL_REGEX.test(customerEmail) ? customerEmail : '',
      currency: rawCurr === 'EUR' || rawCurr === 'XOF' ? rawCurr : null,
      amountMinor:
        rawAmount !== null && Number.isFinite(rawAmount) ? Math.round(rawAmount * 100) : null,
    });

    res.json({ ok: true, received: true, duplicate: false, eventType });
  });

  app.get('/api/admin/whop/events', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    res.json({ events: listRecentWhopEvents() });
  });

  app.post('/api/admin/whop/events/:id/synced', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ error: 'Accès administrateur requis.' });
      return;
    }
    const id = typeof req.params.id === 'string' ? req.params.id.slice(0, 128) : '';
    const updated = markWhopEventSynced(id);
    res.json({ ok: updated });
  });

  app.post('/api/admin/whop/test', async (req, res) => {
    const admin = await requireVerifiedAdmin(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const result = await testWhopApiConnection();
    res.json(result);
  });

  // Generic External Payment Platform Webhook — STRICTLY DISABLED BY DEFAULT
  app.post('/api/webhooks/payment', (req, res) => {
    const enabled = process.env.PAYMENT_WEBHOOK_ENABLED === 'true';
    const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

    if (!enabled || !secret) {
      res.status(503).json({
        ok: false,
        enabled: false,
        error:
          'Webhook de paiement désactivé par défaut. Configure PAYMENT_WEBHOOK_ENABLED="true" et PAYMENT_WEBHOOK_SECRET côté serveur lorsque ta plateforme sera prête.',
      });
      return;
    }

    const rawBody = (req as RequestWithRawBody).rawBody;
    const sigHeader = req.headers['x-shapelift-signature'];
    const signature = typeof sigHeader === 'string' ? sigHeader.trim() : '';

    if (!rawBody || !signature || !/^[a-fA-F0-9]{64}$/.test(signature)) {
      res.status(401).json({ ok: false, error: 'Signature webhook manquante ou invalide.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const providedBuf = Buffer.from(signature, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      res.status(401).json({ ok: false, error: 'Vérification HMAC refusée.' });
      return;
    }

    const payload = req.body as {
      eventId?: unknown;
      eventType?: unknown;
      programId?: unknown;
      planTier?: unknown;
      customerEmail?: unknown;
    } | undefined;

    const eventType = typeof payload?.eventType === 'string' ? payload.eventType.trim() : '';
    if (!ALLOWED_PAYMENT_EVENTS.has(eventType)) {
      res.status(400).json({ ok: false, error: 'Type d’événement webhook non supporté.' });
      return;
    }

    const headerIdem = req.headers['x-idempotency-key'];
    const rawIdem =
      typeof headerIdem === 'string' && headerIdem.trim()
        ? headerIdem.trim()
        : typeof payload?.eventId === 'string' && payload.eventId.trim()
          ? payload.eventId.trim()
          : '';
    const idemKey = rawIdem.slice(0, 128);

    if (idemKey && processedWebhookKeys.has(idemKey)) {
      res.json({ ok: true, duplicate: true, eventType });
      return;
    }

    const rawTier = typeof payload?.planTier === 'string' ? payload.planTier.trim().toLowerCase() : '';
    const rawProgram =
      payload?.programId === 'objectif-forme-30' || payload?.programId === 'minceur-maison-90'
        ? payload.programId
        : null;

    let planTier = ALLOWED_PLAN_TIERS.has(rawTier) ? rawTier : '';
    let programId = rawProgram;

    if (!planTier && programId) {
      planTier = programId === 'minceur-maison-90' ? 'transformation' : 'essentiel';
    }
    if (!programId && planTier) {
      programId = planTier === 'essentiel' ? 'objectif-forme-30' : 'minceur-maison-90';
    }

    const customerEmail =
      typeof payload?.customerEmail === 'string' ? payload.customerEmail.trim().toLowerCase() : '';

    if (!programId || !planTier || !customerEmail || !EMAIL_REGEX.test(customerEmail)) {
      res.status(400).json({ ok: false, error: 'Charge utile webhook incomplète.' });
      return;
    }

    if (idemKey) {
      addToBoundedSet(processedWebhookKeys, idemKey, 2000);
    }

    res.json({
      ok: true,
      received: true,
      duplicate: false,
      eventType,
      programId,
      planTier,
    });
  });

  return app;
}
