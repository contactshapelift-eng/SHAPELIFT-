import { Entitlement, ProgramBundle, ProgramId, UserProfile } from '../types/app';

const CACHE_PREFIX = 'shapelift_bundle_v1_';
const CHECKIN_CACHE_PREFIX = 'shapelift_checkins_v1_';
const MODULE_CACHE_PREFIX = 'shapelift_mod_v1_';
const PROFILE_CACHE_PREFIX = 'shapelift_profile_v1_';
const ENTITLEMENTS_CACHE_PREFIX = 'shapelift_entitlements_v1_';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 jours pour usage hors ligne fiable

interface CachedEntry<T> {
  savedAt: number;
  data: T;
}

export function getCachedProgramBundle(programId: ProgramId): ProgramBundle | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${programId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<ProgramBundle>;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS && navigator.onLine) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedProgramBundle(bundle: ProgramBundle): void {
  try {
    const entry: CachedEntry<ProgramBundle> = {
      savedAt: Date.now(),
      data: bundle,
    };
    localStorage.setItem(`${CACHE_PREFIX}${bundle.programId}`, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function getCachedProfile(uid: string): UserProfile | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<UserProfile>;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedProfile(uid: string, profile: UserProfile | null): void {
  try {
    if (!profile) {
      localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
      return;
    }
    localStorage.setItem(
      `${PROFILE_CACHE_PREFIX}${uid}`,
      JSON.stringify({ savedAt: Date.now(), data: profile })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getCachedEntitlements(uid: string): Entitlement[] | null {
  try {
    const raw = localStorage.getItem(`${ENTITLEMENTS_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<Entitlement[]>;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedEntitlements(uid: string, entitlements: Entitlement[]): void {
  try {
    localStorage.setItem(
      `${ENTITLEMENTS_CACHE_PREFIX}${uid}`,
      JSON.stringify({ savedAt: Date.now(), data: entitlements })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getCachedCheckins<T>(uid: string): T | null {
  try {
    const raw = localStorage.getItem(`${CHECKIN_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS && navigator.onLine) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedCheckins<T>(uid: string, data: T): void {
  try {
    localStorage.setItem(
      `${CHECKIN_CACHE_PREFIX}${uid}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getCachedModuleData<T>(uid: string, key: string): T | null {
  try {
    const raw = localStorage.getItem(`${MODULE_CACHE_PREFIX}${uid}_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS && navigator.onLine) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCachedModuleData<T>(uid: string, key: string, data: T): void {
  try {
    localStorage.setItem(
      `${MODULE_CACHE_PREFIX}${uid}_${key}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearAllLocalCaches(uid?: string): void {
  try {
    localStorage.removeItem(`${CACHE_PREFIX}objectif-forme-30`);
    localStorage.removeItem(`${CACHE_PREFIX}minceur-maison-90`);
    localStorage.removeItem(`${MODULE_CACHE_PREFIX}global_app_recipes`);
    if (uid) {
      localStorage.removeItem(`${CHECKIN_CACHE_PREFIX}${uid}`);
      localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
      localStorage.removeItem(`${ENTITLEMENTS_CACHE_PREFIX}${uid}`);
      localStorage.removeItem(`shapelift_sync_queue_v1_${uid}`);
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(`${MODULE_CACHE_PREFIX}${uid}_`)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Ignore
  }
}
