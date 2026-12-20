import { MarketingPixelConfig } from '../types/app';

export const DEFAULT_EBOOK_CHECKOUT_URL = 'https://obndryrd.mychariow.shop/prd_gckqseap/checkout';

export const DEFAULT_MARKETING_CONFIG: MarketingPixelConfig = {
  metaPixelId: '',
  tiktokPixelId: '',
  ga4MeasurementId: '',
  gtmContainerId: '',
  snapchatPixelId: '',
  pinterestTagId: '',
  ebookCheckoutUrl: DEFAULT_EBOOK_CHECKOUT_URL,
  ebookPriceEur: 7,
  ebookPriceXof: 4600,
  enabled: false,
  respectCookieConsent: true,
};

export type PixelEventName = 'ViewContent' | 'InitiateCheckout' | 'Lead' | 'CompleteRegistration';
export type CookieConsentState = 'accepted' | 'declined' | null;

const COOKIE_CONSENT_KEY = 'sl_cookie_consent';

const META_PIXEL_RE = /^\d{5,20}$/;
const TIKTOK_PIXEL_RE = /^[A-Z0-9]{10,30}$/;
const GA4_ID_RE = /^G-[A-Z0-9]{6,15}$/;
const GTM_ID_RE = /^GTM-[A-Z0-9]{4,12}$/;
const SNAP_ID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const PINTEREST_ID_RE = /^\d{8,20}$/;

const SAFE_EBOOK_HOSTS = ['mychariow.shop', 'chariow.shop', 'saspay.me', 'whop.com'];

export function isValidMetaPixelId(val: string | undefined | null): boolean {
  const clean = (val || '').trim();
  return !clean || META_PIXEL_RE.test(clean);
}

export function isValidTikTokPixelId(val: string | undefined | null): boolean {
  const clean = (val || '').trim().toUpperCase();
  return !clean || TIKTOK_PIXEL_RE.test(clean);
}

export function isValidGa4Id(val: string | undefined | null): boolean {
  const clean = (val || '').trim().toUpperCase();
  return !clean || GA4_ID_RE.test(clean);
}

export function isValidGtmId(val: string | undefined | null): boolean {
  const clean = (val || '').trim().toUpperCase();
  return !clean || GTM_ID_RE.test(clean);
}

export function isValidSnapPixelId(val: string | undefined | null): boolean {
  const clean = (val || '').trim();
  return !clean || SNAP_ID_RE.test(clean);
}

export function isValidPinterestTagId(val: string | undefined | null): boolean {
  const clean = (val || '').trim();
  return !clean || PINTEREST_ID_RE.test(clean);
}

export function isSafeEbookCheckoutUrl(val: string | undefined | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (trimmed.length > 350) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return SAFE_EBOOK_HOSTS.some((base) => host === base || host.endsWith(`.${base}`));
  } catch {
    return false;
  }
}

export function resolveSafeEbookCheckoutUrl(val: string | undefined | null): string {
  return isSafeEbookCheckoutUrl(val) && val ? val.trim() : DEFAULT_EBOOK_CHECKOUT_URL;
}

export function hasAnyConfiguredPixel(cfg: MarketingPixelConfig | null | undefined): boolean {
  if (!cfg) return false;
  return Boolean(
    (cfg.metaPixelId && META_PIXEL_RE.test(cfg.metaPixelId.trim())) ||
      (cfg.tiktokPixelId && TIKTOK_PIXEL_RE.test(cfg.tiktokPixelId.trim().toUpperCase())) ||
      (cfg.ga4MeasurementId && GA4_ID_RE.test(cfg.ga4MeasurementId.trim().toUpperCase())) ||
      (cfg.gtmContainerId && GTM_ID_RE.test(cfg.gtmContainerId.trim().toUpperCase())) ||
      (cfg.snapchatPixelId && SNAP_ID_RE.test(cfg.snapchatPixelId.trim())) ||
      (cfg.pinterestTagId && PINTEREST_ID_RE.test(cfg.pinterestTagId.trim()))
  );
}

export function readCookieConsent(): CookieConsentState {
  try {
    const val = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (val === 'accepted' || val === 'declined') return val;
  } catch {
    // Ignore storage restriction
  }
  return null;
}

export function saveCookieConsent(state: 'accepted' | 'declined'): void {
  try {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, state);
  } catch {
    // Ignore storage restriction
  }
}

// Track initialized pixel IDs in memory to stay strictly idempotent
const initializedIds = new Set<string>();

interface VendorWindow extends Window {
  fbq?: ((...args: unknown[]) => void) & {
    callMethod?: (...args: unknown[]) => void;
    queue?: unknown[][];
    loaded?: boolean;
    version?: string;
    push?: (...args: unknown[]) => void;
  };
  _fbq?: unknown;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  ttq?: {
    track: (event: string, params?: Record<string, unknown>) => void;
    page: () => void;
    load: (id: string) => void;
  } & Record<string, unknown>;
  snaptr?: ((...args: unknown[]) => void) & {
    handleRequest?: (...args: unknown[]) => void;
    queue?: unknown[][];
  };
  pintrk?: ((...args: unknown[]) => void) & {
    queue?: unknown[][];
  };
}

function appendExternalScript(id: string, src: string): void {
  if (document.getElementById(id)) return;
  const s = document.createElement('script');
  s.id = id;
  s.async = true;
  s.src = src;
  s.referrerPolicy = 'strict-origin-when-cross-origin';
  document.head.appendChild(s);
}

export function canTrackPixels(
  config: MarketingPixelConfig | null | undefined,
  consent: CookieConsentState
): boolean {
  if (!config || !config.enabled || !hasAnyConfiguredPixel(config)) return false;
  if (config.respectCookieConsent) return consent === 'accepted';
  return true;
}

export function syncMarketingPixels(
  config: MarketingPixelConfig | null | undefined,
  consent: CookieConsentState
): void {
  if (typeof window === 'undefined' || !canTrackPixels(config, consent) || !config) return;
  const w = window as VendorWindow;

  // Meta Pixel (Facebook / Instagram)
  const metaId = (config.metaPixelId || '').trim();
  if (metaId && META_PIXEL_RE.test(metaId) && !initializedIds.has(`meta:${metaId}`)) {
    if (!w.fbq) {
      const fbqFn = function (...args: unknown[]) {
        if (fbqFn.callMethod) {
          fbqFn.callMethod(...args);
        } else {
          fbqFn.queue = fbqFn.queue || [];
          fbqFn.queue.push(args);
        }
      } as NonNullable<VendorWindow['fbq']>;
      fbqFn.push = fbqFn;
      fbqFn.loaded = true;
      fbqFn.version = '2.0';
      fbqFn.queue = [];
      w.fbq = fbqFn;
      w._fbq = fbqFn;
      appendExternalScript('sl-meta-pixel', 'https://connect.facebook.net/en_US/fbevents.js');
    }
    w.fbq('init', metaId);
    initializedIds.add(`meta:${metaId}`);
  }

  // Google Analytics 4
  const ga4Id = (config.ga4MeasurementId || '').trim().toUpperCase();
  if (ga4Id && GA4_ID_RE.test(ga4Id) && !initializedIds.has(`ga4:${ga4Id}`)) {
    w.dataLayer = w.dataLayer || [];
    if (!w.gtag) {
      w.gtag = function () {
        w.dataLayer?.push(arguments);
      };
      w.gtag('js', new Date());
    }
    appendExternalScript(
      `sl-ga4-${ga4Id}`,
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`
    );
    w.gtag('config', ga4Id, { anonymize_ip: true, send_page_view: false });
    initializedIds.add(`ga4:${ga4Id}`);
  }

  // Google Tag Manager
  const gtmId = (config.gtmContainerId || '').trim().toUpperCase();
  if (gtmId && GTM_ID_RE.test(gtmId) && !initializedIds.has(`gtm:${gtmId}`)) {
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    appendExternalScript(
      `sl-gtm-${gtmId}`,
      `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
    );
    initializedIds.add(`gtm:${gtmId}`);
  }

  // TikTok Pixel
  const ttId = (config.tiktokPixelId || '').trim().toUpperCase();
  if (ttId && TIKTOK_PIXEL_RE.test(ttId) && !initializedIds.has(`tt:${ttId}`)) {
    appendExternalScript(
      `sl-tiktok-${ttId}`,
      `https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(ttId)}&lib=ttq`
    );
    try {
      w.ttq?.load(ttId);
    } catch {
      // Vendor script will initialize once loaded
    }
    initializedIds.add(`tt:${ttId}`);
  }

  // Snapchat Pixel
  const snapId = (config.snapchatPixelId || '').trim();
  if (snapId && SNAP_ID_RE.test(snapId) && !initializedIds.has(`snap:${snapId}`)) {
    if (!w.snaptr) {
      const snapFn = function (...args: unknown[]) {
        if (snapFn.handleRequest) {
          snapFn.handleRequest(...args);
        } else {
          snapFn.queue = snapFn.queue || [];
          snapFn.queue.push(args);
        }
      } as NonNullable<VendorWindow['snaptr']>;
      snapFn.queue = [];
      w.snaptr = snapFn;
      appendExternalScript('sl-snap-pixel', 'https://sc-static.net/scevent.min.js');
    }
    w.snaptr('init', snapId);
    initializedIds.add(`snap:${snapId}`);
  }

  // Pinterest Tag
  const pinId = (config.pinterestTagId || '').trim();
  if (pinId && PINTEREST_ID_RE.test(pinId) && !initializedIds.has(`pin:${pinId}`)) {
    if (!w.pintrk) {
      const pinFn = function (...args: unknown[]) {
        pinFn.queue = pinFn.queue || [];
        pinFn.queue.push(args);
      } as NonNullable<VendorWindow['pintrk']>;
      pinFn.queue = [];
      w.pintrk = pinFn;
      appendExternalScript('sl-pin-tag', 'https://s.pinimg.com/ct/core.js');
    }
    w.pintrk('load', pinId);
    initializedIds.add(`pin:${pinId}`);
  }
}

export function trackPixelPageView(
  config: MarketingPixelConfig | null | undefined,
  consent: CookieConsentState,
  path: string,
  title: string
): void {
  if (typeof window === 'undefined' || !canTrackPixels(config, consent)) return;
  syncMarketingPixels(config, consent);
  const w = window as VendorWindow;

  try {
    w.fbq?.('track', 'PageView');
  } catch {
    // Ignore blocked script errors
  }
  try {
    w.gtag?.('event', 'page_view', { page_path: path, page_title: title });
  } catch {
    // Ignore blocked script errors
  }
  try {
    w.ttq?.page();
  } catch {
    // Ignore blocked script errors
  }
  try {
    w.snaptr?.('track', 'PAGE_VIEW');
  } catch {
    // Ignore blocked script errors
  }
  try {
    w.pintrk?.('page');
  } catch {
    // Ignore blocked script errors
  }
  try {
    w.dataLayer?.push({ event: 'virtual_page_view', page_path: path, page_title: title });
  } catch {
    // Ignore
  }
}

export function trackPixelEvent(
  config: MarketingPixelConfig | null | undefined,
  consent: CookieConsentState,
  eventName: PixelEventName,
  params?: { contentName?: string; value?: number; currency?: string }
): void {
  if (typeof window === 'undefined' || !canTrackPixels(config, consent)) return;
  syncMarketingPixels(config, consent);
  const w = window as VendorWindow;

  const payload: Record<string, unknown> = {};
  if (params?.contentName) payload.content_name = params.contentName;
  if (typeof params?.value === 'number' && Number.isFinite(params.value)) payload.value = params.value;
  if (params?.currency) payload.currency = params.currency;

  try {
    w.fbq?.('track', eventName, payload);
  } catch {
    // Ignore blocked script errors
  }

  try {
    const gaMap: Record<PixelEventName, string> = {
      ViewContent: 'view_item',
      InitiateCheckout: 'begin_checkout',
      Lead: 'generate_lead',
      CompleteRegistration: 'sign_up',
    };
    w.gtag?.('event', gaMap[eventName], {
      currency: params?.currency || 'EUR',
      value: params?.value,
      item_name: params?.contentName,
    });
  } catch {
    // Ignore blocked script errors
  }

  try {
    w.ttq?.track(eventName, payload);
  } catch {
    // Ignore blocked script errors
  }

  try {
    const snapMap: Record<PixelEventName, string> = {
      ViewContent: 'VIEW_CONTENT',
      InitiateCheckout: 'START_CHECKOUT',
      Lead: 'SIGN_UP',
      CompleteRegistration: 'SIGN_UP',
    };
    w.snaptr?.('track', snapMap[eventName], payload);
  } catch {
    // Ignore blocked script errors
  }

  try {
    const pinMap: Record<PixelEventName, string> = {
      ViewContent: 'pagevisit',
      InitiateCheckout: 'checkout',
      Lead: 'lead',
      CompleteRegistration: 'signup',
    };
    w.pintrk?.('track', pinMap[eventName], {
      value: params?.value,
      currency: params?.currency,
      order_quantity: 1,
    });
  } catch {
    // Ignore blocked script errors
  }

  try {
    w.dataLayer?.push({ event: eventName, ...payload });
  } catch {
    // Ignore
  }
}
