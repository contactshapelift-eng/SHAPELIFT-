export type PageEventType =
  | 'page_view'
  | 'app_tab_view'
  | 'ebook_cta_click'
  | 'ebook_app_click'
  | 'checkout_whop_click'
  | 'checkout_saspay_click'
  | 'signup_open'
  | 'newsletter_signup';

export type TrackedPageKey =
  | 'accueil'
  | 'ebook'
  | 'methode'
  | 'programmes'
  | 'application'
  | 'blog'
  | 'communaute'
  | 'connexion'
  | 'inscription'
  | 'jardin'
  | 'aujourdhui'
  | 'recettes'
  | 'suivi'
  | 'bibliotheque'
  | 'premium'
  | 'moi';

export type TrafficSource =
  | 'direct'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'google'
  | 'whatsapp'
  | 'youtube'
  | 'email'
  | 'other';

export type DeviceType = 'mobile' | 'desktop';

export interface PageEventRecord {
  id: string;
  event: PageEventType;
  page: TrackedPageKey;
  source: TrafficSource;
  device: DeviceType;
  sessionHash: string;
  dateKey: string;
  createdAt?: unknown;
}

export const PUBLIC_PAGE_KEYS: TrackedPageKey[] = [
  'accueil',
  'ebook',
  'methode',
  'programmes',
  'application',
  'blog',
  'communaute',
  'connexion',
  'inscription',
];

export const APP_TAB_KEYS: TrackedPageKey[] = [
  'jardin',
  'aujourdhui',
  'recettes',
  'suivi',
  'bibliotheque',
  'premium',
  'moi',
  'communaute',
];

export const PAGE_LABELS: Record<TrackedPageKey, string> = {
  accueil: 'Accueil',
  ebook: 'Page Ebook (7 €)',
  methode: 'Notre méthode',
  programmes: 'Programmes',
  application: 'Présentation app',
  blog: 'Blog & articles',
  communaute: 'Communauté',
  connexion: 'Connexion',
  inscription: 'Inscription',
  jardin: 'Mon Jardin',
  aujourdhui: 'Aujourd’hui',
  recettes: 'Recettes & repas',
  suivi: 'Suivi & bilans',
  bibliotheque: 'Bibliothèque',
  premium: 'Premium',
  moi: 'Coach & Profil',
};

export const SOURCE_LABELS: Record<TrafficSource, string> = {
  direct: 'Accès direct',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  google: 'Google',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  email: 'Email / Newsletter',
  other: 'Autre source',
};

const SESSION_STORAGE_ID = 'sl_session_id';
const SESSION_STORAGE_SOURCE = 'sl_traffic_source';
const dedupTimestamps = new Map<string, number>();

export function getDateKeyOffset(daysAgo = 0): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDateFr(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const [, month, day] = parts;
  return `${day}/${month}`;
}

function normalizeSourceToken(raw: string): TrafficSource | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  if (v.includes('ig') || v.includes('insta')) return 'instagram';
  if (v.includes('fb') || v.includes('facebook') || v.includes('meta')) return 'facebook';
  if (v.includes('tiktok') || v === 'tt') return 'tiktok';
  if (v.includes('whatsapp') || v === 'wa') return 'whatsapp';
  if (v.includes('youtube') || v === 'yt') return 'youtube';
  if (v.includes('google') || v.includes('gclid')) return 'google';
  if (v.includes('email') || v.includes('mail') || v.includes('newsletter')) return 'email';
  return 'other';
}

export function detectTrafficSource(): TrafficSource {
  if (typeof window === 'undefined') return 'direct';
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get('utm_source') || params.get('source') || params.get('ref');
    if (utm) {
      const normalized = normalizeSourceToken(utm);
      if (normalized) {
        window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, normalized);
        return normalized;
      }
    }
    if (params.has('fbclid')) {
      window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, 'facebook');
      return 'facebook';
    }
    if (params.has('gclid')) {
      window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, 'google');
      return 'google';
    }
    if (params.has('ttclid')) {
      window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, 'tiktok');
      return 'tiktok';
    }

    const stored = window.sessionStorage.getItem(SESSION_STORAGE_SOURCE) as TrafficSource | null;
    if (stored && stored in SOURCE_LABELS) {
      return stored;
    }

    const ref = document.referrer || '';
    if (!ref) {
      window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, 'direct');
      return 'direct';
    }
    const refUrl = new URL(ref);
    const host = refUrl.hostname.toLowerCase();
    if (host === window.location.hostname.toLowerCase()) {
      return 'direct';
    }
    let detected: TrafficSource = 'other';
    if (host.includes('instagram.')) detected = 'instagram';
    else if (host.includes('facebook.') || host.includes('fb.')) detected = 'facebook';
    else if (host.includes('tiktok.')) detected = 'tiktok';
    else if (host.includes('whatsapp.') || host.includes('wa.me')) detected = 'whatsapp';
    else if (host.includes('youtube.') || host.includes('youtu.be')) detected = 'youtube';
    else if (host.includes('google.')) detected = 'google';
    else if (host.includes('mail.') || host.includes('outlook.') || host.includes('gmail.')) detected = 'email';

    window.sessionStorage.setItem(SESSION_STORAGE_SOURCE, detected);
    return detected;
  } catch {
    return 'direct';
  }
}

export function getOrCreateSessionHash(): string {
  if (typeof window === 'undefined') return 'server_session_01';
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_ID);
    if (existing && /^[a-zA-Z0-9_-]{8,40}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const id = `sl_${randomPart}`.slice(0, 32);
    window.sessionStorage.setItem(SESSION_STORAGE_ID, id);
    return id;
  } catch {
    return `sl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.slice(0, 32);
  }
}

export function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';
  return window.innerWidth < 768 ? 'mobile' : 'desktop';
}

export function shouldSkipDuplicateEvent(key: string, ttlMs = 2500): boolean {
  const now = Date.now();
  const prev = dedupTimestamps.get(key);
  if (prev && now - prev < ttlMs) {
    return true;
  }
  dedupTimestamps.set(key, now);
  if (dedupTimestamps.size > 100) {
    for (const [k, t] of dedupTimestamps.entries()) {
      if (now - t > 15000) dedupTimestamps.delete(k);
    }
  }
  return false;
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  visits: number;
  conversions: number;
  uniqueSessions: number;
}

export interface RankedPageRow {
  page: TrackedPageKey;
  label: string;
  visits: number;
  uniqueSessions: number;
  sharePct: number;
}

export interface RankedSourceRow {
  source: TrafficSource;
  label: string;
  visits: number;
  uniqueSessions: number;
  sharePct: number;
  ebookViews: number;
  ebookClicks: number;
  ebookCtrPct: number;
}

export interface TrafficAnalyticsSummary {
  periodDays: number;
  totalVisits: number;
  uniqueSessions: number;
  publicVisits: number;
  appVisits: number;
  pagesPerSession: number;
  bounceRatePct: number;
  ebookViews: number;
  ebookCtaClicks: number;
  ebookCtrPct: number;
  ebookAppClicks: number;
  ebookAppCtrPct: number;
  signupOpens: number;
  newsletterSignups: number;
  whopClicks: number;
  saspayClicks: number;
  totalConversions: number;
  conversionRatePct: number;
  visitsDeltaPct: number | null;
  sessionsDeltaPct: number | null;
  dailySeries: DailySeriesPoint[];
  topPublicPages: RankedPageRow[];
  topAppTabs: RankedPageRow[];
  sources: RankedSourceRow[];
  devices: {
    mobile: number;
    desktop: number;
    mobilePct: number;
  };
  insights: string[];
  hasData: boolean;
}

const CONVERSION_EVENTS = new Set<PageEventType>([
  'ebook_cta_click',
  'checkout_whop_click',
  'checkout_saspay_click',
  'signup_open',
  'newsletter_signup',
]);

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

function deltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function buildTrafficSummary(events: PageEventRecord[], periodDays: number): TrafficAnalyticsSummary {
  const startDateKey = getDateKeyOffset(periodDays - 1);
  const prevStartDateKey = getDateKeyOffset(periodDays * 2 - 1);

  const currentEvents: PageEventRecord[] = [];
  const prevEvents: PageEventRecord[] = [];

  for (const ev of events) {
    if (!ev || !ev.dateKey) continue;
    if (ev.dateKey >= startDateKey) {
      currentEvents.push(ev);
    } else if (ev.dateKey >= prevStartDateKey && ev.dateKey < startDateKey) {
      prevEvents.push(ev);
    }
  }

  let publicVisits = 0;
  let appVisits = 0;
  let ebookViews = 0;
  let ebookCtaClicks = 0;
  let ebookAppClicks = 0;
  let signupOpens = 0;
  let newsletterSignups = 0;
  let whopClicks = 0;
  let saspayClicks = 0;
  let mobileSessionsCount = 0;
  let desktopSessionsCount = 0;

  const sessionSet = new Set<string>();
  const sessionEventCount = new Map<string, number>();
  const sessionDeviceMap = new Map<string, DeviceType>();

  const dailyBuckets = new Map<
    string,
    { visits: number; conversions: number; sessions: Set<string> }
  >();
  for (let i = periodDays - 1; i >= 0; i -= 1) {
    dailyBuckets.set(getDateKeyOffset(i), {
      visits: 0,
      conversions: 0,
      sessions: new Set<string>(),
    });
  }

  const publicPageCounts = new Map<TrackedPageKey, { visits: number; sessions: Set<string> }>();
  const appTabCounts = new Map<TrackedPageKey, { visits: number; sessions: Set<string> }>();
  const sourceCounts = new Map<
    TrafficSource,
    { visits: number; sessions: Set<string>; ebookViews: number; ebookClicks: number }
  >();

  for (const ev of currentEvents) {
    const sid = ev.sessionHash || 'unknown';
    sessionSet.add(sid);
    if (!sessionDeviceMap.has(sid)) {
      sessionDeviceMap.set(sid, ev.device === 'mobile' ? 'mobile' : 'desktop');
    }

    const day = dailyBuckets.get(ev.dateKey);
    if (day) day.sessions.add(sid);

    if (!sourceCounts.has(ev.source)) {
      sourceCounts.set(ev.source, {
        visits: 0,
        sessions: new Set<string>(),
        ebookViews: 0,
        ebookClicks: 0,
      });
    }
    const srcBucket = sourceCounts.get(ev.source)!;
    srcBucket.sessions.add(sid);

    if (ev.event === 'page_view') {
      publicVisits += 1;
      srcBucket.visits += 1;
      if (day) day.visits += 1;
      sessionEventCount.set(sid, (sessionEventCount.get(sid) || 0) + 1);

      if (!publicPageCounts.has(ev.page)) {
        publicPageCounts.set(ev.page, { visits: 0, sessions: new Set<string>() });
      }
      const p = publicPageCounts.get(ev.page)!;
      p.visits += 1;
      p.sessions.add(sid);

      if (ev.page === 'ebook') {
        ebookViews += 1;
        srcBucket.ebookViews += 1;
      }
    } else if (ev.event === 'app_tab_view') {
      appVisits += 1;
      srcBucket.visits += 1;
      if (day) day.visits += 1;
      sessionEventCount.set(sid, (sessionEventCount.get(sid) || 0) + 1);

      if (!appTabCounts.has(ev.page)) {
        appTabCounts.set(ev.page, { visits: 0, sessions: new Set<string>() });
      }
      const t = appTabCounts.get(ev.page)!;
      t.visits += 1;
      t.sessions.add(sid);
    } else {
      if (ev.event === 'ebook_cta_click') {
        ebookCtaClicks += 1;
        srcBucket.ebookClicks += 1;
      } else if (ev.event === 'ebook_app_click') {
        ebookAppClicks += 1;
      } else if (ev.event === 'signup_open') {
        signupOpens += 1;
      } else if (ev.event === 'newsletter_signup') {
        newsletterSignups += 1;
      } else if (ev.event === 'checkout_whop_click') {
        whopClicks += 1;
      } else if (ev.event === 'checkout_saspay_click') {
        saspayClicks += 1;
      }

      if (CONVERSION_EVENTS.has(ev.event) && day) {
        day.conversions += 1;
        // Count conversions as engagement so single-page ebook buyers aren't flagged as bounces
        sessionEventCount.set(sid, (sessionEventCount.get(sid) || 0) + 1);
      }
    }
  }

  for (const device of sessionDeviceMap.values()) {
    if (device === 'mobile') mobileSessionsCount += 1;
    else desktopSessionsCount += 1;
  }

  const totalVisits = publicVisits + appVisits;
  const uniqueSessions = sessionSet.size;
  const totalConversions =
    ebookCtaClicks + whopClicks + saspayClicks + signupOpens + newsletterSignups;

  let bounceSessions = 0;
  for (const sid of sessionSet) {
    if ((sessionEventCount.get(sid) || 0) <= 1) {
      bounceSessions += 1;
    }
  }

  let prevVisits = 0;
  const prevSessions = new Set<string>();
  for (const ev of prevEvents) {
    prevSessions.add(ev.sessionHash || 'unknown');
    if (ev.event === 'page_view' || ev.event === 'app_tab_view') {
      prevVisits += 1;
    }
  }

  const dailySeries: DailySeriesPoint[] = Array.from(dailyBuckets.entries()).map(
    ([dateKey, bucket]) => ({
      dateKey,
      label: formatShortDateFr(dateKey),
      visits: bucket.visits,
      conversions: bucket.conversions,
      uniqueSessions: bucket.sessions.size,
    })
  );

  const topPublicPages: RankedPageRow[] = Array.from(publicPageCounts.entries())
    .map(([page, data]) => ({
      page,
      label: PAGE_LABELS[page] || page,
      visits: data.visits,
      uniqueSessions: data.sessions.size,
      sharePct: pct(data.visits, publicVisits),
    }))
    .sort((a, b) => b.visits - a.visits);

  const topAppTabs: RankedPageRow[] = Array.from(appTabCounts.entries())
    .map(([page, data]) => ({
      page,
      label: PAGE_LABELS[page] || page,
      visits: data.visits,
      uniqueSessions: data.sessions.size,
      sharePct: pct(data.visits, appVisits),
    }))
    .sort((a, b) => b.visits - a.visits);

  const sources: RankedSourceRow[] = Array.from(sourceCounts.entries())
    .filter(([, data]) => data.visits > 0 || data.ebookClicks > 0)
    .map(([source, data]) => ({
      source,
      label: SOURCE_LABELS[source] || source,
      visits: data.visits,
      uniqueSessions: data.sessions.size,
      sharePct: pct(data.visits, totalVisits),
      ebookViews: data.ebookViews,
      ebookClicks: data.ebookClicks,
      ebookCtrPct: pct(data.ebookClicks, data.ebookViews),
    }))
    .sort((a, b) => b.visits - a.visits);

  const mobilePct = pct(mobileSessionsCount, mobileSessionsCount + desktopSessionsCount);
  const ebookCtrPct = pct(ebookCtaClicks, ebookViews);
  const ebookAppCtrPct = pct(ebookAppClicks, ebookViews);
  const conversionRatePct = pct(totalConversions, uniqueSessions);
  const pagesPerSession = uniqueSessions > 0 ? Math.round((totalVisits / uniqueSessions) * 10) / 10 : 0;
  const bounceRatePct = pct(bounceSessions, uniqueSessions);

  // Rule-based plain-French insights derived strictly from measured numbers
  const insights: string[] = [];
  if (totalVisits < 5) {
    insights.push(
      'Le suivi est actif. Partage tes liens (ex. /ebook?utm_source=instagram) pour commencer à comparer tes canaux d’acquisition.'
    );
  } else {
    if (ebookViews >= 10) {
      if (ebookCtrPct >= 8) {
        insights.push(
          `Ta page Ebook convertit très bien (${ebookCtrPct}% de clics vers le paiement) : tu peux augmenter progressivement le trafic depuis tes meilleures sources.`
        );
      } else if (ebookCtrPct < 3) {
        insights.push(
          `Taux de clic Ebook à ${ebookCtrPct}% sur ${ebookViews} visites : teste une accroche plus directe en haut de page ou une offre bonus pour déclencher le clic.`
        );
      } else {
        insights.push(
          `Taux de clic Ebook correct (${ebookCtrPct}%). Pour l’améliorer, ajoute un lien direct avec ?utm_source=... sur chaque post pour isoler les audiences qui achètent le plus.`
        );
      }
    }

    if (mobilePct >= 70) {
      insights.push(
        `${mobilePct}% des sessions viennent du mobile : vérifie toujours le rendu smartphone et la vitesse de chargement de tes visuels en priorité.`
      );
    }

    const bestSource = sources[0];
    if (bestSource && bestSource.source !== 'direct' && bestSource.visits >= 3) {
      insights.push(
        `${bestSource.label} est ta principale source identifiée (${bestSource.sharePct}% des vues${bestSource.ebookClicks > 0 ? `, ${bestSource.ebookCtrPct}% de clic Ebook` : ''}).`
      );
    } else if (bestSource && bestSource.source === 'direct' && bestSource.sharePct >= 75) {
      insights.push(
        'La majorité du trafic est en accès direct : ajoute ?utm_source=instagram, facebook, tiktok ou whatsapp dans tes bios et pubs pour savoir ce qui ramène vraiment des clientes.'
      );
    }

    if (topAppTabs.length > 0 && appVisits >= 5) {
      const topTab = topAppTabs[0];
      const leastTab = topAppTabs[topAppTabs.length - 1];
      if (topTab.page !== leastTab.page) {
        insights.push(
          `Dans l’app, « ${topTab.label} » attire le plus de passages (${topTab.sharePct}%). « ${leastTab.label} » est moins visité (${leastTab.sharePct}%) : mets-le plus en avant si c’est une priorité.`
        );
      }
    }

    if (saspayClicks > 0 || whopClicks > 0) {
      insights.push(
        `Intentions de paiement détectées : ${saspayClicks} via SasPay (FCFA) et ${whopClicks} via Whop (Carte).`
      );
    }
  }

  return {
    periodDays,
    totalVisits,
    uniqueSessions,
    publicVisits,
    appVisits,
    pagesPerSession,
    bounceRatePct,
    ebookViews,
    ebookCtaClicks,
    ebookCtrPct,
    ebookAppClicks,
    ebookAppCtrPct,
    signupOpens,
    newsletterSignups,
    whopClicks,
    saspayClicks,
    totalConversions,
    conversionRatePct,
    visitsDeltaPct: deltaPct(totalVisits, prevVisits),
    sessionsDeltaPct: deltaPct(uniqueSessions, prevSessions.size),
    dailySeries,
    topPublicPages,
    topAppTabs,
    sources,
    devices: {
      mobile: mobileSessionsCount,
      desktop: desktopSessionsCount,
      mobilePct,
    },
    insights,
    hasData: currentEvents.length > 0,
  };
}

export function escapeCsvCell(value: string | number): string {
  let str = String(value ?? '');
  // Prevent CSV formula injection in Excel / Google Sheets
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildAnalyticsCsv(summary: TrafficAnalyticsSummary): string {
  const lines: string[] = [];
  lines.push(['Section', 'Nom', 'Visites', 'Sessions uniques', 'Conversions / Clics', 'Taux (%)'].map(escapeCsvCell).join(','));

  for (const d of summary.dailySeries) {
    lines.push(['Jour', d.dateKey, d.visits, d.uniqueSessions, d.conversions, ''].map(escapeCsvCell).join(','));
  }
  for (const p of summary.topPublicPages) {
    lines.push(['Page publique', p.label, p.visits, p.uniqueSessions, '', p.sharePct].map(escapeCsvCell).join(','));
  }
  for (const t of summary.topAppTabs) {
    lines.push(['Module app', t.label, t.visits, t.uniqueSessions, '', t.sharePct].map(escapeCsvCell).join(','));
  }
  for (const s of summary.sources) {
    lines.push(['Source', s.label, s.visits, s.uniqueSessions, s.ebookClicks, s.ebookCtrPct].map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}
