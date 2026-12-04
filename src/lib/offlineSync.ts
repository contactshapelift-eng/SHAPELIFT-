import { useEffect, useState } from 'react';
import { DailyCheckin, UserProfile } from '../types/app';
import {
  createOrUpdateUserProfile,
  saveMealPlanWeek,
  saveShoppingListWeek,
  upsertDailyCheckin,
} from './firestoreService';

export type OfflineMutation =
  | {
      id: string;
      kind: 'upsert_checkin';
      checkin: Omit<DailyCheckin, 'uid' | 'createdAt' | 'updatedAt'>;
      existsAlready: boolean;
    }
  | {
      id: string;
      kind: 'save_meal_plan';
      weekKey: string;
      slots: Record<string, string>;
      existsAlready: boolean;
    }
  | {
      id: string;
      kind: 'save_shopping_list';
      weekKey: string;
      checkedKeys: string[];
      customItems: string[];
      existsAlready: boolean;
    }
  | {
      id: string;
      kind: 'update_profile';
      profile: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>;
    };

function queueKey(uid: string): string {
  return `shapelift_sync_queue_v1_${uid}`;
}

export function getOfflineQueue(uid: string): OfflineMutation[] {
  try {
    const raw = localStorage.getItem(queueKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineMutation[]) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(uid: string, items: OfflineMutation[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(queueKey(uid));
    } else {
      localStorage.setItem(queueKey(uid), JSON.stringify(items.slice(-50)));
    }
  } catch {
    // Ignore quota errors
  }
}

export function enqueueOfflineMutation(uid: string, mutation: OfflineMutation): number {
  const existing = getOfflineQueue(uid);
  // Coalesce identical document targets so only the latest state is synced on reconnect
  const filtered = existing.filter((m) => {
    if (m.kind !== mutation.kind) return true;
    if (m.kind === 'upsert_checkin' && mutation.kind === 'upsert_checkin') {
      return m.checkin.dateKey !== mutation.checkin.dateKey;
    }
    if (m.kind === 'save_meal_plan' && mutation.kind === 'save_meal_plan') {
      return m.weekKey !== mutation.weekKey;
    }
    if (m.kind === 'save_shopping_list' && mutation.kind === 'save_shopping_list') {
      return m.weekKey !== mutation.weekKey;
    }
    if (m.kind === 'update_profile') return false;
    return true;
  });
  const next = [...filtered, mutation];
  saveOfflineQueue(uid, next);
  return next.length;
}

export async function flushOfflineQueue(uid: string): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const items = getOfflineQueue(uid);
  if (items.length === 0) return 0;

  let syncedCount = 0;
  const remaining: OfflineMutation[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    try {
      if (item.kind === 'upsert_checkin') {
        await upsertDailyCheckin(uid, item.checkin, item.existsAlready);
      } else if (item.kind === 'save_meal_plan') {
        await saveMealPlanWeek(uid, item.weekKey, item.slots, item.existsAlready);
      } else if (item.kind === 'save_shopping_list') {
        await saveShoppingListWeek(
          uid,
          item.weekKey,
          item.checkedKeys,
          item.customItems,
          item.existsAlready
        );
      } else if (item.kind === 'update_profile') {
        await createOrUpdateUserProfile(uid, item.profile, false);
      }
      syncedCount++;
    } catch {
      remaining.push(...items.slice(i));
      break;
    }
  }

  saveOfflineQueue(uid, remaining);
  return syncedCount;
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
