import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import {
  BarChart3,
  BookHeart,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  CheckSquare,
  Crown,
  Dumbbell,
  LayoutDashboard,
  Leaf,
  Library,
  Map as MapIcon,
  MoreHorizontal,
  RefreshCw,
  Shield,
  Sparkles,
  Sprout,
  User as UserIcon,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { auth, isOfflineError, testFirestoreConnection } from './lib/firebase';
import {
  claimPendingEmailGrants,
  createOrUpdateUserProfile,
  deleteFoodLog,
  deleteJournalEntry,
  fetchFavoriteRecipes,
  fetchFoodLogs,
  fetchJournalEntries,
  fetchMarketingConfig,
  fetchMealPlanWeek,
  fetchMergedRecipesOnce,
  fetchProgramBundleOnce,
  fetchPublicOffers,
  fetchRecentCheckins,
  fetchShoppingListWeek,
  fetchUserEntitlements,
  fetchUserProfile,
  fetchWeeklyReviews,
  fetchWorkoutLogs,
  getIsoWeekKey,
  getTodayDateKey,
  recordAnalyticsMetric,
  recordPageEvent,
  saveFoodLog,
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
import {
  detectUserTimezone,
  sendDeviceReminderNotification,
  syncEmailReminderPreference,
} from './lib/reminders';
import { computeUserPermissions } from './lib/permissions';
import { DEMO_PROGRAMS } from './data/demoPrograms';
import { RECIPES_CATALOG } from './data/recipesData';
import { DEFAULT_OFFERS } from './data/saasCatalog';
import {
  AmbientSoundType,
  CurrencyCode,
  DailyCheckin,
  Entitlement,
  FoodLogEntry,
  JournalEntry,
  LegalDocId,
  MarketingPixelConfig,
  MealPlanWeek,
  OfferPlan,
  ProgramBundle,
  ProgramId,
  PublicPageId,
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
import { PublicSite } from './components/PublicSite';
import { AuthGate } from './components/AuthGate';
import { AccessUnlockView } from './components/AccessUnlockView';
import { OnboardingFlow } from './components/OnboardingFlow';
import { GardenView } from './components/GardenView';
import { TodayView } from './components/TodayView';
import { GuidedWorkoutModal } from './components/GuidedWorkoutModal';
import { RecipesView } from './components/RecipesView';
import { TrackingView } from './components/TrackingView';
import { CommunityView } from './components/CommunityView';
import { LibraryView } from './components/LibraryView';
import { PremiumSpaceView } from './components/PremiumSpaceView';
import { ProfileAndPrivacyView } from './components/ProfileAndPrivacyView';
import { AdminPanelModal } from './components/AdminPanelModal';
import { PrivacyModal } from './components/PrivacyModal';
import { LegalModal } from './components/LegalModal';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CookieConsentBar } from './components/CookieConsentBar';
import { triggerHaptic } from './lib/haptics';
import {
  CookieConsentState,
  DEFAULT_MARKETING_CONFIG,
  hasAnyConfiguredPixel,
  readCookieConsent,
  saveCookieConsent,
  syncMarketingPixels,
  trackPixelEvent,
  trackPixelPageView,
} from './lib/pixels';

const PUBLIC_PAGE_PATHS: Record<PublicPageId, string> = {
  accueil: '/',
  ebook: '/ebook',
  methode: '/methode',
  programmes: '/programmes',
  application: '/application',
  blog: '/blog',
  communaute: '/communaute',
};

const PUBLIC_PAGE_TITLES: Record<PublicPageId, string> = {
  accueil: 'SHAPELIFT — Retrouvez votre silhouette, votre énergie et votre confiance',
  ebook: 'SHAPELIFT — Objectif Forme 30 Jours (Guide pratique 7 €)',
  methode: 'La Méthode en 8 piliers — SHAPELIFT',
  programmes: 'Programmes & Offres — SHAPELIFT',
  application: 'L’Application SHAPELIFT — Mon Jardin',
  blog: 'Blog & Conseils — SHAPELIFT',
  communaute: 'Communauté bienveillante — SHAPELIFT',
};

const TAB_TITLES: Record<TabId, string> = {
  jardin: 'Tableau de bord — SHAPELIFT',
  aujourdhui: 'Aujourd’hui — SHAPELIFT',
  recettes: 'Alimentation & Recettes — SHAPELIFT',
  suivi: 'Progression & Journal — SHAPELIFT',
  communaute: 'Communauté — SHAPELIFT',
  bibliotheque: 'Bibliothèque — SHAPELIFT',
  premium: 'Accompagnement — SHAPELIFT',
  moi: 'Mon profil & Coach — SHAPELIFT',
};

const MORE_TAB_IDS: TabId[] = ['communaute', 'bibliotheque', 'premium', 'moi'];

function parsePathname(pathname: string): {
  publicPage: PublicPageId;
  isAuth: boolean;
  authAction: 'signin' | 'signup';
  isAdminPath: boolean;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/admin')) {
    return { publicPage: 'accueil', isAuth: true, authAction: 'signin', isAdminPath: true };
  }
  if (clean === '/connexion') {
    return { publicPage: 'accueil', isAuth: true, authAction: 'signin', isAdminPath: false };
  }
  if (clean === '/inscription') {
    return { publicPage: 'accueil', isAuth: true, authAction: 'signup', isAdminPath: false };
  }
  if (clean === '/objectif-forme-30' || clean === '/ebook') {
    return { publicPage: 'ebook', isAuth: false, authAction: 'signin', isAdminPath: false };
  }
  const matched = (Object.keys(PUBLIC_PAGE_PATHS) as PublicPageId[]).find(
    (key) => PUBLIC_PAGE_PATHS[key] === clean
  );
  return {
    publicPage: matched || 'accueil',
    isAuth: false,
    authAction: 'signin',
    isAdminPath: false,
  };
}

function readInitialCurrency(): CurrencyCode {
  try {
    const saved = localStorage.getItem('sl_currency');
    if (saved === 'XOF' || saved === 'EUR') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'EUR';
}

function MainApp() {
  const { setPreference } = useTheme();
  const initialRoute = useMemo(() => parsePathname(window.location.pathname), []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [offers, setOffers] = useState<OfferPlan[]>(DEFAULT_OFFERS);
  const [marketingConfig, setMarketingConfig] = useState<MarketingPixelConfig>(
    DEFAULT_MARKETING_CONFIG
  );
  const [cookieConsent, setCookieConsent] = useState<CookieConsentState>(() => readCookieConsent());
  const [programBundle, setProgramBundle] = useState<ProgramBundle>(
    DEMO_PROGRAMS['objectif-forme-30']
  );
  const [recipes, setRecipes] = useState<Recipe[]>(RECIPES_CATALOG);
  const [recentCheckins, setRecentCheckins] = useState<DailyCheckin[]>([]);

  // Public site, routing & legal modal state
  const [publicPage, setPublicPage] = useState<PublicPageId>(initialRoute.publicPage);
  const [showAuth, setShowAuth] = useState<boolean>(initialRoute.isAuth);
  const [authInitialAction, setAuthInitialAction] = useState<'signin' | 'signup'>(
    initialRoute.authAction
  );
  const [selectedOfferName, setSelectedOfferName] = useState<string | undefined>(undefined);
  const [currency, setCurrency] = useState<CurrencyCode>(readInitialCurrency);
  const [showPublicWhileSignedIn, setShowPublicWhileSignedIn] = useState(false);
  const [legalModal, setLegalModal] = useState<{ open: boolean; doc: LegalDocId }>({
    open: false,
    doc: 'mentions',
  });
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Action & SaaS Modules State
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [mealPlan, setMealPlan] = useState<MealPlanWeek | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListWeek | null>(null);
  const [weeklyReviews, setWeeklyReviews] = useState<WeeklyReview[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLogEntry[]>([]);
  const [activeWorkoutCircuit, setActiveWorkoutCircuit] = useState<WorkoutCircuit | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('jardin');
  const [todayInitialViewMode, setTodayInitialViewMode] = useState<
    'today' | 'roadmap' | 'activity' | 'habits'
  >('today');
  const [trackingInitialSubTab, setTrackingInitialSubTab] = useState<
    'courbes' | 'journal' | 'bonus'
  >('courbes');
  const [moiInitialSubTab, setMoiInitialSubTab] = useState<'coach' | 'settings'>('coach');
  const [recipesInitialSubTab, setRecipesInitialSubTab] = useState<'library' | 'planner' | 'journal'>('library');
  const [pendingRecipeId, setPendingRecipeId] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminDeniedNotice, setAdminDeniedNotice] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [justSyncedCount, setJustSyncedCount] = useState(0);

  const permissions = useMemo(
    () => computeUserPermissions(entitlements, isAdmin, profile?.role),
    [entitlements, isAdmin, profile?.role]
  );

  // Load public catalog offers and marketing pixel config once on mount
  useEffect(() => {
    let active = true;
    void fetchPublicOffers()
      .then((list) => {
        if (active && list.length > 0) setOffers(list);
      })
      .catch(() => {
        // Keep DEFAULT_OFFERS fallback
      });
    void fetchMarketingConfig()
      .then((cfg) => {
        if (active) setMarketingConfig(cfg);
      })
      .catch(() => {
        // Keep DEFAULT_MARKETING_CONFIG fallback
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync tracking pixels & PageView on public route changes
  useEffect(() => {
    if (!marketingConfig.enabled) return;
    syncMarketingPixels(marketingConfig, cookieConsent);
    if (!user || showPublicWhileSignedIn) {
      const path = showAuth ? window.location.pathname : PUBLIC_PAGE_PATHS[publicPage];
      const title = showAuth
        ? authInitialAction === 'signup'
          ? 'Inscription — SHAPELIFT'
          : 'Connexion — SHAPELIFT'
        : PUBLIC_PAGE_TITLES[publicPage];
      trackPixelPageView(marketingConfig, cookieConsent, path, title);
    }
  }, [marketingConfig, cookieConsent, publicPage, showAuth, authInitialAction, user, showPublicWhileSignedIn]);

  const handleTrackPixelEvent = useCallback(
    (
      eventName: 'ViewContent' | 'InitiateCheckout' | 'Lead' | 'CompleteRegistration',
      params?: { contentName?: string; value?: number; currency?: string }
    ) => {
      trackPixelEvent(marketingConfig, cookieConsent, eventName, params);
    },
    [marketingConfig, cookieConsent]
  );

  const handleAcceptCookies = useCallback(() => {
    saveCookieConsent('accepted');
    setCookieConsent('accepted');
  }, []);

  const handleDeclineCookies = useCallback(() => {
    saveCookieConsent('declined');
    setCookieConsent('declined');
  }, []);

  const showCookieBanner =
    (!user || showPublicWhileSignedIn) &&
    marketingConfig.enabled &&
    marketingConfig.respectCookieConsent &&
    hasAnyConfiguredPixel(marketingConfig) &&
    cookieConsent === null;

  const handleCurrencyChange = useCallback((next: CurrencyCode) => {
    setCurrency(next);
    try {
      localStorage.setItem('sl_currency', next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openLegalModal = useCallback((doc: LegalDocId) => {
    setLegalModal({ open: true, doc });
  }, []);

  const closeLegalModal = useCallback(() => {
    setLegalModal((prev) => ({ ...prev, open: false }));
  }, []);

  const navigatePublicPage = useCallback((page: PublicPageId) => {
    setPublicPage(page);
    setShowAuth(false);
    const targetPath = PUBLIC_PAGE_PATHS[page];
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAuthView = useCallback((action: 'signin' | 'signup', offerName?: string) => {
    setAuthInitialAction(action);
    setSelectedOfferName(offerName);
    setShowAuth(true);
    if (action === 'signup') {
      void recordPageEvent('signup_open', 'inscription');
    }
    const targetPath = action === 'signup' ? '/inscription' : '/connexion';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openPublicFromApp = useCallback((page: PublicPageId = 'accueil') => {
    setPublicPage(page);
    setShowPublicWhileSignedIn(true);
    setMobileMoreOpen(false);
    const targetPath = PUBLIC_PAGE_PATHS[page];
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const enterAppFromPublic = useCallback(() => {
    setShowPublicWhileSignedIn(false);
    setShowAuth(false);
    if (window.location.pathname !== '/' && !window.location.pathname.startsWith('/admin')) {
      window.history.pushState(null, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAdminRoute = useCallback(() => {
    if (!isAdmin) return;
    setAdminDeniedNotice(false);
    setShowPublicWhileSignedIn(false);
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

  // Sync /admin URL route with auth status
  useEffect(() => {
    if (window.location.pathname.startsWith('/admin')) {
      if (isAdmin) {
        setAdminOpen(true);
        setAdminDeniedNotice(false);
        setShowPublicWhileSignedIn(false);
      } else if (authReady && !loadingData && user) {
        setAdminDeniedNotice(true);
        window.history.replaceState(null, '', '/');
      }
    }
  }, [isAdmin, authReady, loadingData, user]);

  // Browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const parsed = parsePathname(window.location.pathname);
      if (parsed.isAdminPath) {
        if (isAdmin) {
          setAdminOpen(true);
          setShowPublicWhileSignedIn(false);
        } else if (!user) {
          setShowAuth(true);
          setAuthInitialAction('signin');
        }
        return;
      }
      setAdminOpen(false);
      if (!user) {
        setPublicPage(parsed.publicPage);
        setShowAuth(parsed.isAuth);
        if (parsed.isAuth) setAuthInitialAction(parsed.authAction);
      } else if (window.location.pathname !== '/' && !parsed.isAuth) {
        setPublicPage(parsed.publicPage);
        setShowPublicWhileSignedIn(true);
      } else {
        setShowPublicWhileSignedIn(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAdmin, user]);

  // Close mobile "Plus" sheet on Escape
  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMoreOpen]);

  // Dynamic document title
  useEffect(() => {
    if (adminOpen) {
      document.title = 'Administration — SHAPELIFT';
      return;
    }
    if (!user || showPublicWhileSignedIn) {
      if (!user && showAuth) {
        document.title =
          authInitialAction === 'signup'
            ? 'Créer un compte — SHAPELIFT'
            : 'Connexion — SHAPELIFT';
      } else {
        document.title = PUBLIC_PAGE_TITLES[publicPage];
      }
      return;
    }
    document.title = TAB_TITLES[activeTab] || 'SHAPELIFT — Mon Jardin';
  }, [adminOpen, user, showPublicWhileSignedIn, showAuth, authInitialAction, publicPage, activeTab]);

  // First-party anonymous page & app-module visit tracking (skip admin console)
  useEffect(() => {
    if (adminOpen) return;
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') return;

    if (!user || showPublicWhileSignedIn) {
      if (!user && showAuth) {
        void recordPageEvent(
          'page_view',
          authInitialAction === 'signup' ? 'inscription' : 'connexion'
        );
      } else {
        void recordPageEvent('page_view', publicPage);
      }
      return;
    }

    void recordPageEvent('app_tab_view', activeTab);
  }, [adminOpen, user, showPublicWhileSignedIn, showAuth, authInitialAction, publicPage, activeTab]);

  const loadModuleCollections = useCallback(async (uid: string) => {
    const weekKey = getIsoWeekKey();
    const [wLogs, favs, mPlan, sList, wReviews, jEntries, fLogs] = await Promise.all([
      fetchWorkoutLogs(uid),
      fetchFavoriteRecipes(uid),
      fetchMealPlanWeek(uid, weekKey),
      fetchShoppingListWeek(uid, weekKey),
      fetchWeeklyReviews(uid),
      fetchJournalEntries(uid),
      fetchFoodLogs(uid),
    ]);
    setWorkoutLogs(wLogs);
    setFavoriteIds(favs);
    setMealPlan(mPlan);
    setShoppingList(sList);
    setWeeklyReviews(wReviews);
    setJournalEntries(jEntries);
    setFoodLogs(fLogs);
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

        if (prof?.remindersConsentAccepted && prof.reminderChannel === 'email') {
          void syncEmailReminderPreference(u, true, prof.reminderTime || '08:30', 'email', {
            displayName: prof.displayName,
            timezone: prof.timezone || detectUserTimezone(),
            tone: prof.reminderTone || 'equilibre',
          });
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
        setShowAuth(false);
        if (
          window.location.pathname === '/connexion' ||
          window.location.pathname === '/inscription'
        ) {
          window.history.replaceState(null, '', '/');
        }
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
        setFoodLogs([]);
        setIsAdmin(false);
        setAdminOpen(false);
        setShowPublicWhileSignedIn(false);
        setMobileMoreOpen(false);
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

  const handleOffersChanged = useCallback(async () => {
    const freshOffers = await fetchPublicOffers();
    if (freshOffers.length > 0) setOffers(freshOffers);
  }, []);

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

  const presenceDays = useMemo(() => {
    const count = recentCheckins.filter(
      (c) =>
        c.dayStarted ||
        c.mealsDone ||
        c.movementDone ||
        c.waterDone ||
        c.sleepDone ||
        c.restingDay
    ).length;
    return Math.max(1, count);
  }, [recentCheckins]);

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

  const handleToggleCompletedWeek = async (week: number) => {
    if (!profile) return;
    const current = profile.completedWeeks || [];
    const next = current.includes(week)
      ? current.filter((w) => w !== week)
      : [...current, week].sort((a, b) => a - b);
    await handleUpdateProfile({ completedWeeks: next });
  };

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

  const handleAddFoodLog = async (entry: Omit<FoodLogEntry, 'id' | 'uid' | 'createdAt'>) => {
    if (!user) return;
    const saved = await saveFoodLog(user.uid, entry);
    const next = [saved, ...foodLogs].slice(0, 80);
    setFoodLogs(next);
    setCachedModuleData(user.uid, 'meal_logs', next);
    if (entry.dateKey === getTodayDateKey() && !todayCheckin.mealsDone) {
      await handleUpdateCheckin({ ...todayCheckin, mealsDone: true });
    }
  };

  const handleDeleteFoodLog = async (id: string) => {
    if (!user) return;
    const next = foodLogs.filter((item) => item.id !== id);
    setFoodLogs(next);
    setCachedModuleData(user.uid, 'meal_logs', next);
    await deleteFoodLog(user.uid, id);
  };

  if (!authReady || (user && loadingData && !profile && entitlements.length === 0)) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] gap-3">
        <div className="h-12 w-12 rounded-2xl bg-[#E4F0E4] dark:bg-[#0C291C] flex items-center justify-center animate-pulse">
          <Leaf className="w-6 h-6 text-[#1B6849] dark:text-[#E8774E]" />
        </div>
        <p className="text-sm font-medium opacity-75">Ouverture de SHAPELIFT…</p>
      </div>
    );
  }

  // Signed-out public site or auth view
  if (!user) {
    return (
      <>
        {showAuth ? (
          <AuthGate
            onOpenPrivacy={() => setPrivacyOpen(true)}
            onOpenLegal={openLegalModal}
            onBackToSite={() => navigatePublicPage(publicPage)}
            initialAction={authInitialAction}
            selectedOfferName={selectedOfferName}
          />
        ) : (
          <PublicSite
            activePage={publicPage}
            offers={offers}
            currency={currency}
            marketingConfig={marketingConfig}
            onCurrencyChange={handleCurrencyChange}
            onNavigatePage={navigatePublicPage}
            onOpenAuth={openAuthView}
            onOpenLegal={openLegalModal}
            onTrackEvent={handleTrackPixelEvent}
          />
        )}
        {showCookieBanner && (
          <CookieConsentBar
            onAccept={handleAcceptCookies}
            onDecline={handleDeclineCookies}
            onOpenPolicy={() => openLegalModal('cookies')}
          />
        )}
        <LegalModal
          open={legalModal.open}
          initialDoc={legalModal.doc}
          onClose={closeLegalModal}
        />
        <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
      </>
    );
  }

  // Signed-in user visiting the public site / offers catalog
  if (showPublicWhileSignedIn) {
    return (
      <>
        <PublicSite
          activePage={publicPage}
          offers={offers}
          currency={currency}
          marketingConfig={marketingConfig}
          onCurrencyChange={handleCurrencyChange}
          onNavigatePage={navigatePublicPage}
          onOpenAuth={() => enterAppFromPublic()}
          onOpenLegal={openLegalModal}
          onTrackEvent={handleTrackPixelEvent}
          isSignedIn
          onEnterApp={enterAppFromPublic}
        />
        {showCookieBanner && (
          <CookieConsentBar
            onAccept={handleAcceptCookies}
            onDecline={handleDeclineCookies}
            onOpenPolicy={() => openLegalModal('cookies')}
          />
        )}
        <LegalModal
          open={legalModal.open}
          initialDoc={legalModal.doc}
          onClose={closeLegalModal}
        />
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
          offers={offers}
          onUnlocked={async () => {
            await refreshEntitlements();
          }}
          onOpenAdmin={openAdminRoute}
          onOpenPrivacy={() => setPrivacyOpen(true)}
          onOpenLegal={openLegalModal}
          onBackToSite={() => openPublicFromApp('programmes')}
        />
        <AdminPanelModal
          open={adminOpen}
          user={user}
          recipes={recipes}
          onClose={closeAdminRoute}
          onRefreshEntitlements={refreshEntitlements}
          onContentChanged={handleContentChanged}
          onOffersChanged={handleOffersChanged}
        />
        <LegalModal
          open={legalModal.open}
          initialDoc={legalModal.doc}
          onClose={closeLegalModal}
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

  type NavItemKey =
    | 'dashboard'
    | 'today'
    | 'program'
    | 'food'
    | 'planner'
    | 'recipes'
    | 'activity'
    | 'habits'
    | 'journal'
    | 'progress'
    | 'community'
    | 'library'
    | 'coach'
    | 'support'
    | 'profile'
    | 'admin';

  interface SidebarNavItem {
    key: NavItemKey;
    label: string;
    subtitle?: string;
    Icon: React.ElementType;
  }

  const primaryNavGroup: SidebarNavItem[] = [
    { key: 'dashboard', label: 'Tableau de bord', Icon: LayoutDashboard },
    { key: 'today', label: 'Aujourd’hui', Icon: CalendarCheck2 },
    { key: 'program', label: 'Programme', subtitle: 'Parcours progressif sur 12 semaines', Icon: MapIcon },
    { key: 'food', label: 'Alimentation', subtitle: 'Journal alimentaire & photo repas IA', Icon: UtensilsCrossed },
    { key: 'planner', label: 'Menus & courses', subtitle: 'Planning hebdo et liste de courses', Icon: CalendarDays },
    { key: 'recipes', label: 'Recettes', subtitle: 'Idées de repas simples et équilibrés', Icon: BookOpen },
    { key: 'activity', label: 'Activité', subtitle: 'Séances guidées et historique', Icon: Dumbbell },
    { key: 'habits', label: 'Habitudes', subtitle: 'Rituels du jour et de la semaine', Icon: CheckSquare },
    { key: 'journal', label: 'Journal', subtitle: 'Notes personnelles et gratitude', Icon: BookHeart },
    { key: 'progress', label: 'Progression', subtitle: 'Courbes, énergie et bilans hebdo', Icon: BarChart3 },
  ];

  const supportNavGroup: SidebarNavItem[] = [
    { key: 'community', label: 'Communauté', subtitle: 'Groupes d’entraide et échanges', Icon: Users },
    { key: 'library', label: 'Bibliothèque', subtitle: 'Guides pratiques, fiches et bonus', Icon: Library },
    { key: 'coach', label: 'Coach éducatif', subtitle: 'Réponses personnalisées par IA', Icon: Sparkles },
    { key: 'support', label: 'Accompagnement', subtitle: 'Suivi individuel et rendez-vous', Icon: Crown },
    { key: 'profile', label: 'Mon profil', subtitle: 'Préférences, rappels et vie privée', Icon: UserIcon },
    ...(isAdmin
      ? [{ key: 'admin' as const, label: 'Administration', subtitle: 'Console SaaS, stats et accès', Icon: Shield }]
      : []),
  ];

  const isNavItemActive = (key: NavItemKey): boolean => {
    switch (key) {
      case 'dashboard':
        return activeTab === 'jardin';
      case 'today':
        return activeTab === 'aujourdhui' && todayInitialViewMode === 'today';
      case 'program':
        return activeTab === 'aujourdhui' && todayInitialViewMode === 'roadmap';
      case 'activity':
        return activeTab === 'aujourdhui' && todayInitialViewMode === 'activity';
      case 'habits':
        return activeTab === 'aujourdhui' && todayInitialViewMode === 'habits';
      case 'food':
        return activeTab === 'recettes' && recipesInitialSubTab === 'journal';
      case 'planner':
        return activeTab === 'recettes' && recipesInitialSubTab === 'planner';
      case 'recipes':
        return activeTab === 'recettes' && recipesInitialSubTab === 'library';
      case 'journal':
        return activeTab === 'suivi' && trackingInitialSubTab === 'journal';
      case 'progress':
        return activeTab === 'suivi' && trackingInitialSubTab === 'courbes';
      case 'community':
        return activeTab === 'communaute';
      case 'library':
        return activeTab === 'bibliotheque';
      case 'coach':
        return activeTab === 'moi' && moiInitialSubTab === 'coach';
      case 'support':
        return activeTab === 'premium';
      case 'profile':
        return activeTab === 'moi' && moiInitialSubTab === 'settings';
      case 'admin':
        return adminOpen;
    }
  };

  const handleNavItemSelect = (key: NavItemKey) => {
    triggerHaptic('soft');
    setMobileMoreOpen(false);
    switch (key) {
      case 'dashboard':
        setActiveTab('jardin');
        break;
      case 'today':
        setTodayInitialViewMode('today');
        setActiveTab('aujourdhui');
        break;
      case 'program':
        setTodayInitialViewMode('roadmap');
        setActiveTab('aujourdhui');
        break;
      case 'activity':
        setTodayInitialViewMode('activity');
        setActiveTab('aujourdhui');
        break;
      case 'habits':
        setTodayInitialViewMode('habits');
        setActiveTab('aujourdhui');
        break;
      case 'food':
        setRecipesInitialSubTab('journal');
        setActiveTab('recettes');
        break;
      case 'planner':
        setRecipesInitialSubTab('planner');
        setActiveTab('recettes');
        break;
      case 'recipes':
        setRecipesInitialSubTab('library');
        setActiveTab('recettes');
        break;
      case 'journal':
        setTrackingInitialSubTab('journal');
        setActiveTab('suivi');
        break;
      case 'progress':
        setTrackingInitialSubTab('courbes');
        setActiveTab('suivi');
        break;
      case 'community':
        setActiveTab('communaute');
        break;
      case 'library':
        setActiveTab('bibliotheque');
        break;
      case 'coach':
        setMoiInitialSubTab('coach');
        setActiveTab('moi');
        break;
      case 'support':
        setActiveTab('premium');
        break;
      case 'profile':
        setMoiInitialSubTab('settings');
        setActiveTab('moi');
        break;
      case 'admin':
        openAdminRoute();
        return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const mobilePrimaryItems: { id: TabId; label: string; Icon: React.ElementType }[] = [
    { id: 'jardin', label: 'Tableau', Icon: LayoutDashboard },
    { id: 'aujourdhui', label: 'Aujourd’hui', Icon: CalendarCheck2 },
    { id: 'recettes', label: 'Cuisine', Icon: UtensilsCrossed },
    { id: 'suivi', label: 'Progrès', Icon: BarChart3 },
  ];

  const isMoreTabActive = MORE_TAB_IDS.includes(activeTab) || adminOpen;

  const selectTab = (id: TabId) => {
    triggerHaptic('soft');
    if (id === 'aujourdhui') {
      setTodayInitialViewMode('today');
    }
    if (id === 'suivi') {
      setTrackingInitialSubTab('courbes');
    }
    if (id !== 'moi') {
      setMoiInitialSubTab('coach');
    }
    if (id !== 'recettes') {
      setRecipesInitialSubTab('library');
    }
    setActiveTab(id);
    setMobileMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMealScanner = () => {
    setRecipesInitialSubTab('journal');
    setActiveTab('recettes');
    setMobileMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openRecipeFromGarden = (recipe: { id: string }) => {
    setRecipesInitialSubTab('library');
    setPendingRecipeId(recipe.id);
    setActiveTab('recettes');
    setMobileMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCoachTab = () => {
    setMoiInitialSubTab('coach');
    setActiveTab('moi');
    setMobileMoreOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#07452C] focus:text-[#FBFCF6] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold"
      >
        Aller au contenu principal
      </a>

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-white/80 dark:bg-[#0C291C]/70 backdrop-blur-md px-4 py-5 justify-between overflow-y-auto">
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-2">
            <span className="h-10 w-10 rounded-full bg-[#5ECE98] text-[#071A12] font-display font-extrabold text-base flex items-center justify-center shrink-0">
              S
            </span>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm tracking-[0.14em] leading-tight">
                SHAPE<span className="text-[#E8774E]">LIFT</span>
              </div>
              <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 truncate">
                {permissions.tierLabel}
              </div>
            </div>
          </div>

          <nav aria-label="Navigation principale" className="space-y-4">
            <div className="space-y-0.5">
              {primaryNavGroup.map(({ key, label, Icon }) => {
                const active = isNavItemActive(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleNavItemSelect(key)}
                    className={`w-full min-h-[38px] rounded-xl px-3 text-[13px] font-medium flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] shadow-sm'
                        : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:bg-[#E4F0E4]/55 dark:hover:bg-[#1B6849]/30'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-0.5">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#07452C]/50 dark:text-[#E4F0E4]/50">
                Accompagnement
              </div>
              {supportNavGroup.map(({ key, label, Icon }) => {
                const active = isNavItemActive(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => handleNavItemSelect(key)}
                    className={`w-full min-h-[38px] rounded-xl px-3 text-[13px] font-medium flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] shadow-sm'
                        : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:bg-[#E4F0E4]/55 dark:hover:bg-[#1B6849]/30'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        <div className="space-y-3 pt-4">
          <PWAInstallButton variant="compact" />
          <p className="px-2 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60">
            À ton rythme, pas à pas.
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 lg:pl-64 pb-24 lg:pb-12 print:pl-0 print:pb-0 focus:outline-none"
      >
        <div className="max-w-5xl mx-auto px-4 pt-4 sm:px-8 sm:pt-8">
          <div className="no-print lg:hidden flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-full bg-[#5ECE98] text-[#071A12] font-display font-extrabold text-sm flex items-center justify-center">
                S
              </span>
              <span className="font-display text-sm font-bold tracking-[0.14em]">
                SHAPE<span className="text-[#E8774E]">LIFT</span>
              </span>
            </div>
            <PWAInstallButton variant="compact" />
          </div>

          {adminDeniedNotice && (
            <div
              role="alert"
              className="no-print mb-4 rounded-2xl bg-[#E8774E]/15 border border-[#E8774E]/40 px-4 py-3 text-xs text-[#8C3618] dark:text-[#FFC0AA] flex items-center justify-between gap-3"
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
              user={user}
              profile={profile}
              todayCheckin={todayCheckin}
              recentCheckins={recentCheckins}
              foodLogs={foodLogs}
              workoutLogs={workoutLogs}
              recipes={recipes}
              programBundle={programBundle}
              onNavigate={selectTab}
              onOpenRecipe={openRecipeFromGarden}
              onReplayOnboarding={() => {
                void handleUpdateProfile({ onboardingCompleted: false });
              }}
              onOpenCoach={openCoachTab}
              onOpenReminderSettings={() => {
                setMoiInitialSubTab('settings');
                selectTab('moi');
              }}
              onOpenMealScanner={openMealScanner}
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
              onToggleCompletedWeek={handleToggleCompletedWeek}
              initialViewMode={todayInitialViewMode}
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
                void recordAnalyticsMetric(
                  'recipe_view',
                  profile.programId || programBundle.programId,
                  { recipeId: r.id }
                )
              }
              foodLogs={foodLogs}
              onAddFoodLog={handleAddFoodLog}
              onDeleteFoodLog={handleDeleteFoodLog}
              user={user}
              initialSectionTab={recipesInitialSubTab}
              initialRecipeId={pendingRecipeId}
              onInitialRecipeConsumed={() => setPendingRecipeId(null)}
            />
          )}

          {activeTab === 'suivi' && (
            <TrackingView
              profile={profile}
              recentCheckins={recentCheckins}
              workoutLogs={workoutLogs}
              weeklyReviews={weeklyReviews}
              journalEntries={journalEntries}
              foodLogs={foodLogs}
              onOpenMealScanner={openMealScanner}
              onSaveWeeklyReview={handleSaveWeeklyReview}
              onSaveJournalEntry={handleSaveJournalEntry}
              onDeleteJournalEntry={handleDeleteJournalEntry}
              initialSubTab={trackingInitialSubTab}
            />
          )}

          {activeTab === 'communaute' && (
            <CommunityView
              user={user}
              profile={profile}
              permissions={permissions}
              onOpenOffers={() => openPublicFromApp('programmes')}
            />
          )}

          {activeTab === 'bibliotheque' && (
            <LibraryView
              permissions={permissions}
              presenceDays={presenceDays}
              onNavigateToOffers={() => openPublicFromApp('programmes')}
            />
          )}

          {activeTab === 'premium' && (
            <PremiumSpaceView
              user={user}
              profile={profile}
              permissions={permissions}
              onOpenOffers={() => openPublicFromApp('programmes')}
            />
          )}

          {activeTab === 'moi' && (
            <ProfileAndPrivacyView
              user={user}
              profile={profile}
              entitlements={entitlements}
              programBundle={programBundle}
              recipes={recipes}
              foodLogs={foodLogs}
              isAdmin={isAdmin}
              permissions={permissions}
              onUpdateProfile={handleUpdateProfile}
              onRefreshEntitlements={refreshEntitlements}
              onOpenPrivacy={() => setPrivacyOpen(true)}
              onOpenLegal={openLegalModal}
              onVisitPublicSite={() => openPublicFromApp('accueil')}
              onOpenAdmin={openAdminRoute}
              onReplayOnboarding={() => {
                void handleUpdateProfile({ onboardingCompleted: false });
              }}
              initialSubTab={moiInitialSubTab}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation (4 Primary + Plus Sheet) */}
      <nav
        aria-label="Navigation mobile"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 dark:bg-[#0C291C]/95 backdrop-blur-md border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center max-w-lg mx-auto">
          {mobilePrimaryItems.map(({ id, label, Icon }) => {
            const active = activeTab === id && !mobileMoreOpen;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => selectTab(id)}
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

          <button
            type="button"
            aria-expanded={mobileMoreOpen}
            aria-controls="mobile-more-sheet"
            onClick={() => {
              triggerHaptic('soft');
              setMobileMoreOpen((prev) => !prev);
            }}
            className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
              mobileMoreOpen || isMoreTabActive
                ? 'text-[#07452C] dark:text-[#E8774E] font-semibold'
                : 'text-[#07452C]/55 dark:text-[#E4F0E4]/55'
            }`}
          >
            <span className="relative">
              <MoreHorizontal className="w-5 h-5" strokeWidth={mobileMoreOpen || isMoreTabActive ? 2.3 : 1.8} />
              {isMoreTabActive && !mobileMoreOpen && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full bg-[#E8774E]"
                />
              )}
            </span>
            <span className="text-[10px] leading-none tracking-tight">Plus</span>
          </button>
        </div>
      </nav>

      {/* Mobile "Plus" Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#061810]/45 backdrop-blur-[2px]"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Autres espaces SHAPELIFT"
            className="w-full max-w-lg rounded-t-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border-t border-[#07452C]/10 dark:border-[#E4F0E4]/15 px-5 pt-4 pb-8 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Plus d’espaces</h2>
                <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Formule : {permissions.tierLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Fermer le menu"
                className="h-10 w-10 rounded-full bg-[#E4F0E4]/70 dark:bg-[#1B6849]/30 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto space-y-4 pr-0.5">
              <div className="space-y-1.5">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#07452C]/50 dark:text-[#E4F0E4]/50">
                  Parcours & quotidien
                </div>
                {primaryNavGroup
                  .filter((item) => item.key !== 'dashboard' && item.key !== 'today')
                  .map(({ key, label, subtitle, Icon }) => {
                    const active = isNavItemActive(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => handleNavItemSelect(key)}
                        className={`w-full rounded-2xl p-3 text-left flex items-center gap-3 transition-colors border ${
                          active
                            ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                            : 'bg-white/85 dark:bg-[#061810]/55 text-[#07452C] dark:text-[#F4F7F2] border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/45'
                        }`}
                      >
                        <span
                          className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-white/20 text-[#FBFCF6]'
                              : 'bg-[#E4F0E4]/80 dark:bg-[#1B6849]/35 text-[#07452C] dark:text-[#E4F0E4]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{label}</span>
                          {subtitle && (
                            <span
                              className={`block text-xs truncate ${
                                active ? 'text-[#FBFCF6]/85' : 'text-[#07452C]/65 dark:text-[#E4F0E4]/65'
                              }`}
                            >
                              {subtitle}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#07452C]/50 dark:text-[#E4F0E4]/50">
                  Accompagnement & espace
                </div>
                {supportNavGroup.map(({ key, label, subtitle, Icon }) => {
                  const active = isNavItemActive(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => handleNavItemSelect(key)}
                      className={`w-full rounded-2xl p-3 text-left flex items-center gap-3 transition-colors border ${
                        active
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                          : 'bg-white/85 dark:bg-[#061810]/55 text-[#07452C] dark:text-[#F4F7F2] border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/45'
                      }`}
                    >
                      <span
                        className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-white/20 text-[#FBFCF6]'
                            : 'bg-[#E4F0E4]/80 dark:bg-[#1B6849]/35 text-[#07452C] dark:text-[#E4F0E4]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{label}</span>
                        {subtitle && (
                          <span
                            className={`block text-xs truncate ${
                              active ? 'text-[#FBFCF6]/85' : 'text-[#07452C]/65 dark:text-[#E4F0E4]/65'
                            }`}
                          >
                            {subtitle}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="no-print">
        <OfflineBanner
          pendingCount={pendingSyncCount}
          justSyncedCount={justSyncedCount}
          isSyncing={syncingOffline}
        />
      </div>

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
        onOffersChanged={handleOffersChanged}
        onMarketingConfigChanged={setMarketingConfig}
      />
      <LegalModal
        open={legalModal.open}
        initialDoc={legalModal.doc}
        onClose={closeLegalModal}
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
