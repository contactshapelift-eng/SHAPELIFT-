// Node v22 native TypeScript reminder scheduler & Resend email dispatcher
// Zero PII logged; never reads arbitrary external URLs (hardcoded Resend API host only).

export type ReminderTone = 'doux' | 'motivant' | 'equilibre';

export interface ReminderSubscription {
  uid: string;
  email: string;
  displayName: string;
  reminderTime: string; // HH:MM
  timezone: string; // IANA timezone, e.g. Europe/Paris
  channel: 'device' | 'email' | 'none';
  enabled: boolean;
  tone: ReminderTone;
  lastSentDateKey?: string;
  updatedAt: string;
}

export interface ReminderCampaignTemplate {
  enabled: boolean;
  defaultTime: string;
  subject: string;
  messageBody: string;
  updatedAt: string;
}

export interface DispatchSummary {
  checked: number;
  due: number;
  sent: number;
  skippedAlreadySent: number;
  failed: number;
  emailTransportConfigured: boolean;
  dryRun: boolean;
  executedAt: string;
}

const DEFAULT_MESSAGES: Record<ReminderTone, string[]> = {
  doux: [
    'Bonjour {prenom}, prends quelques minutes calmes aujourd’hui pour nourrir ton jardin SHAPELIFT. Un verre d’eau, un repas paisible ou une respiration douce suffisent déjà.',
    'Coucou {prenom}, ton jardin t’attend sans pression. Avance à ton rythme et note tes petites victoires du jour quand tu es prête.',
  ],
  motivant: [
    'Bonjour {prenom} ! C’est l’heure de ta routine SHAPELIFT. Chaque habitude validée aujourd’hui construit ton énergie de demain.',
    'Belle journée {prenom} ! Prends 2 minutes pour cocher tes repères du jour et lancer ta petite action mouvement ou nutrition.',
  ],
  equilibre: [
    'Bonjour {prenom}, voici ton rappel quotidien SHAPELIFT. Pense à enregistrer tes repas, boire selon ta soif et valider ta routine du jour.',
    'Bonjour {prenom}, un petit pas régulier vaut mieux qu’une journée parfaite. Viens faire le point sur ton tableau de bord du jardin.',
  ],
};

let campaignTemplate: ReminderCampaignTemplate = {
  enabled: true,
  defaultTime: '08:30',
  subject: 'SHAPELIFT — Ton petit rappel quotidien',
  messageBody:
    'Bonjour {prenom}, prends un instant pour toi aujourd’hui : valide tes habitudes et note tes repas dans ton jardin SHAPELIFT, à ton rythme.',
  updatedAt: new Date().toISOString(),
};

const subscriptions = new Map<string, ReminderSubscription>();
let lastDispatchSummary: DispatchSummary | null = null;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('fr-FR', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getZonedClockParts(date: Date, timezone: string): {
  dateKey: string;
  hhmm: string;
  minutesSinceMidnight: number;
} {
  const safeTz = isValidTimezone(timezone) ? timezone : 'Europe/Paris';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = new Map<string, string>();
  for (const p of parts) {
    map.set(p.type, p.value);
  }
  const year = map.get('year') || '2026';
  const month = map.get('month') || '01';
  const day = map.get('day') || '01';
  const rawHour = map.get('hour') || '08';
  const hour = rawHour === '24' ? '00' : rawHour;
  const minute = map.get('minute') || '00';
  return {
    dateKey: `${year}-${month}-${day}`,
    hhmm: `${hour}:${minute}`,
    minutesSinceMidnight: Number(hour) * 60 + Number(minute),
  };
}

function parseHHMM(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '08:30').split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 60 + m;
}

export function isEmailTransportConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || '').trim());
}

export function upsertReminderSubscription(sub: Omit<ReminderSubscription, 'updatedAt' | 'lastSentDateKey'>): void {
  const existing = subscriptions.get(sub.uid);
  if (subscriptions.size >= 10000 && !existing) {
    const oldest = subscriptions.keys().next().value;
    if (oldest !== undefined) subscriptions.delete(oldest);
  }
  subscriptions.set(sub.uid, {
    ...sub,
    lastSentDateKey: existing?.lastSentDateKey,
    updatedAt: new Date().toISOString(),
  });
}

export function getReminderCampaignTemplate(): ReminderCampaignTemplate {
  return { ...campaignTemplate };
}

export function updateReminderCampaignTemplate(patch: Partial<ReminderCampaignTemplate>): ReminderCampaignTemplate {
  campaignTemplate = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : campaignTemplate.enabled,
    defaultTime:
      typeof patch.defaultTime === 'string' && /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(patch.defaultTime)
        ? patch.defaultTime
        : campaignTemplate.defaultTime,
    subject:
      typeof patch.subject === 'string' && patch.subject.trim()
        ? patch.subject.trim().slice(0, 140)
        : campaignTemplate.subject,
    messageBody:
      typeof patch.messageBody === 'string' && patch.messageBody.trim()
        ? patch.messageBody.trim().slice(0, 800)
        : campaignTemplate.messageBody,
    updatedAt: new Date().toISOString(),
  };
  return { ...campaignTemplate };
}

export function getSchedulerStatus(): {
  activeInMemorySubscribers: number;
  emailTransportConfigured: boolean;
  inProcessSchedulerRunning: boolean;
  campaign: ReminderCampaignTemplate;
  lastDispatch: DispatchSummary | null;
} {
  let active = 0;
  for (const s of subscriptions.values()) {
    if (s.enabled && s.channel === 'email' && s.email) active += 1;
  }
  return {
    activeInMemorySubscribers: active,
    emailTransportConfigured: isEmailTransportConfigured(),
    inProcessSchedulerRunning: schedulerTimer !== null,
    campaign: getReminderCampaignTemplate(),
    lastDispatch: lastDispatchSummary ? { ...lastDispatchSummary } : null,
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildReminderMessage(
  displayName: string,
  tone: ReminderTone = 'equilibre',
  customTemplate?: string
): { subject: string; text: string; html: string } {
  const safeName = (displayName || 'amie').trim().slice(0, 60) || 'amie';
  const dayIdx = new Date().getDate();
  const baseBody =
    customTemplate && customTemplate.trim()
      ? customTemplate.trim()
      : DEFAULT_MESSAGES[tone][dayIdx % DEFAULT_MESSAGES[tone].length];

  const textBody = baseBody.replace(/\{prenom\}/gi, safeName);
  const rawAppUrl = (process.env.APP_URL || '').trim();
  const appUrl =
    rawAppUrl && /^https:\/\/[a-zA-Z0-9.-]+/.test(rawAppUrl) && rawAppUrl !== 'MY_APP_URL'
      ? rawAppUrl.replace(/\/+$/, '')
      : '';

  const text = appUrl
    ? `${textBody}\n\nOuvrir mon jardin : ${appUrl}\n\nTu peux modifier ou désactiver ce rappel à tout moment dans Moi → Réglages.`
    : `${textBody}\n\nTu peux modifier ou désactiver ce rappel à tout moment dans Moi → Réglages.`;

  const html = `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#FBFCF6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#07452C;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid rgba(7,69,44,0.12);border-radius:20px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#1B6849;letter-spacing:0.04em;">SHAPELIFT · MON JARDIN</p>
      <p style="margin:0 0 18px;font-size:16px;line-height:1.6;">${escapeHtml(textBody)}</p>
      ${
        appUrl
          ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#07452C;color:#FBFCF6;text-decoration:none;padding:12px 20px;border-radius:12px;font-size:14px;font-weight:600;">Ouvrir ma routine du jour</a></p>`
          : ''
      }
      <p style="margin:0;font-size:12px;color:rgba(7,69,44,0.62);line-height:1.5;">
        Tu reçois ce message car tu as activé les rappels quotidiens dans SHAPELIFT. Tu peux les modifier ou les désactiver à tout moment dans Moi → Réglages.
      </p>
    </div>
  </body>
</html>`;

  return {
    subject: campaignTemplate.subject || 'SHAPELIFT — Ton petit rappel quotidien',
    text,
    html,
  };
}

export async function sendEmailViaResend(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'RESEND_API_KEY non configurée' };
  }
  const from = (process.env.REMINDER_FROM_EMAIL || '').trim() || 'SHAPELIFT <onboarding@resend.dev>';

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });
    if (!resp.ok) {
      return { ok: false, error: `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Erreur réseau Resend' };
  }
}

export async function dispatchDueReminders(options?: {
  now?: Date;
  windowMinutes?: number;
  ignoreTimeWindow?: boolean;
  forceAll?: boolean;
  dryRun?: boolean;
  extraRecipients?: ReminderSubscription[];
}): Promise<DispatchSummary> {
  const now = options?.now ?? new Date();
  const windowMinutes = options?.windowMinutes ?? 10;
  const ignoreTimeWindow = Boolean(options?.ignoreTimeWindow);
  const forceAll = Boolean(options?.forceAll);
  const dryRun = Boolean(options?.dryRun);
  const emailConfigured = isEmailTransportConfigured();

  const merged = new Map<string, ReminderSubscription>();
  for (const [k, v] of subscriptions.entries()) merged.set(k, v);
  if (options?.extraRecipients) {
    for (const r of options.extraRecipients) {
      const existing = merged.get(r.uid);
      merged.set(r.uid, {
        ...r,
        lastSentDateKey: existing?.lastSentDateKey || r.lastSentDateKey,
      });
    }
  }

  let checked = 0;
  let due = 0;
  let sent = 0;
  let skippedAlreadySent = 0;
  let failed = 0;

  if (!campaignTemplate.enabled && !forceAll) {
    const summary: DispatchSummary = {
      checked: merged.size,
      due: 0,
      sent: 0,
      skippedAlreadySent: 0,
      failed: 0,
      emailTransportConfigured: emailConfigured,
      dryRun,
      executedAt: now.toISOString(),
    };
    lastDispatchSummary = summary;
    return summary;
  }

  for (const sub of merged.values()) {
    checked += 1;
    if (!sub.enabled || sub.channel !== 'email' || !sub.email) continue;

    const clock = getZonedClockParts(now, sub.timezone || 'Europe/Paris');
    const targetMinutes = parseHHMM(sub.reminderTime || campaignTemplate.defaultTime);
    const diff = clock.minutesSinceMidnight - targetMinutes;
    const isWithinWindow = diff >= 0 && diff <= windowMinutes;

    if (!forceAll && !ignoreTimeWindow && !isWithinWindow) continue;

    if (!forceAll && sub.lastSentDateKey === clock.dateKey) {
      skippedAlreadySent += 1;
      continue;
    }

    due += 1;
    if (dryRun || !emailConfigured) continue;

    const msg = buildReminderMessage(
      sub.displayName,
      sub.tone || 'equilibre',
      campaignTemplate.messageBody
    );
    const result = await sendEmailViaResend({
      to: sub.email,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });

    if (result.ok) {
      sent += 1;
      const stored = subscriptions.get(sub.uid);
      if (stored) {
        stored.lastSentDateKey = clock.dateKey;
      } else {
        subscriptions.set(sub.uid, { ...sub, lastSentDateKey: clock.dateKey });
      }
    } else {
      failed += 1;
    }
  }

  const summary: DispatchSummary = {
    checked,
    due,
    sent,
    skippedAlreadySent,
    failed,
    emailTransportConfigured: emailConfigured,
    dryRun,
    executedAt: now.toISOString(),
  };
  lastDispatchSummary = summary;
  return summary;
}

export function startInProcessReminderScheduler(intervalMs = 60_000): void {
  if (schedulerTimer !== null) return;
  schedulerTimer = setInterval(() => {
    void dispatchDueReminders({ windowMinutes: 5 }).catch(() => {
      // Never crash the server on a transient reminder tick error
    });
  }, intervalMs);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}
