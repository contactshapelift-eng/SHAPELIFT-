// Whop API v1 & Standard Webhooks integration (Node v22 native TypeScript)
// Documentation: https://docs.whop.com/developer/payments/overview
// All private secrets (WHOP_API_KEY, WHOP_WEBHOOK_SECRET) remain strictly server-side.
// Never log customer emails or raw payment payloads.

import crypto from 'crypto';

export type WhopPlanTier = 'essentiel' | 'transformation' | 'premium' | 'club';
export type WhopProgramId = 'objectif-forme-30' | 'minceur-maison-90';

export interface WhopEventRecord {
  id: string;
  eventType: string;
  tier: WhopPlanTier | null;
  programId: WhopProgramId | null;
  planId: string | null;
  amountLabel: string | null;
  customerEmail: string;
  receivedAt: string;
  synced: boolean;
}

const VALID_TIERS: WhopPlanTier[] = ['essentiel', 'transformation', 'premium', 'club'];
const PLAN_ENV_KEYS: Record<WhopPlanTier, string> = {
  essentiel: 'WHOP_PLAN_ESSENTIEL',
  transformation: 'WHOP_PLAN_TRANSFORMATION',
  premium: 'WHOP_PLAN_PREMIUM',
  club: 'WHOP_PLAN_CLUB',
};

const ALLOWED_WHOP_EVENTS = new Set<string>([
  'payment.succeeded',
  'payment.failed',
  'payment.refunded',
  'payment.pending',
  'membership.activated',
  'membership.went_valid',
  'membership.deactivated',
  'membership.went_invalid',
  'membership.updated',
]);

const POSITIVE_WHOP_EVENTS = new Set<string>([
  'payment.succeeded',
  'membership.activated',
  'membership.went_valid',
]);

const seenWebhookIds = new Set<string>();
const recentEvents: WhopEventRecord[] = [];
const MAX_SEEN_IDS = 2000;
const MAX_RECENT_EVENTS = 200;

export function isValidWhopTier(value: unknown): value is WhopPlanTier {
  return typeof value === 'string' && VALID_TIERS.includes(value as WhopPlanTier);
}

export function isValidWhopPlanId(value: unknown): value is string {
  return typeof value === 'string' && /^plan_[a-zA-Z0-9_-]{3,80}$/.test(value.trim());
}

export function isSafeWhopCheckoutUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'whop.com' || host.endsWith('.whop.com');
  } catch {
    return false;
  }
}

export function programForTier(tier: WhopPlanTier): WhopProgramId {
  return tier === 'essentiel' ? 'objectif-forme-30' : 'minceur-maison-90';
}

export function getWhopApiBaseUrl(): string {
  return process.env.WHOP_SANDBOX === 'true'
    ? 'https://sandbox-api.whop.com/api/v1'
    : 'https://api.whop.com/api/v1';
}

export function isWhopApiConfigured(): boolean {
  return Boolean((process.env.WHOP_API_KEY || '').trim() && (process.env.WHOP_COMPANY_ID || '').trim());
}

export function isWhopWebhookConfigured(): boolean {
  return Boolean((process.env.WHOP_WEBHOOK_SECRET || '').trim());
}

export function getEnvPlanIdForTier(tier: WhopPlanTier): string {
  const raw = (process.env[PLAN_ENV_KEYS[tier]] || '').trim();
  return isValidWhopPlanId(raw) ? raw : '';
}

export function resolveTierFromPlanId(planId: string | null | undefined): WhopPlanTier | null {
  if (!planId) return null;
  const clean = planId.trim();
  for (const tier of VALID_TIERS) {
    if (getEnvPlanIdForTier(tier) === clean) return tier;
  }
  return null;
}

export function getWhopPublicConfig() {
  return {
    configured: isWhopApiConfigured(),
    sandbox: process.env.WHOP_SANDBOX === 'true',
    webhookConfigured: isWhopWebhookConfigured(),
    plansConfigured: {
      essentiel: Boolean(getEnvPlanIdForTier('essentiel')),
      transformation: Boolean(getEnvPlanIdForTier('transformation')),
      premium: Boolean(getEnvPlanIdForTier('premium')),
      club: Boolean(getEnvPlanIdForTier('club')),
    },
  };
}

export async function testWhopApiConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  message: string;
}> {
  const configured = isWhopApiConfigured();
  const sandbox = process.env.WHOP_SANDBOX === 'true';
  const webhookConfigured = isWhopWebhookConfigured();
  const apiKey = (process.env.WHOP_API_KEY || '').trim();
  const companyId = (process.env.WHOP_COMPANY_ID || '').trim();

  if (!configured || !apiKey || !companyId) {
    return {
      ok: false,
      configured: false,
      sandbox,
      webhookConfigured,
      message:
        'Variables WHOP_API_KEY et/ou WHOP_COMPANY_ID manquantes côté serveur. Ajoute-les dans les variables d’environnement de ton hébergeur.',
    };
  }

  try {
    const resp = await fetch(`${getWhopApiBaseUrl()}/memberships?first=1`, {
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
        message: webhookConfigured
          ? `Connexion API Whop réussie (${sandbox ? 'Sandbox' : 'Production'}) et signature webhook configurée.`
          : `Connexion API Whop réussie (${sandbox ? 'Sandbox' : 'Production'}). Pense à ajouter WHOP_WEBHOOK_SECRET pour activer les webhooks.`,
      };
    }
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        configured: true,
        sandbox,
        webhookConfigured,
        message: `Clé WHOP_API_KEY refusée par Whop (code ${resp.status}). Vérifie la clé et ses autorisations.`,
      };
    }
    return {
      ok: false,
      configured: true,
      sandbox,
      webhookConfigured,
      message: `Réponse inattendue de Whop (code ${resp.status}).`,
    };
  } catch {
    return {
      ok: false,
      configured: true,
      sandbox,
      webhookConfigured,
      message: 'Impossible de joindre l’API Whop pour le moment (délai dépassé ou erreur réseau).',
    };
  }
}

export function buildTrustedRedirectUrl(reqHost: string | undefined, tier: WhopPlanTier): string {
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
  return `${base}/?payment=whop_return&tier=${encodeURIComponent(tier)}`;
}

export async function createWhopCheckoutConfiguration(params: {
  planId: string;
  uid: string;
  tier: WhopPlanTier;
  programId: WhopProgramId;
  redirectUrl: string;
}): Promise<{ ok: boolean; checkoutUrl?: string; checkoutConfigurationId?: string; error?: string }> {
  const apiKey = (process.env.WHOP_API_KEY || '').trim();
  const companyId = (process.env.WHOP_COMPANY_ID || '').trim();
  if (!apiKey || !companyId) {
    return {
      ok: false,
      error: 'Whop n’est pas encore configuré côté serveur (WHOP_API_KEY et WHOP_COMPANY_ID requis).',
    };
  }
  if (!isValidWhopPlanId(params.planId)) {
    return { ok: false, error: 'Identifiant de plan Whop invalide pour cette offre.' };
  }

  try {
    const resp = await fetch(`${getWhopApiBaseUrl()}/checkout_configurations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        account_id: companyId,
        variant_id: params.planId,
        plan_id: params.planId,
        redirect_url: params.redirectUrl,
        metadata: {
          uid: params.uid,
          tier: params.tier,
          program_id: params.programId,
        },
      }),
    });

    if (!resp.ok) {
      return {
        ok: false,
        error: `Whop a refusé la création du paiement (code ${resp.status}). Vérifie tes identifiants de plan.`,
      };
    }

    const data = (await resp.json()) as {
      id?: unknown;
      purchase_url?: unknown;
      url?: unknown;
    };
    const candidateUrl = typeof data.purchase_url === 'string' ? data.purchase_url : data.url;
    if (!isSafeWhopCheckoutUrl(candidateUrl)) {
      return { ok: false, error: 'URL de paiement Whop invalide retournée par le serveur.' };
    }

    return {
      ok: true,
      checkoutUrl: candidateUrl.trim(),
      checkoutConfigurationId: typeof data.id === 'string' ? data.id : undefined,
    };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de la communication avec Whop.' };
  }
}

// Standard Webhooks verification per docs.whop.com:
// signed_content = `${webhookId}.${webhookTimestamp}.${rawBodyUtf8}`
// Whop secrets start with `ws_` and are used as raw UTF-8 bytes (prefix included).
export function verifyWhopWebhookSignature(params: {
  rawBody: Buffer;
  webhookId: string;
  webhookTimestamp: string;
  webhookSignature: string;
  secret: string;
  toleranceSec?: number;
}): { valid: boolean; reason?: string } {
  const { rawBody, webhookId, webhookTimestamp, webhookSignature, secret } = params;
  const toleranceSec = params.toleranceSec ?? 300;

  if (!webhookId || !webhookTimestamp || !webhookSignature || !secret) {
    return { valid: false, reason: 'En-têtes de signature Whop manquants.' };
  }

  if (!/^\d{9,13}$/.test(webhookTimestamp.trim())) {
    return { valid: false, reason: 'Horodatage webhook invalide.' };
  }

  const tsNum = Number(webhookTimestamp.trim());
  const tsSec = tsNum > 1e12 ? Math.floor(tsNum / 1000) : tsNum;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsSec) > toleranceSec) {
    return { valid: false, reason: 'Webhook expiré (hors fenêtre de tolérance).' };
  }

  const trimmedSecret = secret.trim();
  const keyBytes = trimmedSecret.startsWith('whsec_')
    ? Buffer.from(trimmedSecret.slice(6), 'base64')
    : Buffer.from(trimmedSecret, 'utf8');

  const signedContent = `${webhookId.trim()}.${webhookTimestamp.trim()}.${rawBody.toString('utf8')}`;
  const expectedB64 = crypto.createHmac('sha256', keyBytes).update(signedContent, 'utf8').digest('base64');
  const expectedBuf = Buffer.from(expectedB64, 'utf8');

  const signatures = webhookSignature
    .trim()
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const entry of signatures) {
    const commaIdx = entry.indexOf(',');
    if (commaIdx <= 0) continue;
    const version = entry.slice(0, commaIdx);
    const sigValue = entry.slice(commaIdx + 1);
    if (version !== 'v1' || !sigValue) continue;
    const providedBuf = Buffer.from(sigValue, 'utf8');
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'Signature HMAC Whop refusée.' };
}

export function isAllowedWhopEventType(eventType: string): boolean {
  return ALLOWED_WHOP_EVENTS.has(eventType);
}

export function recordWhopWebhookEvent(
  event: Omit<WhopEventRecord, 'receivedAt' | 'synced'>,
  dedupKey: string
): { duplicate: boolean; record?: WhopEventRecord } {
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

  const record: WhopEventRecord = {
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

export function listRecentWhopEvents(): WhopEventRecord[] {
  return recentEvents.map((e) => ({ ...e }));
}

export function markWhopEventSynced(eventId: string): boolean {
  const found = recentEvents.find((e) => e.id === eventId);
  if (!found) return false;
  found.synced = true;
  return true;
}

export async function findActiveWhopMembershipByEmail(
  email: string
): Promise<{ found: boolean; tier: WhopPlanTier | null; source: 'webhook' | 'api' | 'none' }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { found: false, tier: null, source: 'none' };

  // 1. Check verified webhook receipts first
  const webhookHit = recentEvents.find(
    (e) =>
      POSITIVE_WHOP_EVENTS.has(e.eventType) &&
      e.customerEmail.toLowerCase() === cleanEmail
  );
  if (webhookHit) {
    return { found: true, tier: webhookHit.tier || 'essentiel', source: 'webhook' };
  }

  // 2. Reconcile against Whop REST API if configured
  const apiKey = (process.env.WHOP_API_KEY || '').trim();
  if (!apiKey) return { found: false, tier: null, source: 'none' };

  try {
    const resp = await fetch(
      `${getWhopApiBaseUrl()}/memberships?order=created_at&direction=desc&first=30`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
      }
    );
    if (!resp.ok) return { found: false, tier: null, source: 'none' };

    const body = (await resp.json()) as {
      data?: Array<{
        status?: string;
        valid?: boolean;
        email?: string;
        user?: { email?: string };
        plan?: { id?: string };
        plan_id?: string;
        variant_id?: string;
        metadata?: { tier?: string };
      }>;
    };

    const items = Array.isArray(body.data) ? body.data : [];
    for (const item of items) {
      const mEmail = (item.user?.email || item.email || '').trim().toLowerCase();
      if (mEmail !== cleanEmail) continue;
      const status = (item.status || '').toLowerCase();
      const isActive =
        item.valid === true ||
        status === 'active' ||
        status === 'trialing' ||
        status === 'completed' ||
        status === 'paid';
      if (!isActive) continue;

      const planId = item.variant_id || item.plan_id || item.plan?.id || '';
      const tier = isValidWhopTier(item.metadata?.tier)
        ? item.metadata.tier
        : resolveTierFromPlanId(planId) || 'essentiel';
      return { found: true, tier, source: 'api' };
    }
  } catch {
    return { found: false, tier: null, source: 'none' };
  }

  return { found: false, tier: null, source: 'none' };
}

export async function recordWhopEventToSupabaseIfConfigured(params: {
  idempotencyKey: string;
  eventType: string;
  programId: WhopProgramId | null;
  planTier: WhopPlanTier | null;
  customerEmail: string;
  currency: 'EUR' | 'XOF' | null;
  amountMinor: number | null;
}): Promise<void> {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceKey || !supabaseUrl.startsWith('https://')) return;

  const emailHash = params.customerEmail
    ? crypto.createHash('sha256').update(params.customerEmail.trim().toLowerCase()).digest('hex')
    : null;

  const mappedEvent =
    params.eventType === 'membership.activated' || params.eventType === 'membership.went_valid'
      ? 'payment.succeeded'
      : params.eventType === 'membership.deactivated' || params.eventType === 'membership.went_invalid'
        ? 'subscription.canceled'
        : params.eventType === 'membership.updated'
          ? 'subscription.renewed'
          : params.eventType;

  if (
    ![
      'payment.succeeded',
      'payment.failed',
      'payment.refunded',
      'subscription.renewed',
      'subscription.canceled',
    ].includes(mappedEvent)
  ) {
    return;
  }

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
        provider: 'whop',
        event_type: mappedEvent,
        program: params.programId,
        plan_tier: params.planTier,
        amount_minor: params.amountMinor,
        currency: params.currency,
        status: 'verified',
        customer_email_hash: emailHash,
      }),
    });
  } catch {
    // Optional secondary persistence; never fail webhook acknowledgment
  }
}
