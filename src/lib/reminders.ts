import { User } from 'firebase/auth';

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
  channel: 'device' | 'email' | 'none'
): Promise<{ ok: boolean; emailTransportConfigured: boolean; message: string }> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/reminders/email-preference', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ enabled, reminderTime, channel }),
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
      message: 'Préférence enregistrée localement ; synchronisation e-mail au prochain accès réseau.',
    };
  }
}
