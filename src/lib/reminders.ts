import { User } from 'firebase/auth';
import { ReminderTone } from '../types/app';

export const COMMON_TIMEZONES: { value: string; label: string }[] = [
  { value: 'Europe/Paris', label: 'Paris / Bruxelles / Genève (CET)' },
  { value: 'Africa/Abidjan', label: 'Abidjan / Dakar / Lomé (GMT)' },
  { value: 'Africa/Porto-Novo', label: 'Cotonou / Douala / Kinshasa (WAT)' },
  { value: 'Africa/Casablanca', label: 'Casablanca / Rabat (WET)' },
  { value: 'America/Montreal', label: 'Montréal / Toronto (EST)' },
  { value: 'Indian/Reunion', label: 'La Réunion / Maurice (GET)' },
  { value: 'America/Martinique', label: 'Antilles / Guyane (AST)' },
];

export const REMINDER_TONE_OPTIONS: {
  id: ReminderTone;
  label: string;
  sample: string;
}[] = [
  {
    id: 'doux',
    label: 'Doux & apaisant',
    sample: 'Un petit signe calme, sans pression.',
  },
  {
    id: 'equilibre',
    label: 'Équilibré',
    sample: 'Rappel concret de tes repas et habitudes.',
  },
  {
    id: 'motivant',
    label: 'Motivant',
    sample: 'Un coup de pouce dynamique pour lancer la routine.',
  },
];

export function detectUserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.length <= 64) return tz;
  } catch {
    // Fallback below
  }
  return 'Europe/Paris';
}

export function isDeviceNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getDeviceNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export async function requestDeviceNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export async function sendDeviceReminderNotification(
  title = 'SHAPELIFT — Mon Jardin',
  body = 'Un petit instant pour toi : viens nourrir ton jardin à ton rythme.'
): Promise<boolean> {
  if (!isDeviceNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'shapelift-daily-reminder',
        });
        return true;
      }
    }
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'shapelift-daily-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

export function downloadDailyReminderIcs(reminderTime: string, displayName: string): void {
  const [hourStr, minStr] = (reminderTime || '08:30').split(':');
  const h = String(Number(hourStr) || 8).padStart(2, '0');
  const m = String(Number(minStr) || 30).padStart(2, '0');
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dtStart = `${y}${mo}${d}T${h}${m}00`;
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SHAPELIFT//Mon Jardin//FR',
    'BEGIN:VEVENT',
    `UID:shapelift-reminder-${Date.now()}@shapelift.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:Mon Jardin Shapelift — Moment bien-être (${displayName})`,
    'DESCRIPTION:Prends quelques minutes à ton rythme pour arroser ton jardin Shapelift.',
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:C’est l’heure douce de ton jardin Shapelift.',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rappel-shapelift-mon-jardin.ics';
  a.click();
  URL.revokeObjectURL(url);
}

export async function syncEmailReminderPreference(
  user: User,
  enabled: boolean,
  reminderTime: string,
  channel: 'device' | 'email' | 'none',
  extra?: {
    displayName?: string;
    timezone?: string;
    tone?: ReminderTone;
  }
): Promise<{ ok: boolean; emailTransportConfigured: boolean; message: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/reminders/email-preference', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        enabled,
        reminderTime,
        channel,
        displayName: extra?.displayName || user.displayName || 'amie',
        timezone: extra?.timezone || detectUserTimezone(),
        tone: extra?.tone || 'equilibre',
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      emailTransportConfigured?: boolean;
      message?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      emailTransportConfigured: Boolean(data.emailTransportConfigured),
      message:
        data.message ||
        'Préférence de rappel enregistrée sur ton espace personnel.',
    };
  } catch {
    return {
      ok: false,
      emailTransportConfigured: false,
      message: 'Préférence enregistrée localement ; synchronisation au prochain accès réseau.',
    };
  }
}

export async function sendTestReminderEmail(
  user: User,
  displayName: string,
  tone: ReminderTone
): Promise<{ ok: boolean; sent: boolean; message: string; preview?: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/reminders/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ displayName, tone }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      sent?: boolean;
      message?: string;
      preview?: string;
      error?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      sent: Boolean(data.sent),
      message: data.message || data.error || 'Test de rappel terminé.',
      preview: data.preview,
    };
  } catch {
    return {
      ok: false,
      sent: false,
      message: 'Impossible de joindre le serveur pour envoyer le test.',
    };
  }
}

export interface AdminReminderCampaign {
  enabled: boolean;
  defaultTime: string;
  subject: string;
  messageBody: string;
  updatedAt?: string;
}

export interface AdminDispatchSummary {
  checked: number;
  due: number;
  sent: number;
  skippedAlreadySent: number;
  failed: number;
  emailTransportConfigured: boolean;
  dryRun: boolean;
  executedAt: string;
}

export interface AdminSchedulerStatus {
  activeInMemorySubscribers: number;
  emailTransportConfigured: boolean;
  cronSecretConfigured: boolean;
  inProcessSchedulerRunning: boolean;
  campaign: AdminReminderCampaign;
  lastDispatch: AdminDispatchSummary | null;
}

export async function fetchAdminReminderStatus(user: User): Promise<AdminSchedulerStatus | null> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/reminders/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as AdminSchedulerStatus;
  } catch {
    return null;
  }
}

export async function saveAdminReminderCampaign(
  user: User,
  patch: Partial<AdminReminderCampaign>
): Promise<{ ok: boolean; campaign?: AdminReminderCampaign; error?: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/reminders/campaign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      campaign?: AdminReminderCampaign;
      error?: string;
    };
    return { ok: Boolean(res.ok && data.ok), campaign: data.campaign, error: data.error };
  } catch {
    return { ok: false, error: 'Erreur réseau lors de la sauvegarde.' };
  }
}

export async function triggerAdminReminderDispatch(
  user: User,
  options: { dryRun: boolean; forceAll: boolean }
): Promise<{ ok: boolean; summary?: AdminDispatchSummary; error?: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/reminders/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(options),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      summary?: AdminDispatchSummary;
      error?: string;
    };
    return { ok: Boolean(res.ok && data.ok), summary: data.summary, error: data.error };
  } catch {
    return { ok: false, error: 'Erreur réseau lors du déclenchement.' };
  }
}
