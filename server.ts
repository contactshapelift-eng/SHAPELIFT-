import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Load public Firebase Web API key cleanly for server-side ID token verification
let firebaseWebApiKey = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { apiKey?: string };
  firebaseWebApiKey = cfg.apiKey || '';
} catch {
  firebaseWebApiKey = '';
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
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

// In-memory token verification cache (60s TTL) so repeated turns stay snappy
const verifiedTokenCache = new Map<string, { uid: string; email: string; expiresAt: number }>();

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return null;

  const cached = verifiedTokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return { uid: cached.uid, email: cached.email };
  }

  if (!firebaseWebApiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: { localId?: string; email?: string }[];
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    const info = { uid: user.localId, email: user.email || '' };
    verifiedTokenCache.set(idToken, { ...info, expiresAt: Date.now() + 60_000 });
    return info;
  } catch {
    return null;
  }
}

// In-memory sliding-window rate limiter for access code attempts (no PII logged)
type AttemptBucket = { timestamps: number[] };
const codeAttemptBuckets = new Map<string, AttemptBucket>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key: string): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const bucket = codeAttemptBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < WINDOW_MS);

  if (bucket.timestamps.length >= MAX_ATTEMPTS) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    codeAttemptBuckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  codeAttemptBuckets.set(key, bucket);
  return { allowed: true, remaining: MAX_ATTEMPTS - bucket.timestamps.length, retryAfterSec: 0 };
}

// Server-side daily quota for Coach Shapelift messages per user (15/day)
const COACH_DAILY_LIMIT = 15;
const coachDailyBuckets = new Map<string, number>();

function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCoachUsageCount(uid: string): number {
  const key = `${uid}:${getTodayUtcDateKey()}`;
  return coachDailyBuckets.get(key) ?? 0;
}

function incrementCoachUsage(uid: string): { allowed: boolean; count: number; remaining: number } {
  const key = `${uid}:${getTodayUtcDateKey()}`;
  const current = coachDailyBuckets.get(key) ?? 0;
  if (current >= COACH_DAILY_LIMIT) {
    return { allowed: false, count: current, remaining: 0 };
  }
  const next = current + 1;
  coachDailyBuckets.set(key, next);
  return { allowed: true, count: next, remaining: Math.max(0, COACH_DAILY_LIMIT - next) };
}

// Strict safety guard for medical, pregnancy, medication, eating disorder, and extreme diet/weight-loss topics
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'shapelift-mon-jardin' });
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
    const rateKey = `${rawUid}:${clientIp}`;
    const limit = checkRateLimit(rateKey);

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
      res.status(401).json({ error: 'Session expirée ou non authentifiée. Reconnecte-toi pour parler au Coach.' });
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

    // Immediate deterministic guardrail for medical, pregnancy, medication, eating disorder, and weight/calorie queries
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
        error: 'Le Coach Shapelift n’est pas encore configuré côté serveur (clé API manquante dans Settings > Secrets).',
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

    const safeHistory = Array.isArray(body?.history)
      ? body.history
          .filter(
            (h): h is { role: 'user' | 'assistant'; text: string } =>
              Boolean(h) &&
              typeof h === 'object' &&
              ((h as { role?: unknown }).role === 'user' || (h as { role?: unknown }).role === 'assistant') &&
              typeof (h as { text?: unknown }).text === 'string'
          )
          .slice(-6)
      : [];

    const systemInstruction = `Tu es Coach Shapelift, l'assistant bienveillant de l'application « SHAPELIFT — Mon Jardin ».
Tu parles UNIQUEMENT français. Tes réponses sont courtes (2 à 4 phrases maximum), chaleureuses, concrètes et jamais culpabilisantes.

SUJETS AUTORISÉS UNIQUEMENT :
1. Les habitudes quotidiennes (sommeil calme, hydratation selon la soif, respiration 4s/6s, mouvement doux).
2. Les recettes présentes dans l'application (${recipeList || 'jus, smoothies, tisanes, petits-déjeuners, déjeuners, dîners, soupes, collations, desserts'}).
3. L'organisation des repas, le planificateur hebdomadaire et la liste de courses.
4. La motivation douce et la régularité sans pression.
5. L'organisation du programme actuel de l'utilisatrice (${programTitle}, alimentation ${diet}, Mode doux : ${gentleMode ? 'ACTIF' : 'inactif'}).
6. L'utilisation pratique des onglets de l'application (Jardin, Aujourd'hui, Recettes, Suivi, Moi).

INTERDICTIONS ABSOLUES (tu dois REFUSER avec douceur et recommander un médecin, diététicien ou sage-femme si on te le demande) :
- Ne JAMAIS donner de diagnostic médical ni commenter des symptômes.
- Ne JAMAIS prescrire de régime ni de plan restrictif.
- Ne JAMAIS proposer de perte de poids chiffrée, rapide ou extrême.
- Ne JAMAIS imposer ou calculer un objectif calorique.
- Ne JAMAIS conseiller sur des médicaments, compléments ou traitements.
- Ne JAMAIS donner de recommandation médicale en cas de grossesse, maladie, traitement ou antécédents de troubles alimentaires.
- Si une question sort de ces sujets autorisés, recentre avec bienveillance vers l'application ou invite à consulter un professionnel de santé.`;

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
      const status = msg.includes('429') ? 429 : msg.includes('403') || msg.includes('401') ? 502 : 500;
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

  // Daily Reminder Email Preference (authenticated, zero health PII logged)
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

    const emailTransportConfigured = Boolean(
      process.env.RESEND_API_KEY || process.env.SMTP_HOST
    );

    res.json({
      ok: true,
      enabled,
      reminderTime,
      channel,
      emailTransportConfigured,
      message:
        channel === 'email' && enabled
          ? emailTransportConfigured
            ? `Rappel par e-mail programmé vers ${reminderTime}.`
            : `Préférence e-mail (${reminderTime}) sauvegardée. En attendant l’activation de l’envoi e-mail automatique, tu peux aussi importer le rappel (.ics) dans ton agenda.`
          : `Préférence de rappel (${reminderTime}) mise à jour.`,
    });
  });

  // External Payment Platform Webhook — STRICTLY DISABLED BY DEFAULT until PAYMENT_WEBHOOK_ENABLED="true" and PAYMENT_WEBHOOK_SECRET are configured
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

    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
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
      eventType?: unknown;
      programId?: unknown;
      customerEmail?: unknown;
    } | undefined;

    const eventType = typeof payload?.eventType === 'string' ? payload.eventType.slice(0, 60) : '';
    const programId =
      payload?.programId === 'objectif-forme-30' || payload?.programId === 'minceur-maison-90'
        ? payload.programId
        : null;
    const customerEmail =
      typeof payload?.customerEmail === 'string' ? payload.customerEmail.trim().toLowerCase() : '';

    if (!eventType || !programId || !customerEmail || !customerEmail.includes('@')) {
      res.status(400).json({ ok: false, error: 'Charge utile webhook incomplète.' });
      return;
    }

    // Verified payment event acknowledged without logging PII
    res.json({
      ok: true,
      received: true,
      eventType,
      programId,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHAPELIFT — Mon Jardin écoute sur le port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Erreur au démarrage du serveur:', err);
  process.exit(1);
});
