import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Leaf,
  RefreshCw,
  Sprout,
  User as UserIcon,
} from 'lucide-react';
import { auth, isOfflineError, testFirestoreConnection } from './lib/firebase';
import {
  claimPendingEmailGrants,
  createOrUpdateUserProfile,
  deleteJournalEntry,
  fetchFavoriteRecipes,
  fetchJournalEntries,
  fetchMealPlanWeek,
  fetchMergedRecipesOnce,
  fetchProgramBundleOnce,
  fetchRecentCheckins,
  fetchShoppingListWeek,
  fetchUserEntitlements,
  fetchUserProfile,
  fetchWeeklyReviews,
  fetchWorkoutLogs,
  getIsoWeekKey,
  getTodayDateKey,
  recordAnalyticsMetric,
  saveJournalEntry,
  saveMealPlanWeek,
  saveShoppingListWeek,
  saveWeeklyReview,
  saveWorkoutLog,
  toggleFavoriteRecipe,
  upsertDailyCheckin,
  verifyAndBootstrapAdmin,
} from './lib/firestoreService';
import { setCachedCheckins, setCachedModuleData, setCachedProfile } from './lib/cache';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
} from './lib/offlineSync';
import { sendDeviceReminderNotification } from './lib/reminders';
import { DEMO_PROGRAMS } from './data/demoPrograms';
import { RECIPES_CATALOG } from './data/recipesData';
import {
  AmbientSoundType,
  DailyCheckin,
  Entitlement,
  JournalEntry,
  MealPlanWeek,
  ProgramBundle,
  ProgramId,
  Recipe,
  ShoppingListWeek,
  TabId,
  UserProfile,
  WeeklyReview,
  WorkoutCircuit,
  WorkoutLog,
} from './types/app';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider, useTheme } from './components/ThemeProvider';
import { AuthGate } from './components/AuthGate';
import { AccessUnlockView } from './components/AccessUnlockView';
import { OnboardingFlow } from './components/OnboardingFlow';
import { GardenView } from './components/GardenView';
import { TodayView } from './components/TodayView';
import { GuidedWorkoutModal } from './components/GuidedWorkoutModal';
import { RecipesView } from './components/RecipesView';
import { TrackingView } from './components/TrackingView';
import { ProfileAndPrivacyView } from './components/ProfileAndPrivacyView';
import { AdminPanelModal } from './components/AdminPanelModal';
import { PrivacyModal } from './components/PrivacyModal';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { triggerHaptic } from './lib/haptics';

function MainApp() {
  const { setPreference } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [programBundle, setProgramBundle] = useState<ProgramBundle>(
    DEMO_PROGRAMS['objectif-forme-30']
  );
  const [recipes, setRecipes] = useState<Recipe[]>(RECIPES_CATALOG);
  const [recentCheckins, setRecentCheckins] = useState<DailyCheckin[]>([]);

  // Turn 3 Action Modules State
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [mealPlan, setMealPlan] = useState<MealPlanWeek | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListWeek | null>(null);
  const [weeklyReviews, setWeeklyReviews] = useState<WeeklyReview[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [activeWorkoutCircuit, setActiveWorkoutCircuit] = useState<WorkoutCircuit | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('jardin');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminDeniedNotice, setAdminDeniedNotice] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [justSyncedCount, setJustSyncedCount] = useState(0);

  const openAdminRoute = useCallback(() => {
    if (!isAdmin) return;
    setAdminDeniedNotice(false);
    setAdminOpen(true);
    if (!window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', '/admin');
    }
  }, [isAdmin]);

  const closeAdminRoute = useCallback(() => {
    setAdminOpen(false);
    if (window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', '/');
    }
  }, []);

  useEffect(() => {
    if (window.location.pathname.startsWith('/admin')) {
      if (isAdmin) {
        setAdminOpen(true);
        setAdminDeniedNotice(false);
      } else if (authReady && !loadingData && user) {
        setAdminDeniedNotice(true);
        window.history.replaceState(null, '', '/');
      }
    }
  }, [isAdmin, authReady, loadingData, user]);

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname.startsWith('/admin') && isAdmin) {
        setAdminOpen(true);
      } else {
        setAdminOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAdmin]);

  const loadModuleCollections = useCallback(async (uid: string) => {
    const weekKey = getIsoWeekKey();
    const [wLogs, favs, mPlan, sList, wReviews, jEntries] = await Promise.all([
      fetchWorkoutLogs(uid),
      fetchFavoriteRecipes(uid),
      fetchMealPlanWeek(uid, weekKey),
      fetchShoppingListWeek(uid, weekKey),
      fetchWeeklyReviews(uid),
      fetchJournalEntries(uid),
    ]);
    setWorkoutLogs(wLogs);
    setFavoriteIds(favs);
    setMealPlan(mPlan);
    setShoppingList(sList);
    setWeeklyReviews(wReviews);
    setJournalEntries(jEntries);
  }, []);

  const loadUserWorkspace = useCallback(
    async (u: User) => {
      setLoadingData(true);
      setWorkspaceError(null);
      try {
        const [adminStatus, claimed] = await Promise.all([
          verifyAndBootstrapAdmin(u),
          claimPendingEmailGrants(u),
        ]);
        setIsAdmin(adminStatus);
        void claimed;

        const [prof, ents] = await Promise.all([
          fetchUserProfile(u.uid),
          fetchUserEntitlements(u.uid),
        ]);
        setProfile(prof);
        setEntitlements(ents);

        if (prof?.theme) {
          setPreference(prof.theme);
        }

        const activePrograms = ents.filter((e) => e.active).map((e) => e.program);
        if (activePrograms.length > 0) {
          const chosenProgram: ProgramId =
            prof?.programId && activePrograms.includes(prof.programId)
              ? prof.programId
              : activePrograms[0];

          const [bundle, mergedRecipes, checkins] = await Promise.all([
            fetchProgramBundleOnce(chosenProgram),
            fetchMergedRecipesOnce(),
            fetchRecentCheckins(u.uid),
            loadModuleCollections(u.uid),
          ]);
          setProgramBundle(bundle);
          setRecipes(mergedRecipes);
          setRecentCheckins(checkins);

          // Anonymous daily cohort ping for weekly drop-off statistics (no PII / no health data)
          const dateKey = getTodayDateKey();
          const pingKey = `sl_week_ping_${u.uid.slice(0, 8)}_${dateKey}`;
          try {
            if (!localStorage.getItem(pingKey)) {
              localStorage.setItem(pingKey, '1');
              const approxWeek = Math.max(1, Math.ceil((checkins.length + 1) / 7));
              const anonCohort = `${chosenProgram}_m_${u.uid.slice(0, 6)}`;
              void recordAnalyticsMetric('week_active', chosenProgram, {
                weekNumber: approxWeek,
                cohortKey: anonCohort,
              });
            }
          } catch {
            // Ignore storage errors
          }
        }
      } catch (err) {
        if (isOfflineError(err)) {
          setWorkspaceError(
            'La connexion à ton espace est momentanément indisponible. Vérifie ton réseau puis réessaie.'
          );
        } else {
          setWorkspaceError(
            'Impossible de charger ton espace pour le moment. Tu peux réessayer dans un instant.'
          );
        }
      } finally {
        setLoadingData(false);
      }
    },
    [setPreference, loadModuleCollections]
  );

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadUserWorkspace(nextUser);
      } else {
        setProfile(null);
        setEntitlements([]);
        setRecentCheckins([]);
        setWorkoutLogs([]);
        setFavoriteIds([]);
        setMealPlan(null);
        setShoppingList(null);
        setWeeklyReviews([]);
        setJournalEntries([]);
        setIsAdmin(false);
      }
    });
    return () => unsub();
  }, [loadUserWorkspace]);

  // Offline Queue Sync on Mount + Network Reconnect
  const runOfflineSync = useCallback(async (uid: string) => {
    const queued = getOfflineQueue(uid);
    setPendingSyncCount(queued.length);
    if (queued.length === 0 || !navigator.onLine) return;
    setSyncingOffline(true);
    try {
      const synced = await flushOfflineQueue(uid);
      const remaining = getOfflineQueue(uid).length;
      setPendingSyncCount(remaining);
      if (synced > 0) {
        setJustSyncedCount(synced);
        window.setTimeout(() => setJustSyncedCount(0), 4500);
      }
    } finally {
      setSyncingOffline(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setPendingSyncCount(0);
      return;
    }
    void runOfflineSync(user.uid);
    const onOnline = () => {
      void runOfflineSync(user.uid);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user, runOfflineSync]);

  // Daily Device Reminder Scheduler (triggers gently once per day when granted)
  useEffect(() => {
    if (
      !user ||
      !profile?.remindersConsentAccepted ||
      profile.reminderChannel === 'email' ||
      profile.reminderChannel === 'none' ||
      !profile.reminderTime
    ) {
      return;
    }

    const checkReminder = () => {
      const now = new Date();
      const [hStr, mStr] = (profile.reminderTime || '08:30').split(':');
      const targetH = Number(hStr);
      const targetM = Number(mStr);
      if (Number.isNaN(targetH) || Number.isNaN(targetM)) return;

      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = targetH * 60 + targetM;
      // Trigger within a 10-minute window after scheduled time, once per day
      if (currentMinutes < targetMinutes || currentMinutes > targetMinutes + 10) return;

      const dateKey = getTodayDateKey();
      const notifiedKey = `sl_notified_${user.uid}_${dateKey}`;
      try {
        if (localStorage.getItem(notifiedKey)) return;
        void sendDeviceReminderNotification(
          'SHAPELIFT — Mon Jardin',
          `Bonjour ${profile.displayName}, prends un instant doux pour arroser ton jardin aujourd’hui.`
        ).then((sent) => {
          if (sent) {
            try {
              localStorage.setItem(notifiedKey, '1');
            } catch {
              // Ignore
            }
          }
        });
      } catch {
        // Ignore storage errors
      }
    };

    checkReminder();
    const interval = window.setInterval(checkReminder, 45000);
    return () => window.clearInterval(interval);
  }, [
    user,
    profile?.remindersConsentAccepted,
    profile?.reminderChannel,
    profile?.reminderTime,
    profile?.displayName,
  ]);

  const refreshEntitlements = useCallback(async () => {
    if (!user) return;
    const ents = await fetchUserEntitlements(user.uid);
    setEntitlements(ents);
    const active = ents.filter((e) => e.active).map((e) => e.program);
    if (active.length > 0) {
      const target =
        profile?.programId && active.includes(profile.programId) ? profile.programId : active[0];
      const [bundle, mergedRecipes, checkins] = await Promise.all([
        fetchProgramBundleOnce(target),
        fetchMergedRecipesOnce(),
        fetchRecentCheckins(user.uid),
        loadModuleCollections(user.uid),
      ]);
      setProgramBundle(bundle);
      setRecipes(mergedRecipes);
      setRecentCheckins(checkins);
    }
  }, [user, profile?.programId, loadModuleCollections]);

  const handleContentChanged = useCallback(async () => {
    const activePid = profile?.programId || programBundle.programId;
    const [freshBundle, freshRecipes] = await Promise.all([
      fetchProgramBundleOnce(activePid, true),
      fetchMergedRecipesOnce(true),
    ]);
    setProgramBundle(freshBundle);
    setRecipes(freshRecipes);
  }, [profile?.programId, programBundle.programId]);

  const todayKey = getTodayDateKey();
  const todayCheckin = useMemo<DailyCheckin>(() => {
    const found = recentCheckins.find((c) => c.dateKey === todayKey);
    if (found) return found;
    return {
      uid: user?.uid || '',
      dateKey: todayKey,
      mealsDone: false,
      movementDone: false,
      waterDone: false,
      sleepDone: false,
      energyLevel: 3,
      mood: 'Sereine',
      restingDay: false,
    };
  }, [recentCheckins, todayKey, user?.uid]);

  const handleUpdateCheckin = async (next: DailyCheckin) => {
    if (!user) return;
    const prev = recentCheckins.find((c) => c.dateKey === next.dateKey);
    const existed = Boolean(prev);
    const updatedList = existed
      ? recentCheckins.map((c) => (c.dateKey === next.dateKey ? next : c))
      : [next, ...recentCheckins];

    const newlyCompletedHabit =
      (!prev?.mealsDone && next.mealsDone) ||
      (!prev?.movementDone && next.movementDone) ||
      (!prev?.waterDone && next.waterDone) ||
      (!prev?.sleepDone && next.sleepDone);

    if (newlyCompletedHabit) {
      void recordAnalyticsMetric(
        'habit_completed',
        profile?.programId || programBundle.programId
      );
    }

    setRecentCheckins(updatedList);
    setCachedCheckins(user.uid, updatedList);
    if (!navigator.onLine) {
      setPendingSyncCount(
        enqueueOfflineMutation(user.uid, {
          id: `chk_${next.dateKey}`,
          kind: 'upsert_checkin',
          checkin: {
            dateKey: next.dateKey,
            mealsDone: next.mealsDone,
            movementDone: next.movementDone,
            waterDone: next.waterDone,
            sleepDone: next.sleepDone,
            energyLevel: next.energyLevel,
            mood: next.mood,
            restingDay: next.restingDay,
            dayStarted: next.dayStarted,
          },
          existsAlready: existed,
        })
      );
      return;
    }
    try {
      await upsertDailyCheckin(user.uid, next, existed);
    } catch (err) {
      if (isOfflineError(err) || !navigator.onLine) {
        setPendingSyncCount(
          enqueueOfflineMutation(user.uid, {
            id: `chk_${next.dateKey}`,
            kind: 'upsert_checkin',
            checkin: {
              dateKey: next.dateKey,
              mealsDone: next.mealsDone,
              movementDone: next.movementDone,
              waterDone: next.waterDone,
              sleepDone: next.sleepDone,
              energyLevel: next.energyLevel,
              mood: next.mood,
              restingDay: next.restingDay,
              dayStarted: next.dayStarted,
            },
            existsAlready: existed,
          })
        );
      } else {
        throw err;
      }
    }
  };

  const handleUpdateProfile = async (patch: Partial<UserProfile>) => {
    if (!user || !profile) return;
    const merged: UserProfile = { ...profile, ...patch };
    setProfile(merged);
    setCachedProfile(user.uid, merged);
    if (patch.programId && patch.programId !== profile.programId) {
      const bundle = await fetchProgramBundleOnce(patch.programId);
      setProgramBundle(bundle);
    }
    if (!navigator.onLine) {
      setPendingSyncCount(
        enqueueOfflineMutation(user.uid, {
          id: 'profile',
          kind: 'update_profile',
          profile: merged,
        })
      );
      return;
    }
    try {
      await createOrUpdateUserProfile(user.uid, merged, false);
    } catch (err) {
      if (isOfflineError(err) || !navigator.onLine) {
        setPendingSyncCount(
          enqueueOfflineMutation(user.uid, {
            id: 'profile',
            kind: 'update_profile',
            profile: merged,
          })
        );
      } else {
        throw err;
      }
    }
  };

  const handleClaimRestDay = async (weekKey: string) => {
    if (!profile) return;
    const current = profile.restDaysUsedWeeks || [];
    if (current.includes(weekKey)) return;
    await handleUpdateProfile({ restDaysUsedWeeks: [...current, weekKey] });
  };

  const handleToggleSound = (enabled: boolean, type: AmbientSoundType) => {
    if (!profile) return;
    void handleUpdateProfile({ soundAmbientEnabled: enabled, soundAmbientType: type });
  };

  const handleToggleWeeklyHabit = async (habitKey: string) => {
    if (!profile) return;
    const current = profile.weeklyHabitsDone || [];
    const next = current.includes(habitKey)
      ? current.filter((h) => h !== habitKey)
      : [...current, habitKey].slice(-60);
    await handleUpdateProfile({ weeklyHabitsDone: next });
  };

  // --- Turn 3 Handlers ---

  const handleCompleteWorkout = async (entry: Omit<WorkoutLog, 'uid' | 'createdAt'>) => {
    if (!user) return;
    const saved = await saveWorkoutLog(user.uid, entry);
    const nextLogs = [saved, ...workoutLogs].slice(0, 40);
    setWorkoutLogs(nextLogs);
    setCachedModuleData(user.uid, 'workouts', nextLogs);
    void recordAnalyticsMetric(
      'workout_completed',
      profile?.programId || programBundle.programId
    );
    // Also mark movementDone on today's checkin to bloom the garden flower
    if (!todayCheckin.movementDone) {
      await handleUpdateCheckin({ ...todayCheckin, movementDone: true });
    }
  };

  const handleToggleFavorite = async (recipeId: string) => {
    if (!user) return;
    const isFav = favoriteIds.includes(recipeId);
    const next = isFav ? favoriteIds.filter((id) => id !== recipeId) : [recipeId, ...favoriteIds];
    setFavoriteIds(next);
    setCachedModuleData(user.uid, 'favorites', next);
    await toggleFavoriteRecipe(user.uid, recipeId, isFav);
  };

  const handleSaveMealPlan = async (slots: Record<string, string>) => {
    if (!user) return;
    const weekKey = getIsoWeekKey();
    const existsAlready = Boolean(mealPlan);
    const next: MealPlanWeek = { uid: user.uid, weekKey, slots };
    setMealPlan(next);
    setCachedModuleData(user.uid, `meal_plan_${weekKey}`, next);
    if (!navigator.onLine) {
      setPendingSyncCount(
        enqueueOfflineMutation(user.uid, {
          id: `mp_${weekKey}`,
          kind: 'save_meal_plan',
          weekKey,
          slots,
          existsAlready,
        })
      );
      return;
    }
    try {
      await saveMealPlanWeek(user.uid, weekKey, slots, existsAlready);
    } catch (err) {
      if (isOfflineError(err) || !navigator.onLine) {
        setPendingSyncCount(
          enqueueOfflineMutation(user.uid, {
            id: `mp_${weekKey}`,
            kind: 'save_meal_plan',
            weekKey,
            slots,
            existsAlready,
          })
        );
      } else {
        throw err;
      }
    }
  };

  const handleSaveShoppingList = async (checkedKeys: string[], customItems: string[]) => {
    if (!user) return;
    const weekKey = getIsoWeekKey();
    const existsAlready = Boolean(shoppingList);
    const next: ShoppingListWeek = { uid: user.uid, weekKey, checkedKeys, customItems };
    setShoppingList(next);
    setCachedModuleData(user.uid, `shopping_${weekKey}`, next);
    if (!navigator.onLine) {
      setPendingSyncCount(
        enqueueOfflineMutation(user.uid, {
          id: `sl_${weekKey}`,
          kind: 'save_shopping_list',
          weekKey,
          checkedKeys,
          customItems,
          existsAlready,
        })
      );
      return;
    }
    try {
      await saveShoppingListWeek(user.uid, weekKey, checkedKeys, customItems, existsAlready);
    } catch (err) {
      if (isOfflineError(err) || !navigator.onLine) {
        setPendingSyncCount(
          enqueueOfflineMutation(user.uid, {
            id: `sl_${weekKey}`,
            kind: 'save_shopping_list',
            weekKey,
            checkedKeys,
            customItems,
            existsAlready,
          })
        );
      } else {
        throw err;
      }
    }
  };

  const handleSaveWeeklyReview = async (
    review: Omit<WeeklyReview, 'uid' | 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => {
    if (!user) return;
    const fullReview: WeeklyReview = { ...review, uid: user.uid };
    const next = isExisting
      ? weeklyReviews.map((r) => (r.weekKey === review.weekKey ? fullReview : r))
      : [fullReview, ...weeklyReviews];
    setWeeklyReviews(next);
    setCachedModuleData(user.uid, 'weekly_reviews', next);
    await saveWeeklyReview(user.uid, review, isExisting);
  };

  const handleSaveJournalEntry = async (
    entry: Omit<JournalEntry, 'uid' | 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => {
    if (!user) return;
    const full: JournalEntry = { ...entry, uid: user.uid };
    const next = isExisting
      ? journalEntries.map((j) => (j.id === entry.id ? full : j))
      : [full, ...journalEntries];
    setJournalEntries(next);
    setCachedModuleData(user.uid, 'journal', next);
    await saveJournalEntry(user.uid, entry, isExisting);
  };

  const handleDeleteJournalEntry = async (entryId: string) => {
    if (!user) return;
    const next = journalEntries.filter((j) => j.id !== entryId);
    setJournalEntries(next);
    setCachedModuleData(user.uid, 'journal', next);
    await deleteJournalEntry(user.uid, entryId);
  };

  if (!authReady || (user && loadingData && !profile && entitlements.length === 0)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] gap-3">
        <div className="h-12 w-12 rounded-2xl bg-[#E4F0E4] dark:bg-[#0C291C] flex items-center justify-center animate-pulse">
          <Leaf className="w-6 h-6 text-[#1B6849] dark:text-[#E8774E]" />
        </div>
        <p className="text-sm font-medium opacity-75">Ouverture de ton jardin…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGate onOpenPrivacy={() => setPrivacyOpen(true)} />
        <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      </>
    );
  }

  if (workspaceError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBFCF6] dark:bg-[#061810] px-6 py-12 text-[#07452C] dark:text-[#F4F7F2]">
        <div className="max-w-md w-full rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/15 p-8 text-center shadow-lg space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/30 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4]">
            <Leaf className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-semibold">Connexion au jardin</h1>
          <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
            {workspaceError}
          </p>
          <button
            type="button"
            onClick={() => void loadUserWorkspace(user)}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-medium min-h-[44px] hover:opacity-90 transition-opacity"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Réessayer</span>
          </button>
        </div>
      </div>
    );
  }

  const activePrograms = entitlements.filter((e) => e.active).map((e) => e.program);

  if (activePrograms.length === 0) {
    return (
      <>
        <AccessUnlockView
          user={user}
          isAdmin={isAdmin}
          onUnlocked={async () => {
            await refreshEntitlements();
          }}
          onOpenAdmin={openAdminRoute}
          onOpenPrivacy={() => setPrivacyOpen(true)}
        />
        <AdminPanelModal
          open={adminOpen}
          user={user}
          recipes={recipes}
          onClose={closeAdminRoute}
          onRefreshEntitlements={refreshEntitlements}
          onContentChanged={handleContentChanged}
        />
        <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      </>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return (
      <OnboardingFlow
        user={user}
        availablePrograms={activePrograms}
        existingProfile={profile}
        onComplete={(completed) => {
          setProfile(completed);
          if (completed.programId) {
            void fetchProgramBundleOnce(completed.programId).then(setProgramBundle);
          }
        }}
      />
    );
  }

  const navItems: { id: TabId; label: string; Icon: React.ElementType }[] = [
    { id: 'jardin', label: 'Jardin', Icon: Sprout },
    { id: 'aujourdhui', label: 'Aujourd’hui', Icon: CalendarCheck2 },
    { id: 'recettes', label: 'Recettes', Icon: BookOpen },
    { id: 'suivi', label: 'Suivi', Icon: BarChart3 },
    { id: 'moi', label: 'Moi', Icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#07452C] focus:text-[#FBFCF6] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold"
      >
        Aller au contenu principal
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-white/75 dark:bg-[#0C291C]/65 backdrop-blur-md p-5 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5 px-2">
            <span className="h-10 w-10 rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] flex items-center justify-center">
              <Leaf className="w-5 h-5" />
            </span>
            <div>
              <div className="font-display font-semibold text-base leading-tight">SHAPELIFT</div>
              <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">Mon Jardin</div>
            </div>
          </div>

          <nav aria-label="Navigation principale" className="space-y-1.5">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    triggerHaptic('soft');
                    setActiveTab(id);
                  }}
                  className={`w-full min-h-[46px] rounded-2xl px-4 text-sm font-medium flex items-center gap-3 transition-colors ${
                    active
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] shadow-sm'
                      : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:bg-[#E4F0E4]/55 dark:hover:bg-[#1B6849]/30'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          <PWAInstallButton variant="compact" />
          <p className="px-2 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60">
            À ton rythme, pas à pas.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main id="main-content" tabIndex={-1} className="flex-1 lg:pl-64 pb-24 lg:pb-12 focus:outline-none">
        <div className="max-w-5xl mx-auto px-4 pt-4 sm:px-8 sm:pt-8">
          <div className="lg:hidden flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] flex items-center justify-center">
                <Leaf className="w-4 h-4" />
              </span>
              <span className="text-sm font-semibold tracking-tight">SHAPELIFT</span>
            </div>
            <PWAInstallButton variant="compact" />
          </div>

          {adminDeniedNotice && (
            <div
              role="alert"
              className="mb-4 rounded-2xl bg-[#E8774E]/15 border border-[#E8774E]/40 px-4 py-3 text-xs text-[#8C3618] dark:text-[#FFC0AA] flex items-center justify-between gap-3"
            >
              <span>L’espace /admin est réservé au compte administrateur autorisé.</span>
              <button
                type="button"
                onClick={() => setAdminDeniedNotice(false)}
                className="font-semibold underline shrink-0"
              >
                Fermer
              </button>
            </div>
          )}

          {activeTab === 'jardin' && (
            <GardenView
              profile={profile}
              todayCheckin={todayCheckin}
              recentCheckins={recentCheckins}
              programBundle={programBundle}
              onNavigate={setActiveTab}
              onToggleSound={handleToggleSound}
              onUpdateCheckin={handleUpdateCheckin}
            />
          )}

          {activeTab === 'aujourdhui' && (
            <TodayView
              profile={profile}
              programBundle={programBundle}
              todayCheckin={todayCheckin}
              recentCheckins={recentCheckins}
              workoutLogs={workoutLogs}
              onStartWorkout={(circuit) => setActiveWorkoutCircuit(circuit)}
              onUpdateCheckin={handleUpdateCheckin}
              onClaimRestDay={handleClaimRestDay}
              onToggleWeeklyHabit={handleToggleWeeklyHabit}
            />
          )}

          {activeTab === 'recettes' && (
            <RecipesView
              profile={profile}
              recipes={recipes}
              favoriteIds={favoriteIds}
              mealPlan={mealPlan}
              shoppingList={shoppingList}
              onToggleFavorite={handleToggleFavorite}
              onSaveMealPlan={handleSaveMealPlan}
              onSaveShoppingList={handleSaveShoppingList}
              onRecipeViewed={(r) =>
                void recordAnalyticsMetric('recipe_view', profile.programId || programBundle.programId, {
                  recipeId: r.id,
                })
              }
            />
          )}

          {activeTab === 'suivi' && (
            <TrackingView
              profile={profile}
              recentCheckins={recentCheckins}
              workoutLogs={workoutLogs}
              weeklyReviews={weeklyReviews}
              journalEntries={journalEntries}
              onSaveWeeklyReview={handleSaveWeeklyReview}
              onSaveJournalEntry={handleSaveJournalEntry}
              onDeleteJournalEntry={handleDeleteJournalEntry}
            />
          )}

          {activeTab === 'moi' && (
            <ProfileAndPrivacyView
              user={user}
              profile={profile}
              entitlements={entitlements}
              programBundle={programBundle}
              recipes={recipes}
              isAdmin={isAdmin}
              onUpdateProfile={handleUpdateProfile}
              onRefreshEntitlements={refreshEntitlements}
              onOpenPrivacy={() => setPrivacyOpen(true)}
              onOpenAdmin={openAdminRoute}
              onReplayOnboarding={() => {
                void handleUpdateProfile({ onboardingCompleted: false });
              }}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (5 Tabs) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/90 dark:bg-[#0C291C]/92 backdrop-blur-md border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center max-w-lg mx-auto">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  triggerHaptic('soft');
                  setActiveTab(id);
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[#07452C] dark:text-[#E8774E] font-semibold'
                    : 'text-[#07452C]/55 dark:text-[#E4F0E4]/55'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.3 : 1.8} />
                <span className="text-[10px] leading-none tracking-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineBanner
        pendingCount={pendingSyncCount}
        justSyncedCount={justSyncedCount}
        isSyncing={syncingOffline}
      />

      <GuidedWorkoutModal
        circuit={activeWorkoutCircuit}
        profile={profile}
        onClose={() => setActiveWorkoutCircuit(null)}
        onCompleteSession={handleCompleteWorkout}
      />

      <AdminPanelModal
        open={adminOpen}
        user={user}
        recipes={recipes}
        onClose={closeAdminRoute}
        onRefreshEntitlements={refreshEntitlements}
        onContentChanged={handleContentChanged}
      />
      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <MainApp />
        </ThemeProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
