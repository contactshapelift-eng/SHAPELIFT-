import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteUser, User } from 'firebase/auth';
import { db, handleFirestoreError, isOfflineError, OperationType } from './firebase';
import {
  clearAllLocalCaches,
  getCachedCheckins,
  getCachedEntitlements,
  getCachedModuleData,
  getCachedProfile,
  getCachedProgramBundle,
  setCachedCheckins,
  setCachedEntitlements,
  setCachedModuleData,
  setCachedProfile,
  setCachedProgramBundle,
} from './cache';
import { DEMO_PROGRAMS } from '../data/demoPrograms';
import { RECIPES_CATALOG } from '../data/recipesData';
import {
  AccessCodeRecord,
  AdminAggregatedStats,
  AdminMemberView,
  AnalyticsMetricKind,
  AnalyticsMetricRecord,
  CoachUsageRecord,
  DailyCheckin,
  EmailGrantRecord,
  Entitlement,
  JournalEntry,
  MealPlanWeek,
  ProgramBundle,
  ProgramId,
  Recipe,
  ShoppingListWeek,
  UserProfile,
  WeeklyReview,
  WorkoutLog,
} from '../types/app';

export const ADMIN_EMAIL = 'contact.shapelift@gmail.com';
export const COACH_DAILY_LIMIT = 15;

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIsoWeekKey(date = new Date()): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function verifyAndBootstrapAdmin(user: User): Promise<boolean> {
  const isBootstrapped = user.email === ADMIN_EMAIL && user.emailVerified;
  const adminDocPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (snap.exists()) return true;
    if (isBootstrapped && user.email) {
      await setDoc(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: user.email,
        createdAt: serverTimestamp(),
      });
      return true;
    }
    return false;
  } catch (err) {
    if (isOfflineError(err)) {
      return isBootstrapped;
    }
    if (isBootstrapped) {
      handleFirestoreError(err, OperationType.GET, adminDocPath);
    }
    return false;
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getCachedProfile(uid);
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const profile = snap.data() as UserProfile;
    setCachedProfile(uid, profile);
    return profile;
  } catch (err) {
    if (isOfflineError(err)) {
      const cached = getCachedProfile(uid);
      if (cached) return cached;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createOrUpdateUserProfile(
  uid: string,
  payload: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}`;
  const cleanAllergies = (payload.allergies || [])
    .map((a) => a.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12);

  const safeData: Record<string, unknown> = {
    uid,
    email: (payload.email || '').slice(0, 200),
    displayName: (payload.displayName || 'Voyageuse').trim().slice(0, 80) || 'Voyageuse',
    adultConfirmed: Boolean(payload.adultConfirmed),
    healthNoticeAccepted: Boolean(payload.healthNoticeAccepted),
    onboardingCompleted: Boolean(payload.onboardingCompleted),
    gentleMode: Boolean(payload.gentleMode),
    updatedAt: serverTimestamp(),
  };

  if (payload.programId) safeData.programId = payload.programId;
  if (payload.goal) safeData.goal = payload.goal;
  if (payload.preferredMoment) safeData.preferredMoment = payload.preferredMoment;
  if (payload.pace) safeData.pace = payload.pace;
  if (payload.activityLevel) safeData.activityLevel = payload.activityLevel;
  if (payload.diet) safeData.diet = payload.diet;
  if (cleanAllergies.length > 0 || !isNew) safeData.allergies = cleanAllergies;
  if (payload.reminderTime) safeData.reminderTime = payload.reminderTime;
  if (payload.reminderChannel) safeData.reminderChannel = payload.reminderChannel;
  if (typeof payload.dataConsentAccepted === 'boolean') safeData.dataConsentAccepted = payload.dataConsentAccepted;
  if (typeof payload.remindersConsentAccepted === 'boolean') safeData.remindersConsentAccepted = payload.remindersConsentAccepted;
  if (payload.gentleModeReason) safeData.gentleModeReason = payload.gentleModeReason;
  if (payload.theme) safeData.theme = payload.theme;
  if (typeof payload.soundAmbientEnabled === 'boolean') safeData.soundAmbientEnabled = payload.soundAmbientEnabled;
  if (payload.soundAmbientType) safeData.soundAmbientType = payload.soundAmbientType;
  if (payload.restDaysUsedWeeks) safeData.restDaysUsedWeeks = payload.restDaysUsedWeeks.slice(0, 60);
  if (payload.weeklyHabitsDone) {
    safeData.weeklyHabitsDone = payload.weeklyHabitsDone
      .map((s) => s.slice(0, 32))
      .slice(0, 60);
  }

  try {
    if (isNew) {
      await setDoc(doc(db, 'users', uid), {
        ...safeData,
        createdAt: serverTimestamp(),
      });
    } else {
      const updatePayload = { ...safeData };
      delete updatePayload.uid;
      delete updatePayload.email;
      await updateDoc(doc(db, 'users', uid), updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchUserEntitlements(uid: string): Promise<Entitlement[]> {
  const path = 'entitlements';
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getCachedEntitlements(uid) || [];
  }
  try {
    const q = query(collection(db, 'entitlements'), where('uid', '==', uid));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Entitlement, 'id'>) }));
    setCachedEntitlements(uid, items);
    return items;
  } catch (err) {
    if (isOfflineError(err)) {
      const cached = getCachedEntitlements(uid);
      if (cached) return cached;
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function claimPendingEmailGrants(user: User): Promise<number> {
  if (!user.email || !user.emailVerified) return 0;
  const emailLower = user.email.trim().toLowerCase();
  try {
    const q = query(collection(db, 'email_grants'), where('email', '==', emailLower));
    const snap = await getDocs(q);
    let claimedCount = 0;

    for (const grantDoc of snap.docs) {
      const grant = grantDoc.data() as EmailGrantRecord;
      if (grant.active && !grant.claimed) {
        const entitlementId = `${user.uid}_${grant.program}`;
        const existingEnt = await getDoc(doc(db, 'entitlements', entitlementId));
        if (existingEnt.exists() && (existingEnt.data() as Entitlement).active) continue;

        const batch = writeBatch(db);
        batch.update(doc(db, 'email_grants', grantDoc.id), {
          claimed: true,
          claimedBy: user.uid,
        });
        batch.set(doc(db, 'entitlements', entitlementId), {
          uid: user.uid,
          program: grant.program,
          active: true,
          source: 'email_grant',
          code: grantDoc.id,
          grantedAt: serverTimestamp(),
        });
        await batch.commit();
        claimedCount++;
      }
    }
    return claimedCount;
  } catch {
    return 0;
  }
}

export async function redeemAccessCode(
  uid: string,
  rawCode: string
): Promise<{ success: boolean; program?: ProgramId; error?: string }> {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { success: false, error: 'Saisis ton code d’accès reçu après ta commande.' };
  }

  const guardRes = await fetch('/api/access-code/guard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, code: normalized }),
  });
  const guardJson = (await guardRes.json()) as { allowed: boolean; normalizedCode?: string; error?: string };
  if (!guardRes.ok || !guardJson.allowed || !guardJson.normalizedCode) {
    return { success: false, error: guardJson.error || 'Code non reconnu.' };
  }

  const codeKey = guardJson.normalizedCode;
  const codeRef = doc(db, 'access_codes', codeKey);

  try {
    const codeSnap = await getDoc(codeRef);
    if (!codeSnap.exists()) {
      return { success: false, error: 'Ce code d’accès est introuvable. Vérifie les caractères saisis.' };
    }
    const codeData = codeSnap.data() as AccessCodeRecord;
    if (codeData.used) {
      return { success: false, error: 'Ce code a déjà été utilisé.' };
    }
    if (codeData.expiresAt && typeof (codeData.expiresAt as Timestamp).toMillis === 'function') {
      if ((codeData.expiresAt as Timestamp).toMillis() <= Date.now()) {
        return { success: false, error: 'Ce code d’accès a expiré.' };
      }
    }

    const entitlementId = `${uid}_${codeData.program}`;
    const existingEnt = await getDoc(doc(db, 'entitlements', entitlementId));
    if (existingEnt.exists() && (existingEnt.data() as Entitlement).active) {
      return { success: true, program: codeData.program };
    }

    const batch = writeBatch(db);
    batch.update(codeRef, {
      used: true,
      usedBy: uid,
      usedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'entitlements', entitlementId), {
      uid,
      program: codeData.program,
      active: true,
      source: 'access_code',
      code: codeKey,
      grantedAt: serverTimestamp(),
    });
    await batch.commit();

    return { success: true, program: codeData.program };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      return {
        success: false,
        error: 'Validation impossible pour ce code (expiré, déjà utilisé ou e-mail non vérifié).',
      };
    }
    handleFirestoreError(err, OperationType.WRITE, `access_codes/${codeKey}`);
  }
}

export async function fetchProgramBundleOnce(programId: ProgramId, forceRefresh = false): Promise<ProgramBundle> {
  if (!forceRefresh) {
    const cached = getCachedProgramBundle(programId);
    if (cached) return cached;
  }

  try {
    const snap = await getDoc(doc(db, 'program_bundles', programId));
    if (snap.exists()) {
      const bundle = snap.data() as ProgramBundle;
      setCachedProgramBundle(bundle);
      return bundle;
    }
  } catch {
    // Fall back to curated local bundle when Firestore bundle isn't seeded yet
  }

  const demo = DEMO_PROGRAMS[programId];
  setCachedProgramBundle(demo);
  return demo;
}

export async function fetchMergedRecipesOnce(forceRefresh = false): Promise<Recipe[]> {
  if (!forceRefresh) {
    const cached = getCachedModuleData<Recipe[]>('global', 'app_recipes');
    if (cached && cached.length > 0) return cached;
  }

  try {
    const snap = await getDocs(collection(db, 'app_recipes'));
    const overrides = new Map<string, Recipe>();
    snap.docs.forEach((d) => {
      const rec = d.data() as Recipe;
      if (rec && rec.id) overrides.set(rec.id, rec);
    });

    const merged: Recipe[] = RECIPES_CATALOG.map((r) => overrides.get(r.id) || r);
    overrides.forEach((rec, id) => {
      if (!RECIPES_CATALOG.some((base) => base.id === id)) {
        merged.unshift(rec);
      }
    });

    setCachedModuleData('global', 'app_recipes', merged);
    return merged;
  } catch {
    return getCachedModuleData<Recipe[]>('global', 'app_recipes') || RECIPES_CATALOG;
  }
}

export async function fetchRecentCheckins(uid: string): Promise<DailyCheckin[]> {
  const cached = getCachedCheckins<DailyCheckin[]>(uid);
  if (cached) return cached;

  const path = `users/${uid}/daily_checkins`;
  try {
    const q = query(collection(db, 'users', uid, 'daily_checkins'), orderBy('dateKey', 'desc'), limit(35));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as DailyCheckin);
    setCachedCheckins(uid, items);
    return items;
  } catch (err) {
    if (isOfflineError(err)) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertDailyCheckin(
  uid: string,
  checkin: Omit<DailyCheckin, 'uid' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/daily_checkins/${checkin.dateKey}`;
  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', uid, 'daily_checkins', checkin.dateKey), {
        uid,
        dateKey: checkin.dateKey,
        mealsDone: checkin.mealsDone,
        movementDone: checkin.movementDone,
        waterDone: checkin.waterDone,
        sleepDone: checkin.sleepDone,
        energyLevel: checkin.energyLevel,
        mood: checkin.mood.slice(0, 40),
        restingDay: checkin.restingDay,
        dayStarted: Boolean(checkin.dayStarted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'daily_checkins', checkin.dateKey), {
        mealsDone: checkin.mealsDone,
        movementDone: checkin.movementDone,
        waterDone: checkin.waterDone,
        sleepDone: checkin.sleepDone,
        energyLevel: checkin.energyLevel,
        mood: checkin.mood.slice(0, 40),
        restingDay: checkin.restingDay,
        dayStarted: Boolean(checkin.dayStarted),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

// --- Coach Shapelift Usage Quota Sync ---

export async function fetchCoachUsageToday(uid: string): Promise<number> {
  const dateKey = getTodayDateKey();
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'coach_usage', dateKey));
    if (!snap.exists()) return 0;
    const data = snap.data() as CoachUsageRecord;
    return typeof data.count === 'number' ? data.count : 0;
  } catch {
    return 0;
  }
}

export async function syncCoachUsageToday(uid: string, count: number): Promise<void> {
  const dateKey = getTodayDateKey();
  try {
    await setDoc(doc(db, 'users', uid, 'coach_usage', dateKey), {
      uid,
      dateKey,
      count: Math.max(0, Math.min(20, Math.round(count))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking usage mirror (server enforces canonical limit)
  }
}

// --- Anonymous Non-Health Analytics Metrics ---

export async function recordAnalyticsMetric(
  kind: AnalyticsMetricKind,
  programId: ProgramId,
  extra?: { recipeId?: string; weekNumber?: number; cohortKey?: string }
): Promise<void> {
  try {
    const id = `m_${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload: Record<string, unknown> = {
      id,
      kind,
      programId,
      dateKey: getTodayDateKey(),
      createdAt: serverTimestamp(),
    };
    if (extra?.recipeId) payload.recipeId = extra.recipeId.slice(0, 80);
    if (typeof extra?.weekNumber === 'number') {
      payload.weekNumber = Math.max(1, Math.min(52, Math.round(extra.weekNumber)));
    }
    if (extra?.cohortKey) payload.cohortKey = extra.cohortKey.slice(0, 64);
    await setDoc(doc(db, 'analytics_metrics', id), payload);
  } catch {
    // Analytics must never interrupt member experience
  }
}

// --- Turn 3 Modules Persistence ---

export async function fetchWorkoutLogs(uid: string): Promise<WorkoutLog[]> {
  const cached = getCachedModuleData<WorkoutLog[]>(uid, 'workouts');
  if (cached) return cached;

  const path = `users/${uid}/workout_logs`;
  try {
    const q = query(collection(db, 'users', uid, 'workout_logs'), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as WorkoutLog);
    setCachedModuleData(uid, 'workouts', items);
    return items;
  } catch (err) {
    if (isOfflineError(err)) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWorkoutLog(
  uid: string,
  entry: Omit<WorkoutLog, 'uid' | 'createdAt'>
): Promise<WorkoutLog> {
  const path = `users/${uid}/workout_logs/${entry.id}`;
  const docData = {
    id: entry.id,
    uid,
    dateKey: entry.dateKey,
    circuitId: entry.circuitId.slice(0, 80),
    circuitTitle: entry.circuitTitle.slice(0, 140),
    durationMin: Math.max(1, Math.min(180, Math.round(entry.durationMin))),
    effortRating: Math.max(1, Math.min(10, Math.round(entry.effortRating))),
    gentleVariant: Boolean(entry.gentleVariant),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'workout_logs', entry.id), docData);
    return { ...docData, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchFavoriteRecipes(uid: string): Promise<string[]> {
  const cached = getCachedModuleData<string[]>(uid, 'favorites');
  if (cached) return cached;

  const path = `users/${uid}/favorites`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'favorites'));
    const ids = snap.docs.map((d) => d.id);
    setCachedModuleData(uid, 'favorites', ids);
    return ids;
  } catch (err) {
    if (isOfflineError(err)) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleFavoriteRecipe(
  uid: string,
  recipeId: string,
  isCurrentlyFav: boolean
): Promise<void> {
  const path = `users/${uid}/favorites/${recipeId}`;
  try {
    if (isCurrentlyFav) {
      await deleteDoc(doc(db, 'users', uid, 'favorites', recipeId));
    } else {
      await setDoc(doc(db, 'users', uid, 'favorites', recipeId), {
        uid,
        recipeId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isCurrentlyFav ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function fetchMealPlanWeek(uid: string, weekKey: string): Promise<MealPlanWeek | null> {
  const cached = getCachedModuleData<MealPlanWeek>(uid, `mealplan_${weekKey}`);
  if (cached) return cached;

  const path = `users/${uid}/meal_plans/${weekKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'meal_plans', weekKey));
    if (!snap.exists()) return null;
    const data = snap.data() as MealPlanWeek;
    setCachedModuleData(uid, `mealplan_${weekKey}`, data);
    return data;
  } catch (err) {
    if (isOfflineError(err)) return null;
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveMealPlanWeek(
  uid: string,
  weekKey: string,
  slots: Record<string, string>,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/meal_plans/${weekKey}`;
  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', uid, 'meal_plans', weekKey), {
        uid,
        weekKey,
        slots,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'meal_plans', weekKey), {
        slots,
        updatedAt: serverTimestamp(),
      });
    }
    setCachedModuleData(uid, `mealplan_${weekKey}`, { uid, weekKey, slots });
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchShoppingListWeek(uid: string, weekKey: string): Promise<ShoppingListWeek | null> {
  const cached = getCachedModuleData<ShoppingListWeek>(uid, `shopping_${weekKey}`);
  if (cached) return cached;

  const path = `users/${uid}/shopping_items/${weekKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'shopping_items', weekKey));
    if (!snap.exists()) return null;
    const data = snap.data() as ShoppingListWeek;
    setCachedModuleData(uid, `shopping_${weekKey}`, data);
    return data;
  } catch (err) {
    if (isOfflineError(err)) return null;
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveShoppingListWeek(
  uid: string,
  weekKey: string,
  checkedKeys: string[],
  customItems: string[],
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/shopping_items/${weekKey}`;
  const cleanChecked = checkedKeys.map((k) => k.slice(0, 100)).slice(0, 120);
  const cleanCustom = customItems.map((k) => k.slice(0, 120)).slice(0, 40);
  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', uid, 'shopping_items', weekKey), {
        uid,
        weekKey,
        checkedKeys: cleanChecked,
        customItems: cleanCustom,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'shopping_items', weekKey), {
        checkedKeys: cleanChecked,
        customItems: cleanCustom,
        updatedAt: serverTimestamp(),
      });
    }
    setCachedModuleData(uid, `shopping_${weekKey}`, {
      uid,
      weekKey,
      checkedKeys: cleanChecked,
      customItems: cleanCustom,
    });
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchWeeklyReviews(uid: string): Promise<WeeklyReview[]> {
  const cached = getCachedModuleData<WeeklyReview[]>(uid, 'weekly_reviews');
  if (cached) return cached;

  const path = `users/${uid}/weekly_reviews`;
  try {
    const q = query(collection(db, 'users', uid, 'weekly_reviews'), orderBy('weekKey', 'desc'), limit(24));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as WeeklyReview);
    setCachedModuleData(uid, 'weekly_reviews', items);
    return items;
  } catch (err) {
    if (isOfflineError(err)) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWeeklyReview(
  uid: string,
  review: Omit<WeeklyReview, 'uid' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/weekly_reviews/${review.weekKey}`;
  const payload: Record<string, unknown> = {
    energyScore: Math.max(1, Math.min(5, review.energyScore)),
    sleepScore: Math.max(1, Math.min(5, review.sleepScore)),
    movementFeel: review.movementFeel.slice(0, 60) || 'Doux et présent',
    winText: review.winText.slice(0, 400),
    nextIntention: review.nextIntention.slice(0, 400),
    optionalWeightKg:
      typeof review.optionalWeightKg === 'number' && !Number.isNaN(review.optionalWeightKg)
        ? review.optionalWeightKg
        : null,
    optionalWaistCm:
      typeof review.optionalWaistCm === 'number' && !Number.isNaN(review.optionalWaistCm)
        ? review.optionalWaistCm
        : null,
    updatedAt: serverTimestamp(),
  };

  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', uid, 'weekly_reviews', review.weekKey), {
        uid,
        weekKey: review.weekKey,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'weekly_reviews', review.weekKey), payload);
    }
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchJournalEntries(uid: string): Promise<JournalEntry[]> {
  const cached = getCachedModuleData<JournalEntry[]>(uid, 'journal');
  if (cached) return cached;

  const path = `users/${uid}/journal_entries`;
  try {
    const q = query(collection(db, 'users', uid, 'journal_entries'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as JournalEntry);
    setCachedModuleData(uid, 'journal', items);
    return items;
  } catch (err) {
    if (isOfflineError(err)) return [];
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveJournalEntry(
  uid: string,
  entry: Omit<JournalEntry, 'uid' | 'createdAt' | 'updatedAt'>,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${uid}/journal_entries/${entry.id}`;
  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', uid, 'journal_entries', entry.id), {
        id: entry.id,
        uid,
        dateKey: entry.dateKey,
        mood: entry.mood.slice(0, 40) || 'Sereine',
        gratitude: entry.gratitude.slice(0, 500),
        thoughtOfDay: entry.thoughtOfDay.slice(0, 500),
        note: entry.note.slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'journal_entries', entry.id), {
        mood: entry.mood.slice(0, 40) || 'Sereine',
        gratitude: entry.gratitude.slice(0, 500),
        thoughtOfDay: entry.thoughtOfDay.slice(0, 500),
        note: entry.note.slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteJournalEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/journal_entries/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'journal_entries', entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function exportUserDataJson(uid: string): Promise<string> {
  const [
    profile,
    entitlements,
    checkinsSnap,
    workoutsSnap,
    favsSnap,
    plansSnap,
    shoppingSnap,
    reviewsSnap,
    journalSnap,
  ] = await Promise.all([
    fetchUserProfile(uid),
    fetchUserEntitlements(uid),
    getDocs(collection(db, 'users', uid, 'daily_checkins')),
    getDocs(collection(db, 'users', uid, 'workout_logs')),
    getDocs(collection(db, 'users', uid, 'favorites')),
    getDocs(collection(db, 'users', uid, 'meal_plans')),
    getDocs(collection(db, 'users', uid, 'shopping_items')),
    getDocs(collection(db, 'users', uid, 'weekly_reviews')),
    getDocs(collection(db, 'users', uid, 'journal_entries')),
  ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      application: 'SHAPELIFT — Mon Jardin',
      profile,
      entitlements,
      dailyCheckins: checkinsSnap.docs.map((d) => d.data()),
      workoutLogs: workoutsSnap.docs.map((d) => d.data()),
      favoriteRecipes: favsSnap.docs.map((d) => d.id),
      mealPlans: plansSnap.docs.map((d) => d.data()),
      shoppingLists: shoppingSnap.docs.map((d) => d.data()),
      weeklyReviews: reviewsSnap.docs.map((d) => d.data()),
      journalEntries: journalSnap.docs.map((d) => d.data()),
    },
    null,
    2
  );
}

export async function deleteAccountAndData(user: User): Promise<void> {
  const uid = user.uid;
  try {
    const subNames = [
      'daily_checkins',
      'workout_logs',
      'favorites',
      'meal_plans',
      'shopping_items',
      'weekly_reviews',
      'journal_entries',
      'coach_usage',
    ];
    const snaps = await Promise.all(subNames.map((sub) => getDocs(collection(db, 'users', uid, sub))));
    const entSnap = await getDocs(query(collection(db, 'entitlements'), where('uid', '==', uid)));

    const batch = writeBatch(db);
    snaps.forEach((snap) => snap.docs.forEach((d) => batch.delete(d.ref)));
    entSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid));

    await batch.commit();
    clearAllLocalCaches(uid);
    await deleteUser(user);
  } catch (err) {
    if (err instanceof Error && err.message.includes('auth/requires-recent-login')) {
      throw new Error('REAUTH_REQUIRED');
    }
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// --- Admin Helpers (Protected by Firestore Security Rules) ---

export async function adminGenerateAccessCodes(
  program: ProgramId,
  count = 5,
  expiresAtDateStr?: string
): Promise<string[]> {
  const prefix = program === 'objectif-forme-30' ? 'SL30' : 'SL90';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const created: string[] = [];
  const batch = writeBatch(db);

  let expiresAtVal: Timestamp | null = null;
  if (expiresAtDateStr) {
    const dt = new Date(`${expiresAtDateStr}T23:59:59`);
    if (!Number.isNaN(dt.getTime())) {
      expiresAtVal = Timestamp.fromDate(dt);
    }
  }

  for (let i = 0; i < count; i++) {
    let suffix = '';
    for (let j = 0; j < 6; j++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const code = `${prefix}-${suffix}`;
    created.push(code);
    batch.set(doc(db, 'access_codes', code), {
      code,
      program,
      used: false,
      usedBy: null,
      usedAt: null,
      expiresAt: expiresAtVal,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'access_codes');
  }
}

export async function adminListAccessCodes(): Promise<AccessCodeRecord[]> {
  try {
    const q = query(collection(db, 'access_codes'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AccessCodeRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'access_codes');
  }
}

export async function adminListEmailGrants(): Promise<EmailGrantRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'email_grants'));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<EmailGrantRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'email_grants');
  }
}

export async function adminCreateEmailGrant(email: string, program: ProgramId): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const safeId = `${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${program}`.slice(0, 120);
  try {
    await setDoc(doc(db, 'email_grants', safeId), {
      email: cleanEmail,
      program,
      active: true,
      claimed: false,
      claimedBy: null,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `email_grants/${safeId}`);
  }
}

export async function adminRevokeEmailAccess(
  email: string,
  program: ProgramId,
  grantId?: string,
  uid?: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const safeId = grantId || `${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${program}`.slice(0, 120);
  try {
    const batch = writeBatch(db);
    const grantRef = doc(db, 'email_grants', safeId);
    const grantSnap = await getDoc(grantRef);
    let targetUid = uid;
    if (grantSnap.exists()) {
      const g = grantSnap.data() as EmailGrantRecord;
      if (!targetUid && g.claimedBy) targetUid = g.claimedBy;
      batch.delete(grantRef);
    }

    if (targetUid) {
      batch.delete(doc(db, 'entitlements', `${targetUid}_${program}`));
    } else {
      const userQ = query(collection(db, 'users'), where('email', '==', cleanEmail), limit(1));
      const userSnap = await getDocs(userQ);
      if (!userSnap.empty) {
        const matchedUid = userSnap.docs[0].id;
        batch.delete(doc(db, 'entitlements', `${matchedUid}_${program}`));
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `email_grants/${safeId}`);
  }
}

export async function adminGrantSelfOrUserByUid(uid: string, program: ProgramId): Promise<void> {
  const entitlementId = `${uid}_${program}`;
  try {
    await setDoc(doc(db, 'entitlements', entitlementId), {
      uid,
      program,
      active: true,
      source: 'admin_grant',
      grantedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `entitlements/${entitlementId}`);
  }
}

export async function adminSeedProgramBundles(): Promise<void> {
  const batch = writeBatch(db);
  (['objectif-forme-30', 'minceur-maison-90'] as ProgramId[]).forEach((pid) => {
    const bundle = DEMO_PROGRAMS[pid];
    batch.set(doc(db, 'program_bundles', pid), {
      ...bundle,
      updatedAt: serverTimestamp(),
    });
    setCachedProgramBundle(bundle);
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'program_bundles');
  }
}

export async function adminSaveProgramBundle(bundle: ProgramBundle): Promise<void> {
  const path = `program_bundles/${bundle.programId}`;
  try {
    const payload = {
      ...bundle,
      version: (bundle.version || 1) + 1,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'program_bundles', bundle.programId), payload);
    setCachedProgramBundle({ ...bundle, version: payload.version });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminSaveAppRecipe(recipe: Recipe): Promise<void> {
  const path = `app_recipes/${recipe.id}`;
  try {
    await setDoc(doc(db, 'app_recipes', recipe.id), {
      ...recipe,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminDeleteAppRecipe(recipeId: string): Promise<void> {
  const path = `app_recipes/${recipeId}`;
  try {
    await deleteDoc(doc(db, 'app_recipes', recipeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminDeleteUnusedCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'access_codes', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `access_codes/${code}`);
  }
}

// Strict privacy projection: ONLY administrative member metadata (never mood, personal notes, or health metrics)
export async function adminListMembers(): Promise<AdminMemberView[]> {
  try {
    const [usersSnap, entSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'entitlements')),
    ]);

    const entByUid = new Map<string, Entitlement[]>();
    entSnap.docs.forEach((d) => {
      const e = { id: d.id, ...(d.data() as Omit<Entitlement, 'id'>) };
      if (!e.active) return;
      const arr = entByUid.get(e.uid) || [];
      arr.push(e);
      entByUid.set(e.uid, arr);
    });

    return usersSnap.docs.map((d) => {
      const raw = d.data() as Partial<UserProfile>;
      const ts = raw.createdAt as Timestamp | undefined;
      const createdAtLabel =
        ts && typeof ts.toDate === 'function'
          ? ts.toDate().toISOString().slice(0, 10)
          : '-';
      return {
        uid: d.id,
        displayName: raw.displayName || 'Membre',
        email: raw.email || '',
        programId: raw.programId,
        onboardingCompleted: Boolean(raw.onboardingCompleted),
        activeEntitlements: entByUid.get(d.id) || [],
        createdAtLabel,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// Aggregated non-PII non-health admin statistics
export async function adminFetchAggregatedStats(recipes: Recipe[]): Promise<AdminAggregatedStats> {
  try {
    const [members, metricsSnap] = await Promise.all([
      adminListMembers(),
      getDocs(collection(db, 'analytics_metrics')),
    ]);

    const metrics = metricsSnap.docs.map((d) => d.data() as AnalyticsMetricRecord);

    const membersByProgram: Record<ProgramId, number> = {
      'objectif-forme-30': 0,
      'minceur-maison-90': 0,
    };

    let activeMembersCount = 0;
    members.forEach((m) => {
      if (m.activeEntitlements.length > 0) {
        activeMembersCount++;
        m.activeEntitlements.forEach((e) => {
          membersByProgram[e.program] = (membersByProgram[e.program] || 0) + 1;
        });
      }
    });

    const habitCompletionsCount = metrics.filter((m) => m.kind === 'habit_completed').length;
    const completedWorkoutsCount = metrics.filter((m) => m.kind === 'workout_completed').length;

    const expectedHabitsBaseline = Math.max(1, activeMembersCount * 4);
    const habitCompletionRatePct = Math.min(
      100,
      Math.round((habitCompletionsCount / expectedHabitsBaseline) * 100)
    );

    const recipeViewCounts = new Map<string, number>();
    metrics.forEach((m) => {
      if (m.kind === 'recipe_view' && m.recipeId) {
        recipeViewCounts.set(m.recipeId, (recipeViewCounts.get(m.recipeId) || 0) + 1);
      }
    });

    const recipeMap = new Map(recipes.map((r) => [r.id, r.title]));
    const topRecipes = Array.from(recipeViewCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([recipeId, views]) => ({
        recipeId,
        title: recipeMap.get(recipeId) || recipeId,
        views,
      }));

    // Aggregated weekly progression / drop-off cohorts (1..4+)
    const weekCohorts: Record<number, Set<string>> = {
      1: new Set(),
      2: new Set(),
      3: new Set(),
      4: new Set(),
    };
    metrics.forEach((m) => {
      if (m.weekNumber && m.cohortKey) {
        const capped = Math.min(4, Math.max(1, m.weekNumber));
        weekCohorts[capped].add(m.cohortKey);
      }
    });

    const baselineW1 = Math.max(activeMembersCount, weekCohorts[1].size, 1);
    const weeklyDropOff = [1, 2, 3, 4].map((w) => {
      const reached = w === 1 ? Math.max(activeMembersCount, weekCohorts[1].size) : weekCohorts[w].size;
      const retentionPct = Math.min(100, Math.round((reached / baselineW1) * 100));
      return {
        weekLabel: w === 4 ? 'Semaine 4+' : `Semaine ${w}`,
        reachedCount: reached,
        retentionPct,
      };
    });

    return {
      activeMembersCount,
      membersByProgram,
      habitCompletionsCount,
      habitCompletionRatePct,
      completedWorkoutsCount,
      topRecipes,
      weeklyDropOff,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analytics_metrics');
  }
}
