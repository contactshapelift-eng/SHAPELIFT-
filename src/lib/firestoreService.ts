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
  detectDeviceType,
  detectTrafficSource,
  getDateKeyOffset,
  getOrCreateSessionHash,
  PageEventRecord,
  PageEventType,
  shouldSkipDuplicateEvent,
  TrackedPageKey,
} from './analytics';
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
import { DEFAULT_OFFERS } from '../data/saasCatalog';
import {
  AccessCodeRecord,
  AdminAggregatedStats,
  AdminMemberView,
  AnalyticsMetricKind,
  AnalyticsMetricRecord,
  AppointmentRecord,
  AppointmentSpecialty,
  AppointmentStatus,
  CoachUsageRecord,
  CommunityComment,
  CommunityGroupId,
  CommunityPost,
  CommunityReactionType,
  CommunityReport,
  CouponRecord,
  DailyCheckin,
  EmailGrantRecord,
  Entitlement,
  FoodLogEntry,
  JournalEntry,
  MealPlanWeek,
  OfferPlan,
  PlanTier,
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
  if (payload.ageRange) safeData.ageRange = payload.ageRange;
  if (typeof payload.cookingTimeMin === 'number' && Number.isFinite(payload.cookingTimeMin)) {
    safeData.cookingTimeMin = Math.min(120, Math.max(5, Math.round(payload.cookingTimeMin)));
  }
  if (payload.equipment) safeData.equipment = payload.equipment;
  if (payload.mainChallenge) safeData.mainChallenge = payload.mainChallenge;
  if (payload.cuisineStyle) safeData.cuisineStyle = payload.cuisineStyle;
  if (payload.sleepQuality) safeData.sleepQuality = payload.sleepQuality;
  if (payload.diet) safeData.diet = payload.diet;
  if (cleanAllergies.length > 0 || !isNew) safeData.allergies = cleanAllergies;
  if (payload.reminderTime) safeData.reminderTime = payload.reminderTime;
  if (payload.reminderChannel) safeData.reminderChannel = payload.reminderChannel;
  if (payload.reminderTone) safeData.reminderTone = payload.reminderTone;
  if (payload.timezone) safeData.timezone = payload.timezone.trim().slice(0, 64);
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
  if (payload.country) safeData.country = payload.country.trim().slice(0, 80);
  if (typeof payload.marketingConsent === 'boolean') safeData.marketingConsent = payload.marketingConsent;
  if (typeof payload.termsAccepted === 'boolean') safeData.termsAccepted = payload.termsAccepted;
  if (Array.isArray(payload.completedWeeks)) {
    safeData.completedWeeks = Array.from(
      new Set(
        payload.completedWeeks
          .map((w) => Math.round(Number(w)))
          .filter((w) => Number.isFinite(w) && w >= 1 && w <= 52)
      )
    ).slice(0, 52);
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
        const entPayload: Record<string, unknown> = {
          uid: user.uid,
          program: grant.program,
          active: true,
          source: 'email_grant',
          code: grantDoc.id,
          grantedAt: serverTimestamp(),
        };
        if (grant.planTier) entPayload.planTier = grant.planTier;
        batch.set(doc(db, 'entitlements', entitlementId), entPayload);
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
    const entPayload: Record<string, unknown> = {
      uid,
      program: codeData.program,
      active: true,
      source: 'access_code',
      code: codeKey,
      grantedAt: serverTimestamp(),
    };
    if (codeData.planTier) entPayload.planTier = codeData.planTier;
    batch.set(doc(db, 'entitlements', entitlementId), entPayload);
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
    mealLogsSnap,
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
    getDocs(collection(db, 'users', uid, 'meal_logs')),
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
      foodLogs: mealLogsSnap.docs.map((d) => d.data()),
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
      'meal_logs',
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
  expiresAtDateStr?: string,
  planTier?: PlanTier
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
    const codeDoc: Record<string, unknown> = {
      code,
      program,
      used: false,
      usedBy: null,
      usedAt: null,
      expiresAt: expiresAtVal,
      createdAt: serverTimestamp(),
    };
    if (planTier) codeDoc.planTier = planTier;
    batch.set(doc(db, 'access_codes', code), codeDoc);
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

export async function adminCreateEmailGrant(
  email: string,
  program: ProgramId,
  planTier?: PlanTier
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const safeId = `${cleanEmail.replace(/[^a-z0-9]/g, '_')}_${program}`.slice(0, 120);
  const payload: Record<string, unknown> = {
    email: cleanEmail,
    program,
    active: true,
    claimed: false,
    claimedBy: null,
    createdAt: serverTimestamp(),
  };
  if (planTier) payload.planTier = planTier;
  try {
    await setDoc(doc(db, 'email_grants', safeId), payload);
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

export async function adminGrantSelfOrUserByUid(
  uid: string,
  program: ProgramId,
  planTier?: PlanTier
): Promise<void> {
  const entitlementId = `${uid}_${program}`;
  const payload: Record<string, unknown> = {
    uid,
    program,
    active: true,
    source: 'admin_grant',
    grantedAt: serverTimestamp(),
  };
  if (planTier) payload.planTier = planTier;
  try {
    await setDoc(doc(db, 'entitlements', entitlementId), payload);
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

// --- SaaS Ecosystem Persistence: Food Journal, Offers, Coupons, Community, Premium ---

function timestampToMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') return Date.parse(val) || 0;
  return 0;
}

export async function fetchFoodLogs(uid: string): Promise<FoodLogEntry[]> {
  const cached = getCachedModuleData<FoodLogEntry[]>(uid, 'meal_logs');
  if (typeof navigator !== 'undefined' && !navigator.onLine) return cached || [];
  try {
    const q = query(collection(db, 'users', uid, 'meal_logs'), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as FoodLogEntry);
    setCachedModuleData(uid, 'meal_logs', items);
    return items;
  } catch {
    return cached || [];
  }
}

export async function saveFoodLog(
  uid: string,
  entry: Omit<FoodLogEntry, 'id' | 'uid' | 'createdAt'>
): Promise<FoodLogEntry> {
  const id = `meal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: Record<string, unknown> = {
    id,
    uid,
    dateKey: entry.dateKey,
    timeLabel: entry.timeLabel.slice(0, 8),
    mealType: entry.mealType,
    title: entry.title.slice(0, 120),
    foods: entry.foods.slice(0, 400),
    families: entry.families.slice(0, 6),
    createdAt: serverTimestamp(),
  };
  if (entry.quantityNote) payload.quantityNote = entry.quantityNote.slice(0, 120);
  if (entry.comment) payload.comment = entry.comment.slice(0, 300);
  if (entry.analyzedByAi === true) payload.analyzedByAi = true;
  if (entry.aiSummary) payload.aiSummary = entry.aiSummary.slice(0, 360);
  if (entry.aiTip) payload.aiTip = entry.aiTip.slice(0, 280);
  const safeThumb =
    typeof entry.photoThumb === 'string' &&
    entry.photoThumb.length <= 32000 &&
    /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(entry.photoThumb)
      ? entry.photoThumb
      : undefined;
  if (safeThumb) payload.photoThumb = safeThumb;

  await setDoc(doc(db, 'users', uid, 'meal_logs', id), payload);
  return {
    id,
    uid,
    dateKey: entry.dateKey,
    timeLabel: entry.timeLabel,
    mealType: entry.mealType,
    title: entry.title,
    foods: entry.foods,
    quantityNote: entry.quantityNote,
    comment: entry.comment,
    families: entry.families,
    analyzedByAi: entry.analyzedByAi === true ? true : undefined,
    aiSummary: entry.aiSummary ? entry.aiSummary.slice(0, 360) : undefined,
    aiTip: entry.aiTip ? entry.aiTip.slice(0, 280) : undefined,
    photoThumb: safeThumb,
    createdAt: new Date().toISOString(),
  };
}

export async function deleteFoodLog(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'meal_logs', id));
}

export async function fetchPublicOffers(): Promise<OfferPlan[]> {
  try {
    const snap = await getDocs(collection(db, 'offers_config'));
    if (snap.empty) return DEFAULT_OFFERS;
    const overrides = new Map<string, Partial<OfferPlan>>();
    snap.docs.forEach((d) => overrides.set(d.id, d.data() as Partial<OfferPlan>));
    return DEFAULT_OFFERS.map((base) => {
      const ov = overrides.get(base.id);
      if (!ov) return base;
      return {
        ...base,
        priceEur: typeof ov.priceEur === 'number' ? ov.priceEur : base.priceEur,
        priceXof: typeof ov.priceXof === 'number' ? ov.priceXof : base.priceXof,
        durationDays: typeof ov.durationDays === 'number' ? ov.durationDays : base.durationDays,
        active: typeof ov.active === 'boolean' ? ov.active : base.active,
        whopPlanId: typeof ov.whopPlanId === 'string' && ov.whopPlanId ? ov.whopPlanId : base.whopPlanId,
        whopCheckoutUrl:
          typeof ov.whopCheckoutUrl === 'string' && ov.whopCheckoutUrl
            ? ov.whopCheckoutUrl
            : base.whopCheckoutUrl,
        saspayPaymentUrl:
          typeof ov.saspayPaymentUrl === 'string' && ov.saspayPaymentUrl
            ? ov.saspayPaymentUrl
            : base.saspayPaymentUrl,
      };
    });
  } catch {
    return DEFAULT_OFFERS;
  }
}

export async function adminSaveOffer(offer: OfferPlan): Promise<void> {
  const payload: Record<string, unknown> = {
    id: offer.id,
    tier: offer.tier,
    name: offer.name.slice(0, 60),
    priceEur: Math.max(0, Math.min(10000, Number(offer.priceEur) || 0)),
    priceXof: Math.max(0, Math.min(10000000, Math.round(Number(offer.priceXof) || 0))),
    durationDays: Math.max(1, Math.min(1095, Math.round(Number(offer.durationDays) || 30))),
    active: Boolean(offer.active),
    updatedAt: serverTimestamp(),
  };
  const cleanPlanId = (offer.whopPlanId || '').trim();
  if (cleanPlanId && /^plan_[a-zA-Z0-9_-]{3,80}$/.test(cleanPlanId)) {
    payload.whopPlanId = cleanPlanId;
  }
  const cleanUrl = (offer.whopCheckoutUrl || '').trim();
  if (cleanUrl && /^https:\/\/([a-zA-Z0-9-]+\.)?whop\.com\/[^\s]{1,300}$/.test(cleanUrl)) {
    payload.whopCheckoutUrl = cleanUrl;
  }
  const cleanSaspayUrl = (offer.saspayPaymentUrl || '').trim();
  if (cleanSaspayUrl && /^https:\/\/([a-zA-Z0-9-]+\.)?saspay\.me\/[^\s]{1,300}$/.test(cleanSaspayUrl)) {
    payload.saspayPaymentUrl = cleanSaspayUrl;
  }
  await setDoc(doc(db, 'offers_config', offer.id), payload);
}

export async function fetchMarketingConfig(): Promise<import('../types/app').MarketingPixelConfig> {
  const { DEFAULT_MARKETING_CONFIG, resolveSafeEbookCheckoutUrl } = await import('./pixels');
  try {
    const snap = await getDoc(doc(db, 'marketing_config', 'pixels'));
    if (!snap.exists()) return DEFAULT_MARKETING_CONFIG;
    const d = snap.data() as Record<string, unknown>;
    return {
      metaPixelId: typeof d.metaPixelId === 'string' ? d.metaPixelId : '',
      tiktokPixelId: typeof d.tiktokPixelId === 'string' ? d.tiktokPixelId : '',
      ga4MeasurementId: typeof d.ga4MeasurementId === 'string' ? d.ga4MeasurementId : '',
      gtmContainerId: typeof d.gtmContainerId === 'string' ? d.gtmContainerId : '',
      snapchatPixelId: typeof d.snapchatPixelId === 'string' ? d.snapchatPixelId : '',
      pinterestTagId: typeof d.pinterestTagId === 'string' ? d.pinterestTagId : '',
      ebookCheckoutUrl: resolveSafeEbookCheckoutUrl(
        typeof d.ebookCheckoutUrl === 'string' ? d.ebookCheckoutUrl : undefined
      ),
      ebookPriceEur:
        typeof d.ebookPriceEur === 'number' && Number.isFinite(d.ebookPriceEur) && d.ebookPriceEur > 0
          ? d.ebookPriceEur
          : 7,
      ebookPriceXof:
        typeof d.ebookPriceXof === 'number' && Number.isFinite(d.ebookPriceXof) && d.ebookPriceXof > 0
          ? Math.round(d.ebookPriceXof)
          : 4600,
      enabled: Boolean(d.enabled),
      respectCookieConsent: d.respectCookieConsent !== false,
    };
  } catch {
    return DEFAULT_MARKETING_CONFIG;
  }
}

export async function adminSaveMarketingConfig(
  cfg: import('../types/app').MarketingPixelConfig
): Promise<void> {
  const {
    isValidMetaPixelId,
    isValidTikTokPixelId,
    isValidGa4Id,
    isValidGtmId,
    isValidSnapPixelId,
    isValidPinterestTagId,
    resolveSafeEbookCheckoutUrl,
  } = await import('./pixels');

  const payload: Record<string, unknown> = {
    enabled: Boolean(cfg.enabled),
    respectCookieConsent: Boolean(cfg.respectCookieConsent),
    ebookCheckoutUrl: resolveSafeEbookCheckoutUrl(cfg.ebookCheckoutUrl),
    ebookPriceEur: Math.max(0, Math.min(10000, Number(cfg.ebookPriceEur) || 7)),
    ebookPriceXof: Math.max(0, Math.min(10000000, Math.round(Number(cfg.ebookPriceXof) || 4600))),
    updatedAt: serverTimestamp(),
  };

  const meta = (cfg.metaPixelId || '').trim();
  if (meta && isValidMetaPixelId(meta)) payload.metaPixelId = meta;

  const tiktok = (cfg.tiktokPixelId || '').trim().toUpperCase();
  if (tiktok && isValidTikTokPixelId(tiktok)) payload.tiktokPixelId = tiktok;

  const ga4 = (cfg.ga4MeasurementId || '').trim().toUpperCase();
  if (ga4 && isValidGa4Id(ga4)) payload.ga4MeasurementId = ga4;

  const gtm = (cfg.gtmContainerId || '').trim().toUpperCase();
  if (gtm && isValidGtmId(gtm)) payload.gtmContainerId = gtm;

  const snap = (cfg.snapchatPixelId || '').trim();
  if (snap && isValidSnapPixelId(snap)) payload.snapchatPixelId = snap;

  const pin = (cfg.pinterestTagId || '').trim();
  if (pin && isValidPinterestTagId(pin)) payload.pinterestTagId = pin;

  await setDoc(doc(db, 'marketing_config', 'pixels'), payload);
}

export async function adminListCoupons(): Promise<CouponRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'coupons'));
    return snap.docs.map((d) => d.data() as CouponRecord);
  } catch {
    return [];
  }
}

export async function adminSaveCoupon(coupon: CouponRecord): Promise<void> {
  const payload: Record<string, unknown> = {
    code: coupon.code.toUpperCase().slice(0, 24),
    discountType: coupon.discountType,
    discountValue: Math.max(1, Math.min(1000, Number(coupon.discountValue) || 1)),
    active: Boolean(coupon.active),
    createdAt: serverTimestamp(),
  };
  if (coupon.note) payload.note = coupon.note.slice(0, 120);
  await setDoc(doc(db, 'coupons', coupon.code.toUpperCase()), payload);
}

export async function adminDeleteCoupon(code: string): Promise<void> {
  await deleteDoc(doc(db, 'coupons', code));
}

export async function fetchCommunityPosts(groupId: CommunityGroupId): Promise<CommunityPost[]> {
  try {
    const q = query(collection(db, 'community_posts'), where('groupId', '==', groupId), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CommunityPost)
      .filter((p) => !p.hidden)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function createCommunityPost(input: {
  groupId: CommunityGroupId;
  authorUid: string;
  authorName: string;
  content: string;
}): Promise<void> {
  const id = `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'community_posts', id), {
    id,
    groupId: input.groupId,
    authorUid: input.authorUid,
    authorName: input.authorName.trim().slice(0, 80) || 'Membre',
    content: input.content.trim().slice(0, 1200),
    hidden: false,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'community_posts', postId));
}

export async function fetchPostComments(postId: string): Promise<CommunityComment[]> {
  try {
    const q = query(collection(db, 'community_posts', postId, 'comments'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CommunityComment)
      .sort((a, b) => timestampToMs(a.createdAt) - timestampToMs(b.createdAt));
  } catch {
    return [];
  }
}

export async function addPostComment(
  postId: string,
  input: { authorUid: string; authorName: string; content: string }
): Promise<void> {
  const id = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'community_posts', postId, 'comments', id), {
    id,
    postId,
    authorUid: input.authorUid,
    authorName: input.authorName.trim().slice(0, 80) || 'Membre',
    content: input.content.trim().slice(0, 600),
    createdAt: serverTimestamp(),
  });
}

export async function fetchPostReactions(
  postId: string,
  myUid: string
): Promise<{ counts: Record<CommunityReactionType, number>; mine: CommunityReactionType | null }> {
  const counts: Record<CommunityReactionType, number> = { soutien: 0, bravo: 0, inspiration: 0 };
  let mine: CommunityReactionType | null = null;
  try {
    const snap = await getDocs(collection(db, 'community_posts', postId, 'reactions'));
    snap.docs.forEach((d) => {
      const data = d.data() as { uid?: string; type?: CommunityReactionType };
      if (data.type && data.type in counts) {
        counts[data.type]++;
        if (d.id === myUid) mine = data.type;
      }
    });
  } catch {
    // Ignore offline reaction fetch error
  }
  return { counts, mine };
}

export async function togglePostReaction(
  postId: string,
  uid: string,
  type: CommunityReactionType | null
): Promise<void> {
  const ref = doc(db, 'community_posts', postId, 'reactions', uid);
  if (!type) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, {
      uid,
      type,
      createdAt: serverTimestamp(),
    });
  }
}

export async function reportCommunityPost(input: {
  postId: string;
  postExcerpt: string;
  reporterUid: string;
  reason: string;
}): Promise<void> {
  const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'community_reports', id), {
    id,
    postId: input.postId.slice(0, 128),
    postExcerpt: input.postExcerpt.slice(0, 200),
    reporterUid: input.reporterUid,
    reason: input.reason.slice(0, 200),
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export async function adminListReports(): Promise<CommunityReport[]> {
  try {
    const snap = await getDocs(collection(db, 'community_reports'));
    return snap.docs
      .map((d) => d.data() as CommunityReport)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function adminResolveReport(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<void> {
  await updateDoc(doc(db, 'community_reports', reportId), { status });
}

export async function fetchUserAppointments(uid: string): Promise<AppointmentRecord[]> {
  try {
    const q = query(collection(db, 'premium_appointments'), where('clientUid', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AppointmentRecord)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function adminListAppointments(): Promise<AppointmentRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'premium_appointments'));
    return snap.docs
      .map((d) => d.data() as AppointmentRecord)
      .sort((a, b) => timestampToMs(b.createdAt) - timestampToMs(a.createdAt));
  } catch {
    return [];
  }
}

export async function createAppointment(input: {
  clientUid: string;
  clientName: string;
  clientEmail: string;
  specialty: AppointmentSpecialty;
  preferredDate: string;
  preferredSlot: string;
  clientNote?: string;
}): Promise<void> {
  const id = `appt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: Record<string, unknown> = {
    id,
    clientUid: input.clientUid,
    clientName: input.clientName.slice(0, 80) || 'Membre',
    clientEmail: input.clientEmail.slice(0, 200),
    specialty: input.specialty,
    preferredDate: input.preferredDate.slice(0, 10),
    preferredSlot: input.preferredSlot.slice(0, 40),
    status: 'requested',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.clientNote) payload.clientNote = input.clientNote.slice(0, 600);
  await setDoc(doc(db, 'premium_appointments', id), payload);
}

export async function updateAppointment(
  id: string,
  patch: { status?: AppointmentStatus; specialistNote?: string }
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status) payload.status = patch.status;
  if (typeof patch.specialistNote === 'string') {
    payload.specialistNote = patch.specialistNote.slice(0, 1500);
  }
  await updateDoc(doc(db, 'premium_appointments', id), payload);
}

// --- First-Party Non-PII Page & Conversion Analytics ---

export async function recordPageEvent(
  event: PageEventType,
  page: TrackedPageKey,
  options?: { dedup?: boolean; ttlMs?: number }
): Promise<void> {
  try {
    const shouldDedup = options?.dedup !== false;
    if (shouldDedup) {
      const ttl = event === 'page_view' || event === 'app_tab_view' ? 4000 : 800;
      if (shouldSkipDuplicateEvent(`${event}:${page}`, options?.ttlMs ?? ttl)) {
        return;
      }
    }
    const id = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    const payload = {
      id,
      event,
      page,
      source: detectTrafficSource(),
      device: detectDeviceType(),
      sessionHash: getOrCreateSessionHash(),
      dateKey: getDateKeyOffset(0),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'page_events', id), payload);
  } catch {
    // First-party analytics must never interrupt navigation or checkout
  }
}

export async function adminFetchPageEvents(days: number): Promise<PageEventRecord[]> {
  const safeDays = Math.max(2, Math.min(90, Math.round(days)));
  const cutoff = getDateKeyOffset(safeDays - 1);
  try {
    const q = query(
      collection(db, 'page_events'),
      where('dateKey', '>=', cutoff),
      limit(3000)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PageEventRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'page_events');
    return [];
  }
}

