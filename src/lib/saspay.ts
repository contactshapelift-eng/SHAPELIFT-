import { User } from 'firebase/auth';
import { PlanTier, ProgramId } from '../types/app';

export type SaspayCurrency = 'XOF' | 'XAF';

export interface SaspayPublicConfig {
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  defaultCurrency: SaspayCurrency;
}

export interface SaspayWebhookEventRecord {
  id: string;
  reference: string | null;
  sessionId: string | null;
  eventType: string;
  tier: PlanTier | null;
  programId: ProgramId | null;
  amountLabel: string | null;
  currency: SaspayCurrency | null;
  customerEmail: string;
  customerUid: string | null;
  receivedAt: string;
  synced: boolean;
}

export function isSafeSaspayUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'saspay.me' || host.endsWith('.saspay.me');
  } catch {
    return false;
  }
}

export async function fetchSaspayPublicConfig(): Promise<SaspayPublicConfig> {
  try {
    const res = await fetch('/api/payments/saspay/config');
    if (!res.ok) {
      throw new Error('config unavailable');
    }
    return (await res.json()) as SaspayPublicConfig;
  } catch {
    return {
      configured: false,
      sandbox: false,
      webhookConfigured: false,
      defaultCurrency: 'XOF',
    };
  }
}

export async function createSaspayCheckoutSession(
  user: User,
  tier: PlanTier,
  currency?: SaspayCurrency
): Promise<{ ok: boolean; checkoutUrl?: string; sessionId?: string; error?: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/payments/saspay/checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(currency ? { tier, currency } : { tier }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      checkoutUrl?: string;
      sessionId?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.checkoutUrl || !isSafeSaspayUrl(data.checkoutUrl)) {
      return {
        ok: false,
        error:
          data.error ||
          'Impossible de préparer le paiement SasPay pour le moment. Utilise le lien direct ou un code d’accès.',
      };
    }
    return { ok: true, checkoutUrl: data.checkoutUrl, sessionId: data.sessionId };
  } catch {
    return {
      ok: false,
      error: 'Connexion au serveur de paiement impossible pour le moment.',
    };
  }
}

export async function verifySaspayPayment(
  user: User,
  opts?: { sessionId?: string; paymentId?: string }
): Promise<{
  ok: boolean;
  found: boolean;
  tier?: PlanTier;
  message: string;
}> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/payments/saspay/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionId: opts?.sessionId || undefined,
        paymentId: opts?.paymentId || undefined,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      found?: boolean;
      tier?: PlanTier;
      message?: string;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      found: Boolean(data.found),
      tier: data.tier,
      message:
        data.message ||
        data.error ||
        'Aucun paiement SasPay confirmé trouvé pour ton compte pour le moment.',
    };
  } catch {
    return {
      ok: false,
      found: false,
      message: 'Impossible de vérifier ton paiement SasPay pour le moment.',
    };
  }
}

export async function fetchAdminSaspayEvents(user: User): Promise<SaspayWebhookEventRecord[]> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/saspay/events', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: SaspayWebhookEventRecord[] };
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

export async function markAdminSaspayEventSynced(user: User, eventId: string): Promise<boolean> {
  try {
    const token = await user.getIdToken();
    const res = await fetch(`/api/admin/saspay/events/${encodeURIComponent(eventId)}/synced`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function testAdminSaspayConnection(user: User): Promise<{
  ok: boolean;
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  defaultCurrency: SaspayCurrency;
  message: string;
}> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/saspay/test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      sandbox?: boolean;
      webhookConfigured?: boolean;
      defaultCurrency?: SaspayCurrency;
      message?: string;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      configured: Boolean(data.configured),
      sandbox: Boolean(data.sandbox),
      webhookConfigured: Boolean(data.webhookConfigured),
      defaultCurrency: data.defaultCurrency === 'XAF' ? 'XAF' : 'XOF',
      message:
        data.message || data.error || 'Impossible de tester la connexion SasPay pour le moment.',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      sandbox: false,
      webhookConfigured: false,
      defaultCurrency: 'XOF',
      message: 'Erreur réseau lors du test de connexion SasPay.',
    };
  }
}
