// SasPay API v1 & Webhooks integration (Node v22 native TypeScript)
// Documentation: https://docs.saspay.me/
// Supports FCFA (XOF / XAF) & African payments (Mobile Money + bank cards).
// All private secrets (SASPAY_API_KEY, SASPAY_WEBHOOK_SECRET) remain strictly server-side.
// Never log customer emails, secrets, or raw payment payloads.

import crypto from 'crypto';

export type SaspayPlanTier = 'essentiel' | 'transformation' | 'premium' | 'club';
export type SaspayProgramId = 'objectif-forme-30' | 'minceur-maison-90';
export type SaspayCurrency = 'XOF' | 'XAF';

export interface SaspayEventRecord {
  id: string;
  reference: string | null;
  sessionId: string | null;
  eventType: string;
  tier: SaspayPlanTier | null;
  programId: SaspayProgramId | null;
  amountLabel: string | null;
  currency: SaspayCurrency | null;
  customerEmail: string;
  customerUid: string | null;
  receivedAt: string;
  synced: boolean;
}

const VALID_TIERS: SaspayPlanTier[] = ['essentiel', 'transformation', 'premium', 'club'];
const VALID_CURRENCIES: SaspayCurrency[] = ['XOF', 'XAF'];

export const DEFAULT_OFFER_PRICE_XOF: Record<SaspayPlanTier, number> = {
  essentiel: 12500,
  transformation: 39000,
  premium: 98000,
  club: 7900,
};

export const DEFAULT_OFFER_NAMES: Record<SaspayPlanTier, string> = {
  essentiel: 'Essentiel',
  transformation: 'Transformation',
  premium: 'Premium',
  club: 'Club Shapelift',
};

const ALLOWED_SASPAY_EVENTS = new Set<string>([
  'transaction.created',
  'transaction.success',
  'transaction.failed',
  'transaction.cancelled',
  'transaction.canceled',
]);

const POSITIVE_SASPAY_EVENTS = new Set<string>(['transaction.success']);
const PAID_STATUSES = new Set<string>(['SUCCESS', 'SUCCEEDED', 'COMPLETED', 'PAID']);

const seenWebhookIds = new Set<string>();
const recentEvents: SaspayEventRecord[] = [];
const MAX_SEEN_IDS = 2000;
const MAX_RECENT_EVENTS = 200;

export function isValidSaspayTier(value: unknown): value is SaspayPlanTier {
  return typeof value === 'string' && VALID_TIERS.includes(value as SaspayPlanTier);
}

export function isValidSaspayCurrency(value: unknown): value is SaspayCurrency {
  return typeof value === 'string' && VALID_CURRENCIES.includes(value.toUpperCase() as SaspayCurrency);
}

export function isValidSaspayResourceId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{4,100}$/.test(value.trim());
}

export function isSafeSaspayUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'saspay.me' || host.endsWith('.saspay.me');
  } catch {
    return false;
  }
}

export function programForSaspayTier(tier: SaspayPlanTier): SaspayProgramId {
  return tier === 'essentiel' ? 'objectif-forme-30' : 'minceur-maison-90';
}

export function isSaspayApiConfigured(): boolean {
  return Boolean((process.env.SASPAY_API_KEY || '').trim());
}

export function isSaspayWebhookConfigured(): boolean {
  return Boolean((process.env.SASPAY_WEBHOOK_SECRET || '').trim());
}

export function isSaspaySandbox(): boolean {
  const apiKey = (process.env.SASPAY_API_KEY || '').trim();
  return process.env.SASPAY_SANDBOX === 'true' || apiKey.startsWith('sk_test_');
}

export function getDefaultSaspayCurrency(): SaspayCurrency {
  const raw = (process.env.SASPAY_CURRENCY || 'XOF').trim().toUpperCase();
  return raw === 'XAF' ? 'XAF' : 'XOF';
}

export function getSaspayApiBaseUrl(): string {
  return isSaspaySandbox()
    ? 'https://sandbox-api.saspay.me/api/v1'
    : 'https://api.saspay.me/api/v1';
}

export function getSaspayPublicConfig() {
  return {
    configured: isSaspayApiConfigured(),
    sandbox: isSaspaySandbox(),
    webhookConfigured: isSaspayWebhookConfigured(),
    defaultCurrency: getDefaultSaspayCurrency(),
  };
}

export async function testSaspayApiConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  defaultCurrency: SaspayCurrency;
  message: string;
}> {
  const configured = isSaspayApiConfigured();
  const sandbox = isSaspaySandbox();
  const webhookConfigured = isSaspayWebhookConfigured();
  const defaultCurrency = getDefaultSaspayCurrency();
  const apiKey = (process.env.SASPAY_API_KEY || '').trim();

  if (!configured || !apiKey) {
    return {
      ok: false,
      configured: false,
      sandbox,
      webhookConfigured,
      defaultCurrency,
      message:
        'Variable SASPAY_API_KEY manquante côté serveur. Ajoute-la dans les secrets de ton environnement (sk_test_... pour tester ou sk_live_... en production).',
    };
  }

  try {
    const resp = await fetch(`${getSaspayApiBaseUrl()}/checkout-sessions/?page=1&page_size=1`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (resp.ok) {
      return {
        ok: true,
        configured: true,
        sandbox,
        webhookConfigured,
        defaultCurrency,
        message: webhookConfigured
          ? `Connexion API SasPay réussie (${sandbox ? 'Sandbox' : 'Production'}, devise ${defaultCurrency}) et signature webhook configurée.`
          : `Connexion API SasPay réussie (${sandbox ? 'Sandbox' : 'Production'}, devise ${defaultCurrency}). Pense à ajouter SASPAY_WEBHOOK_SECRET pour activer les webhooks.`,
      };
    }
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        configured: true,
        sandbox,
        webhookConfigured,
        defaultCurrency,
        message: `Clé SASPAY_API_KEY refusée par SasPay (code ${resp.status}). Vérifie la clé et que le mode Sandbox/Production correspond.`,
      };
    }
    return {
      ok: false,
      configured: true,
      sandbox,
      webhookConfigured,
      defaultCurrency,
      message: `Réponse inattendue de SasPay (code ${resp.status}).`,
    };
  } catch {
    return {
      ok: false,
      configured: true,
      sandbox,
      webhookConfigured,
      defaultCurrency,
      message: 'Impossible de joindre l’API SasPay pour le moment (délai dépassé ou erreur réseau).',
    };
  }
}

export function buildTrustedSaspayReturnUrl(reqHost: string | undefined, tier: SaspayPlanTier): string {
  const rawAppUrl = (process.env.APP_URL || '').trim();
  let base = '';
  if (rawAppUrl && rawAppUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(rawAppUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        base = `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      base = '';
    }
  }
  if (!base && reqHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(reqHost)) {
    const isLocal = reqHost.startsWith('localhost') || reqHost.startsWith('127.0.0.1');
    base = `${isLocal ? 'http' : 'https'}://${reqHost}`;
  }
  if (!base) base = 'https://shapelift.vercel.app';
  return `${base}/?payment=saspay_return&tier=${encodeURIComponent(tier)}`;
}

export async function createSaspayCheckoutSession(params: {
  amountXof: number;
  currency: SaspayCurrency;
  offerName: string;
  uid: string;
  email: string;
  tier: SaspayPlanTier;
  programId: SaspayProgramId;
  returnUrl: string;
}): Promise<{ ok: boolean; checkoutUrl?: string; sessionId?: string; error?: string }> {
  const apiKey = (process.env.SASPAY_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'SasPay n’est pas encore configuré côté serveur (SASPAY_API_KEY requise).',
    };
  }

  if (!Number.isFinite(params.amountXof) || params.amountXof <= 0 || params.amountXof > 10000000) {
    return { ok: false, error: 'Montant FCFA invalide pour cette offre.' };
  }

  try {
    const resp = await fetch(`${getSaspayApiBaseUrl()}/checkout-sessions/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        amount: params.amountXof.toFixed(2),
        currency: params.currency,
        description: `SHAPELIFT — ${params.offerName}`.slice(0, 120),
        return_url: params.returnUrl,
        metadata: {
          uid: params.uid,
          email: params.email.trim().toLowerCase(),
          tier: params.tier,
          program_id: params.programId,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!resp.ok) {
      return {
        ok: false,
        error: `SasPay a refusé la création de la session de paiement (code ${resp.status}). Vérifie ta clé API et le montant FCFA.`,
      };
    }

    const body = (await resp.json()) as {
      id?: unknown;
      checkout_url?: unknown;
      url?: unknown;
      data?: {
        id?: unknown;
        checkout_url?: unknown;
        url?: unknown;
      };
    };

    const inner = body.data && typeof body.data === 'object' ? body.data : body;
    const candidateUrl =
      typeof inner.checkout_url === 'string'
        ? inner.checkout_url
        : typeof inner.url === 'string'
          ? inner.url
          : typeof body.checkout_url === 'string'
            ? body.checkout_url
            : body.url;

    if (!isSafeSaspayUrl(candidateUrl)) {
      return { ok: false, error: 'URL de paiement SasPay invalide retournée par le serveur.' };
    }

    const sessionId =
      typeof inner.id === 'string' && inner.id.trim()
        ? inner.id.trim()
        : typeof body.id === 'string' && body.id.trim()
          ? body.id.trim()
          : undefined;

    return {
      ok: true,
      checkoutUrl: candidateUrl.trim(),
      sessionId,
    };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de la communication avec SasPay.' };
  }
}

// SasPay Webhook verification per docs.saspay.me:
// Headers: X-Webhook-Signature (hex HMAC-SHA256) and X-Webhook-Timestamp (UTC Unix seconds).
// signed_content = `${timestamp}.${rawBodyUtf8}`
export function verifySaspayWebhookSignature(params: {
  rawBody: Buffer;
  webhookTimestamp: string;
  webhookSignature: string;
  secret: string;
  toleranceSec?: number;
}): { valid: boolean; reason?: string } {
  const { rawBody, webhookTimestamp, webhookSignature, secret } = params;
  const toleranceSec = params.toleranceSec ?? 300;

  if (!webhookTimestamp || !webhookSignature || !secret) {
    return { valid: false, reason: 'En-têtes de signature SasPay manquants.' };
  }

  const trimmedTs = webhookTimestamp.trim();
  if (!/^\d{9,13}$/.test(trimmedTs)) {
    return { valid: false, reason: 'Horodatage webhook SasPay invalide.' };
  }

  const tsNum = Number(trimmedTs);
  const tsSec = tsNum > 1e12 ? Math.floor(tsNum / 1000) : tsNum;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsSec) > toleranceSec) {
    return { valid: false, reason: 'Webhook SasPay expiré (hors fenêtre de tolérance).' };
  }

  const signedContent = `${trimmedTs}.${rawBody.toString('utf8')}`;
  const expectedHex = crypto
    .createHmac('sha256', secret.trim())
    .update(signedContent, 'utf8')
    .digest('hex')
    .toLowerCase();

  let provided = webhookSignature.trim().toLowerCase();
  if (provided.startsWith('sha256=')) {
    provided = provided.slice(7);
  }
  if (!/^[0-9a-f]{64}$/.test(provided)) {
    return { valid: false, reason: 'Format de signature SasPay invalide.' };
  }

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: true };
  }

  return { valid: false, reason: 'Signature HMAC SasPay refusée.' };
}

export function isAllowedSaspayEventType(eventType: string): boolean {
  return ALLOWED_SASPAY_EVENTS.has(eventType);
}

export function recordSaspayWebhookEvent(
  event: Omit<SaspayEventRecord, 'receivedAt' | 'synced'>,
  dedupKey: string
): { duplicate: boolean; record?: SaspayEventRecord } {
  if (dedupKey && seenWebhookIds.has(dedupKey)) {
    return { duplicate: true };
  }
  if (dedupKey) {
    if (seenWebhookIds.size >= MAX_SEEN_IDS) {
      const oldest = seenWebhookIds.keys().next().value;
      if (oldest !== undefined) seenWebhookIds.delete(oldest);
    }
    seenWebhookIds.add(dedupKey);
  }

  const record: SaspayEventRecord = {
    ...event,
    receivedAt: new Date().toISOString(),
    synced: false,
  };
  recentEvents.unshift(record);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.length = MAX_RECENT_EVENTS;
  }
  return { duplicate: false, record };
}

export function listRecentSaspayEvents(): SaspayEventRecord[] {
  return recentEvents.map((e) => ({ ...e }));
}

export function markSaspayEventSynced(eventId: string): boolean {
  const found = recentEvents.find((e) => e.id === eventId);
  if (!found) return false;
  found.synced = true;
  return true;
}

interface SaspayRemoteSession {
  id?: unknown;
  reference?: unknown;
  status?: unknown;
  payment_status?: unknown;
  email?: unknown;
  customer_email?: unknown;
  customer?: { email?: unknown };
  metadata?: { uid?: unknown; email?: unknown; tier?: unknown };
}

function isPaidStatus(value: unknown): boolean {
  return typeof value === 'string' && PAID_STATUSES.has(value.trim().toUpperCase());
}

function sessionMatchesOwner(item: SaspayRemoteSession, cleanUid: string, cleanEmail: string): boolean {
  const metaUid = typeof item.metadata?.uid === 'string' ? item.metadata.uid.trim() : '';
  if (cleanUid && metaUid && metaUid === cleanUid) return true;
  const candidates = [
    item.metadata?.email,
    item.customer?.email,
    item.customer_email,
    item.email,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().toLowerCase() === cleanEmail && cleanEmail) {
      return true;
    }
  }
  return false;
}

function extractTierFromSession(item: SaspayRemoteSession): SaspayPlanTier {
  return isValidSaspayTier(item.metadata?.tier) ? item.metadata.tier : 'essentiel';
}

export async function findConfirmedSaspayPayment(params: {
  uid: string;
  email: string;
  sessionId?: string;
  paymentId?: string;
}): Promise<{ found: boolean; tier: SaspayPlanTier | null; source: 'webhook' | 'api' | 'none' }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanUid = params.uid.trim();
  if (!cleanEmail && !cleanUid) return { found: false, tier: null, source: 'none' };

  const cleanSessionId = isValidSaspayResourceId(params.sessionId) ? params.sessionId.trim() : '';
  const cleanPaymentId = isValidSaspayResourceId(params.paymentId) ? params.paymentId.trim() : '';

  // 1. Check signature-verified webhook receipts first (always enforcing ownership)
  const webhookHit = recentEvents.find((e) => {
    if (!POSITIVE_SASPAY_EVENTS.has(e.eventType)) return false;
    const ownerOk =
      (cleanUid && e.customerUid === cleanUid) ||
      (cleanEmail && e.customerEmail.toLowerCase() === cleanEmail);
    if (!ownerOk) return false;
    if (cleanSessionId && e.sessionId && e.sessionId === cleanSessionId) return true;
    if (cleanPaymentId && (e.id === cleanPaymentId || e.reference === cleanPaymentId)) return true;
    return !cleanSessionId && !cleanPaymentId ? true : ownerOk;
  });
  if (webhookHit) {
    return { found: true, tier: webhookHit.tier || 'essentiel', source: 'webhook' };
  }

  // 2. Reconcile against SasPay REST API if configured
  const apiKey = (process.env.SASPAY_API_KEY || '').trim();
  if (!apiKey) return { found: false, tier: null, source: 'none' };
  const headers = { Authorization: `Bearer ${apiKey}` };
  const baseUrl = getSaspayApiBaseUrl();

  // 2a. Specific checkout session lookup (if provided)
  if (cleanSessionId) {
    try {
      const resp = await fetch(`${baseUrl}/checkout-sessions/${encodeURIComponent(cleanSessionId)}/`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const body = (await resp.json()) as { data?: SaspayRemoteSession } & SaspayRemoteSession;
        const item: SaspayRemoteSession = body.data && typeof body.data === 'object' ? body.data : body;
        let paid = isPaidStatus(item.status) || isPaidStatus(item.payment_status);

        if (!paid && sessionMatchesOwner(item, cleanUid, cleanEmail)) {
          const statusResp = await fetch(
            `${baseUrl}/checkout-sessions/${encodeURIComponent(cleanSessionId)}/status/`,
            { method: 'GET', headers, signal: AbortSignal.timeout(8000) }
          );
          if (statusResp.ok) {
            const sBody = (await statusResp.json()) as {
              status?: unknown;
              payment_status?: unknown;
              data?: { status?: unknown; payment_status?: unknown };
            };
            paid =
              isPaidStatus(sBody.status) ||
              isPaidStatus(sBody.payment_status) ||
              isPaidStatus(sBody.data?.status) ||
              isPaidStatus(sBody.data?.payment_status);
          }
        }

        if (paid && sessionMatchesOwner(item, cleanUid, cleanEmail)) {
          return { found: true, tier: extractTierFromSession(item), source: 'api' };
        }
      }
    } catch {
      // Fall through to additional checks
    }
  }

  // 2b. Specific payment verify lookup (if provided)
  if (cleanPaymentId) {
    try {
      const resp = await fetch(`${baseUrl}/payments/${encodeURIComponent(cleanPaymentId)}/verify/`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (resp.ok) {
        const body = (await resp.json()) as { data?: SaspayRemoteSession } & SaspayRemoteSession;
        const item: SaspayRemoteSession = body.data && typeof body.data === 'object' ? body.data : body;
        const paid = isPaidStatus(item.status) || isPaidStatus(item.payment_status);
        if (paid && sessionMatchesOwner(item, cleanUid, cleanEmail)) {
          return { found: true, tier: extractTierFromSession(item), source: 'api' };
        }
      }
    } catch {
      // Fall through to recent sessions scan
    }
  }

  // 2c. Recent checkout sessions scan matching authenticated user's UID or email
  try {
    const resp = await fetch(`${baseUrl}/checkout-sessions/?page=1&page_size=25`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return { found: false, tier: null, source: 'none' };
    const body = (await resp.json()) as {
      data?: SaspayRemoteSession[] | { results?: SaspayRemoteSession[] };
      results?: SaspayRemoteSession[];
    };
    const items = Array.isArray(body.data)
      ? body.data
      : Array.isArray(body.data?.results)
        ? body.data.results
        : Array.isArray(body.results)
          ? body.results
          : [];

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (!sessionMatchesOwner(item, cleanUid, cleanEmail)) continue;
      if (isPaidStatus(item.status) || isPaidStatus(item.payment_status)) {
        return { found: true, tier: extractTierFromSession(item), source: 'api' };
      }
    }
  } catch {
    return { found: false, tier: null, source: 'none' };
  }

  return { found: false, tier: null, source: 'none' };
}

export async function recordSaspayEventToSupabaseIfConfigured(params: {
  idempotencyKey: string;
  eventType: string;
  programId: SaspayProgramId | null;
  planTier: SaspayPlanTier | null;
  customerEmail: string;
  currency: SaspayCurrency | null;
  amountMinor: number | null;
}): Promise<void> {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceKey || !supabaseUrl.startsWith('https://')) return;

  const emailHash = params.customerEmail
    ? crypto.createHash('sha256').update(params.customerEmail.trim().toLowerCase()).digest('hex')
    : null;

  const mappedEvent =
    params.eventType === 'transaction.success'
      ? 'payment.succeeded'
      : params.eventType === 'transaction.failed'
        ? 'payment.failed'
        : params.eventType === 'transaction.cancelled' || params.eventType === 'transaction.canceled'
          ? 'subscription.canceled'
          : '';

  if (!mappedEvent) return;

  try {
    await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/payment_events`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify({
        idempotency_key: params.idempotencyKey,
        provider: 'saspay',
        event_type: mappedEvent,
        program: params.programId,
        plan_tier: params.planTier,
        amount_minor: params.amountMinor,
        currency: params.currency === 'XOF' ? 'XOF' : null,
        status: 'verified',
        customer_email_hash: emailHash,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Optional secondary persistence; never fail webhook acknowledgment
  }
}
