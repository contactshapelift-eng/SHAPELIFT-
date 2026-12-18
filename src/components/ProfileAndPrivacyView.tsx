import React, { useEffect, useState } from 'react';
import { User, signOut } from 'firebase/auth';
import {
  Bell,
  BellOff,
  CalendarPlus,
  Download,
  FileText,
  Globe,
  HeartHandshake,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Moon,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  deleteAccountAndData,
  exportUserDataJson,
  redeemAccessCode,
} from '../lib/firestoreService';
import { HEALTH_NOTICE_TEXT, PROGRAM_META } from '../data/demoPrograms';
import {
  Entitlement,
  FoodLogEntry,
  LegalDocId,
  ProgramBundle,
  ProgramId,
  Recipe,
  ReminderTone,
  ThemePreference,
  UserProfile,
} from '../types/app';
import { UserPermissions } from '../lib/permissions';
import { PWAInstallButton } from './PWAInstallButton';
import { useTheme } from './ThemeProvider';
import { triggerHaptic } from '../lib/haptics';
import { CoachShapeliftPanel } from './CoachShapeliftPanel';
import {
  COMMON_TIMEZONES,
  REMINDER_TONE_OPTIONS,
  detectUserTimezone,
  downloadDailyReminderIcs,
  getDeviceNotificationPermission,
  isDeviceNotificationSupported,
  requestDeviceNotificationPermission,
  sendDeviceReminderNotification,
  sendTestReminderEmail,
  syncEmailReminderPreference,
} from '../lib/reminders';

interface ProfileAndPrivacyViewProps {
  user: User;
  profile: UserProfile;
  entitlements: Entitlement[];
  programBundle: ProgramBundle;
  recipes: Recipe[];
  foodLogs?: FoodLogEntry[];
  isAdmin: boolean;
  permissions?: UserPermissions;
  onUpdateProfile: (next: Partial<UserProfile>) => Promise<void>;
  onRefreshEntitlements: () => Promise<void>;
  onOpenPrivacy: () => void;
  onOpenLegal?: (doc: LegalDocId) => void;
  onVisitPublicSite?: () => void;
  onOpenAdmin: () => void;
  onReplayOnboarding: () => void;
  initialSubTab?: 'coach' | 'settings';
}

export const ProfileAndPrivacyView: React.FC<ProfileAndPrivacyViewProps> = ({
  user,
  profile,
  entitlements,
  programBundle,
  recipes,
  foodLogs = [],
  isAdmin,
  permissions,
  onUpdateProfile,
  onRefreshEntitlements,
  onOpenPrivacy,
  onOpenLegal,
  onVisitPublicSite,
  onOpenAdmin,
  onReplayOnboarding,
  initialSubTab,
}) => {
  const { preference, setPreference } = useTheme();
  const [moiTab, setMoiTab] = useState<'coach' | 'settings'>(initialSubTab || 'coach');
  const [newCode, setNewCode] = useState('');
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState<string | null>(null);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);
  const [sendingTestReminder, setSendingTestReminder] = useState(false);
  const [notifPermission, setNotifPermission] = useState(getDeviceNotificationPermission());

  useEffect(() => {
    if (initialSubTab) setMoiTab(initialSubTab);
  }, [initialSubTab]);

  const activePrograms = entitlements.filter((e) => e.active).map((e) => e.program);
  const deviceSupported = isDeviceNotificationSupported();
  const remindersEnabled = Boolean(profile.remindersConsentAccepted);
  const reminderTime = profile.reminderTime || '08:30';
  const reminderTimezone = profile.timezone || detectUserTimezone();
  const reminderTone: ReminderTone = profile.reminderTone || 'equilibre';
  const currentChannel =
    profile.reminderChannel ||
    (remindersEnabled
      ? notifPermission === 'granted'
        ? 'device'
        : 'email'
      : 'none');

  const handleThemeChange = (pref: ThemePreference) => {
    triggerHaptic('soft');
    setPreference(pref);
    void onUpdateProfile({ theme: pref });
  };

  const handleToggleGentleMode = () => {
    triggerHaptic('soft');
    const next = !profile.gentleMode;
    void onUpdateProfile({
      gentleMode: next,
      gentleModeReason: next
        ? profile.gentleModeReason === 'none'
          ? 'preference'
          : profile.gentleModeReason
        : 'none',
    });
  };

  const handleToggleRemindersConsent = async () => {
    triggerHaptic('soft');
    const nextEnabled = !remindersEnabled;
    const nextChannel = nextEnabled
      ? notifPermission === 'granted'
        ? 'device'
        : 'email'
      : 'none';
    await onUpdateProfile({
      remindersConsentAccepted: nextEnabled,
      reminderChannel: nextChannel,
      timezone: reminderTimezone,
      reminderTone,
    });
    const res = await syncEmailReminderPreference(user, nextEnabled, reminderTime, nextChannel, {
      displayName: profile.displayName,
      timezone: reminderTimezone,
      tone: reminderTone,
    });
    setReminderFeedback(
      nextEnabled
        ? res.message
        : 'Rappels désactivés. Tu peux les réactiver ici quand tu veux.'
    );
  };

  const handleEnableDeviceNotifications = async () => {
    setReminderFeedback(null);
    const perm = await requestDeviceNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await onUpdateProfile({
        remindersConsentAccepted: true,
        reminderChannel: 'device',
        timezone: reminderTimezone,
      });
      await sendDeviceReminderNotification(
        'SHAPELIFT — Rappels activés',
        `Tu recevras un signe doux vers ${reminderTime} lorsque l’application est ouverte ou en arrière-plan.`
      );
      setReminderFeedback('Notifications de l’appareil activées.');
    } else if (perm === 'denied') {
      await onUpdateProfile({
        remindersConsentAccepted: true,
        reminderChannel: 'email',
        timezone: reminderTimezone,
      });
      setReminderFeedback(
        'Notifications refusées par le navigateur : le canal E-mail / Agenda (.ics) a été sélectionné à la place.'
      );
    }
  };

  const handleSelectEmailReminder = async () => {
    setReminderFeedback(null);
    await onUpdateProfile({
      remindersConsentAccepted: true,
      reminderChannel: 'email',
      timezone: reminderTimezone,
      reminderTone,
    });
    const res = await syncEmailReminderPreference(user, true, reminderTime, 'email', {
      displayName: profile.displayName,
      timezone: reminderTimezone,
      tone: reminderTone,
    });
    setReminderFeedback(res.message);
  };

  const handleReminderTimeChange = async (nextTime: string) => {
    await onUpdateProfile({ reminderTime: nextTime, timezone: reminderTimezone });
    if (remindersEnabled) {
      const res = await syncEmailReminderPreference(user, true, nextTime, currentChannel, {
        displayName: profile.displayName,
        timezone: reminderTimezone,
        tone: reminderTone,
      });
      setReminderFeedback(res.message);
    }
  };

  const handleReminderTimezoneChange = async (nextTz: string) => {
    await onUpdateProfile({ timezone: nextTz });
    if (remindersEnabled) {
      await syncEmailReminderPreference(user, true, reminderTime, currentChannel, {
        displayName: profile.displayName,
        timezone: nextTz,
        tone: reminderTone,
      });
      setReminderFeedback(`Fuseau horaire mis à jour (${nextTz}).`);
    }
  };

  const handleReminderToneChange = async (nextTone: ReminderTone) => {
    triggerHaptic('soft');
    await onUpdateProfile({ reminderTone: nextTone });
    if (remindersEnabled) {
      await syncEmailReminderPreference(user, true, reminderTime, currentChannel, {
        displayName: profile.displayName,
        timezone: reminderTimezone,
        tone: nextTone,
      });
      setReminderFeedback('Ton du message de rappel mis à jour.');
    }
  };

  const handleSendTestReminder = async () => {
    setSendingTestReminder(true);
    setReminderFeedback(null);
    try {
      if (currentChannel === 'device' && notifPermission === 'granted') {
        const ok = await sendDeviceReminderNotification(
          'SHAPELIFT — Aperçu de ton rappel',
          `Bonjour ${profile.displayName}, voici un exemple du rappel prévu chaque jour à ${reminderTime}.`
        );
        setReminderFeedback(
          ok
            ? 'Notification de test envoyée sur cet appareil.'
            : 'Impossible d’afficher la notification sur cet appareil.'
        );
      } else {
        const res = await sendTestReminderEmail(user, profile.displayName, reminderTone);
        setReminderFeedback(res.preview ? `${res.message} — « ${res.preview} »` : res.message);
      }
    } finally {
      setSendingTestReminder(false);
    }
  };

  const handleRedeemAdditional = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeMsg(null);
    const res = await redeemAccessCode(user.uid, newCode);
    if (res.success && res.program) {
      triggerHaptic('success');
      setNewCode('');
      await onRefreshEntitlements();
      setCodeMsg(`Programme ${PROGRAM_META[res.program].shortTitle} débloqué !`);
    } else {
      setCodeMsg(res.error || 'Code non valide.');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const json = await exportUserDataJson(user.uid);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shapelift-mon-jardin-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      triggerHaptic('success');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteMsg(null);
    try {
      await deleteAccountAndData(user);
    } catch (err) {
      if (err instanceof Error && err.message === 'REAUTH_REQUIRED') {
        setDeleteMsg(
          'Pour ta sécurité, déconnecte-toi puis reconnecte-toi avant de supprimer définitivement ton compte.'
        );
      } else {
        setDeleteMsg('Impossible de finaliser la suppression pour le moment.');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Espace personnel · {permissions ? permissions.tierLabel : 'Coach & Réglages'}
            {profile.country ? ` · ${profile.country}` : ''}
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">
            {profile.displayName}
          </h1>
          <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[42px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Shield className="w-4 h-4" />
              <span>Espace /admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[42px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation inside Moi: Coach Shapelift vs Réglages */}
      <div className="inline-flex rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
        <button
          type="button"
          onClick={() => setMoiTab('coach')}
          className={`min-h-[42px] rounded-xl px-4 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
            moiTab === 'coach'
              ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
              : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Coach Shapelift</span>
        </button>
        <button
          type="button"
          onClick={() => setMoiTab('settings')}
          className={`min-h-[42px] rounded-xl px-4 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
            moiTab === 'settings'
              ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
              : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Réglages & Confidentialité</span>
        </button>
      </div>

      {moiTab === 'coach' ? (
        permissions && !permissions.canAccessCoachAI ? (
          <section className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-7 sm:p-9 space-y-4 text-center">
            <div className="h-11 w-11 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 text-[#E8774E] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-semibold">Coach Shapelift inclus dès l’offre Transformation</h2>
            <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 max-w-md mx-auto leading-relaxed">
              Ton offre actuelle ({permissions.tierLabel}) n’inclut pas l’assistant IA éducatif. Passe à Transformation, Premium ou Shapelift Club pour poser jusqu’à 15 questions par jour sur tes habitudes, recettes et repas.
            </p>
            {onVisitPublicSite && (
              <button
                type="button"
                onClick={onVisitPublicSite}
                className="min-h-[44px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-medium"
              >
                Découvrir les offres
              </button>
            )}
          </section>
        ) : (
          <CoachShapeliftPanel
            user={user}
            profile={profile}
            programBundle={programBundle}
            recipes={recipes}
            foodLogs={foodLogs}
          />
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Preferences & Reminders */}
          <div className="space-y-5">
            <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-5">
              <h2 className="text-lg font-semibold">Préférences d’accompagnement</h2>

              {/* Mode doux */}
              <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#061810]/75 p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <HeartHandshake className="w-4 h-4 text-[#E8774E]" />
                    <span>Mode doux</span>
                  </div>
                  <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 leading-relaxed">
                    Masque poids, mesures et calories, désactive les séances intenses (post-partum ou antécédents de TCA).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Activer ou désactiver le Mode doux"
                  aria-checked={profile.gentleMode}
                  onClick={handleToggleGentleMode}
                  className={`shrink-0 w-12 h-7 rounded-full transition-colors p-1 ${
                    profile.gentleMode ? 'bg-[#E8774E]' : 'bg-[#07452C]/20 dark:bg-[#E4F0E4]/20'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                      profile.gentleMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Theme selector */}
              <div className="space-y-2">
                <div className="text-xs font-medium">Apparence</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['light', 'Clair', Sun],
                      ['dark', 'Sombre', Moon],
                      ['auto', 'Auto', ShieldCheck],
                    ] as [ThemePreference, string, React.ElementType][]
                  ).map(([pref, label, Icon]) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => handleThemeChange(pref)}
                      className={`min-h-[44px] rounded-2xl px-3 py-2 text-xs font-medium border inline-flex items-center justify-center gap-1.5 transition-colors ${
                        preference === pref
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                          : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/40'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Program Switcher */}
              {activePrograms.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium">Programme affiché</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activePrograms.map((pid: ProgramId) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => void onUpdateProfile({ programId: pid })}
                        className={`min-h-[44px] rounded-2xl px-3.5 py-2 text-xs font-medium border text-left ${
                          profile.programId === pid
                            ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                            : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                        }`}
                      >
                        {PROGRAM_META[pid].title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <PWAInstallButton variant="card" />

              <button
                type="button"
                onClick={onReplayOnboarding}
                className="w-full min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium hover:bg-[#E4F0E4]/40 dark:hover:bg-[#061810]"
              >
                Revoir mon accueil personnalisé
              </button>
            </section>

            {/* Daily Reminders & Consent Management */}
            <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    {remindersEnabled ? (
                      <Bell className="w-4 h-4 text-[#E8774E]" />
                    ) : (
                      <BellOff className="w-4 h-4 opacity-60" />
                    )}
                    <span>Rappels quotidiens</span>
                  </h2>
                  <p className="mt-1 text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                    Désactivables à tout moment. Utilise les notifications de ton appareil si disponibles, ou un relais par e-mail / agenda.
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-label="Consentement aux rappels quotidiens"
                  aria-checked={remindersEnabled}
                  onClick={() => void handleToggleRemindersConsent()}
                  className={`shrink-0 w-12 h-7 rounded-full transition-colors p-1 ${
                    remindersEnabled ? 'bg-[#E8774E]' : 'bg-[#07452C]/20 dark:bg-[#E4F0E4]/20'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                      remindersEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {remindersEnabled && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="settings-reminder-time" className="text-xs font-medium">
                      Heure fixe quotidienne
                    </label>
                    <input
                      id="settings-reminder-time"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => void handleReminderTimeChange(e.target.value)}
                      className="min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs tabular-nums"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="settings-reminder-tz" className="text-xs font-medium">
                      Fuseau horaire
                    </label>
                    <select
                      id="settings-reminder-tz"
                      value={
                        COMMON_TIMEZONES.some((t) => t.value === reminderTimezone)
                          ? reminderTimezone
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          void handleReminderTimezoneChange(e.target.value);
                        }
                      }}
                      className="max-w-[230px] min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-xs"
                    >
                      {!COMMON_TIMEZONES.some((t) => t.value === reminderTimezone) && (
                        <option value="custom">{reminderTimezone}</option>
                      )}
                      {COMMON_TIMEZONES.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium">Ton du message</div>
                    <div className="grid grid-cols-3 gap-2">
                      {REMINDER_TONE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void handleReminderToneChange(opt.id)}
                          className={`min-h-[40px] rounded-xl px-2.5 py-2 text-xs font-medium border transition-colors ${
                            reminderTone === opt.id
                              ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                              : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/40'
                          }`}
                        >
                          {opt.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!deviceSupported}
                      onClick={() => void handleEnableDeviceNotifications()}
                      className={`min-h-[44px] rounded-2xl px-3.5 text-xs font-medium border flex items-center justify-center gap-2 transition-colors disabled:opacity-45 ${
                        currentChannel === 'device' && notifPermission === 'granted'
                          ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                          : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/40'
                      }`}
                    >
                      <Bell className="w-3.5 h-3.5" />
                      <span>
                        {notifPermission === 'granted'
                          ? 'Notification appareil active'
                          : 'Activer sur cet appareil'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSelectEmailReminder()}
                      className={`min-h-[44px] rounded-2xl px-3.5 text-xs font-medium border flex items-center justify-center gap-2 transition-colors ${
                        currentChannel === 'email'
                          ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                          : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15 hover:bg-[#E4F0E4]/40'
                      }`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Rappel par e-mail</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={sendingTestReminder}
                      onClick={() => void handleSendTestReminder()}
                      className="min-h-[42px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-3.5 text-xs font-medium inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingTestReminder ? 'Envoi…' : 'Tester mon rappel'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => downloadDailyReminderIcs(reminderTime, profile.displayName)}
                      className="min-h-[42px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[#E4F0E4]/45"
                    >
                      <CalendarPlus className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
                      <span>Agenda (.ics)</span>
                    </button>
                  </div>
                </div>
              )}

              {reminderFeedback && (
                <p
                  role="status"
                  aria-live="polite"
                  className="rounded-xl bg-[#E4F0E4]/70 dark:bg-[#061810] px-3 py-2 text-xs text-[#07452C] dark:text-[#E4F0E4]"
                >
                  {reminderFeedback}
                </p>
              )}
            </section>
          </div>

          {/* Access code + Health + Data Privacy */}
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-5 self-start">
            <h2 className="text-lg font-semibold">Accès & données personnelles</h2>

            <form onSubmit={handleRedeemAdditional} className="space-y-2">
              <label htmlFor="profile-code" className="block text-xs font-medium">
                Activer un autre code d’accès
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
                  <input
                    id="profile-code"
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="SL90-XXXXXX"
                    className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-3 text-sm font-mono uppercase"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium whitespace-nowrap"
                >
                  Activer
                </button>
              </div>
              {codeMsg && <p className="text-xs text-[#1B6849] dark:text-[#E8774E]">{codeMsg}</p>}
            </form>

            {/* Visible Health Notice */}
            <div className="rounded-2xl bg-[#E4F0E4]/55 dark:bg-[#061810]/70 p-4 text-xs leading-relaxed">
              <strong>Rappel santé :</strong> {HEALTH_NOTICE_TEXT}
            </div>

            <div className="pt-2 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2.5">
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="w-full min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium flex items-center justify-between hover:bg-[#E4F0E4]/40"
              >
                <span>Lire la page Vie privée & données collectées</span>
                <ShieldCheck className="w-4 h-4" />
              </button>

              {onOpenLegal && (
                <button
                  type="button"
                  onClick={() => onOpenLegal('mentions')}
                  className="w-full min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium flex items-center justify-between hover:bg-[#E4F0E4]/40"
                >
                  <span>Mentions légales, CGV, CGU & Santé</span>
                  <FileText className="w-4 h-4" />
                </button>
              )}

              {onVisitPublicSite && (
                <button
                  type="button"
                  onClick={onVisitPublicSite}
                  className="w-full min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium flex items-center justify-between hover:bg-[#E4F0E4]/40"
                >
                  <span>Revoir le site public & les offres</span>
                  <Globe className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="w-full min-h-[44px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium flex items-center justify-between hover:bg-[#E4F0E4]/40"
              >
                <span>
                  {exporting ? 'Préparation de l’export…' : 'Exporter toutes mes données (JSON)'}
                </span>
                <Download className="w-4 h-4" />
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full min-h-[44px] rounded-2xl border border-[#E8774E]/35 px-4 text-xs font-medium text-[#B3431D] dark:text-[#FFB79D] flex items-center justify-between hover:bg-[#E8774E]/10"
                >
                  <span>Supprimer définitivement mon compte</span>
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <div className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/35 p-4 space-y-3">
                  <p className="text-xs leading-relaxed">
                    Cette action supprime définitivement ton profil, tes check-ins, ton journal et tes accès. Es-tu sûre ?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-[#061810] text-xs font-medium"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      className="flex-1 min-h-[40px] rounded-xl bg-[#B3431D] text-white text-xs font-medium"
                    >
                      Confirmer la suppression
                    </button>
                  </div>
                </div>
              )}
              {deleteMsg && (
                <p role="alert" className="text-xs text-[#B3431D] dark:text-[#FFB79D]">
                  {deleteMsg}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
