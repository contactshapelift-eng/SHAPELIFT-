import { User } from 'firebase/auth';
import { PlanTier, ProgramId } from '../types/app';

export interface WhopPublicConfig {
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  plansConfigured: Record<PlanTier, boolean>;
}

export interface WhopWebhookEventRecord {
  id: string;
  eventType: string;
  tier: PlanTier | null;
  programId: ProgramId | null;
  planId: string | null;
  amountLabel: string | null;
  customerEmail: string;
  receivedAt: string;
  synced: boolean;
}

export function isSafeWhopUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'whop.com' || host.endsWith('.whop.com');
  } catch {
    return false;
  }
}

export async function fetchWhopPublicConfig(): Promise<WhopPublicConfig> {
  try {
    const res = await fetch('/api/payments/whop/config');
    if (!res.ok) {
      throw new Error('config unavailable');
    }
    return (await res.json()) as WhopPublicConfig;
  } catch {
    return {
      configured: false,
      sandbox: false,
      webhookConfigured: false,
      plansConfigured: {
        essentiel: false,
        transformation: false,
        premium: false,
        club: false,
      },
    };
  }
}

export async function createWhopCheckoutSession(
  user: User,
  tier: PlanTier
): Promise<{ ok: boolean; checkoutUrl?: string; error?: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/payments/whop/checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ tier }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      checkoutUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.checkoutUrl || !isSafeWhopUrl(data.checkoutUrl)) {
      return {
        ok: false,
        error:
          data.error ||
          'Impossible de préparer le paiement Whop pour le moment. Utilise le lien direct ou un code d’accès.',
      };
    }
    return { ok: true, checkoutUrl: data.checkoutUrl };
  } catch {
    return {
      ok: false,
      error: 'Connexion au serveur de paiement impossible pour le moment.',
    };
  }
}

export async function verifyWhopMembership(
  user: User
): Promise<{
  ok: boolean;
  found: boolean;
  tier?: PlanTier;
  message: string;
}> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/payments/whop/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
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
        'Aucun paiement Whop confirmé trouvé pour ton adresse e-mail pour le moment.',
    };
  } catch {
    return {
      ok: false,
      found: false,
      message: 'Impossible de vérifier ton paiement Whop pour le moment.',
    };
  }
}

export async function fetchAdminWhopEvents(user: User): Promise<WhopWebhookEventRecord[]> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/whop/events', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: WhopWebhookEventRecord[] };
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

export async function markAdminWhopEventSynced(user: User, eventId: string): Promise<boolean> {
  try {
    const token = await user.getIdToken();
    const res = await fetch(`/api/admin/whop/events/${encodeURIComponent(eventId)}/synced`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function testAdminWhopConnection(user: User): Promise<{
  ok: boolean;
  configured: boolean;
  sandbox: boolean;
  webhookConfigured: boolean;
  message: string;
}> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/whop/test', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      configured?: boolean;
      sandbox?: boolean;
      webhookConfigured?: boolean;
      message?: string;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      configured: Boolean(data.configured),
      sandbox: Boolean(data.sandbox),
      webhookConfigured: Boolean(data.webhookConfigured),
      message:
        data.message || data.error || 'Impossible de tester la connexion Whop pour le moment.',
    };
  } catch {
    return {
      ok: false,
      configured: false,
      sandbox: false,
      webhookConfigured: false,
      message: 'Erreur réseau lors du test de connexion Whop.',
    };
  }
}
