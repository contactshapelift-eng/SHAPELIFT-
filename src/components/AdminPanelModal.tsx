import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Database,
  Download,
  Flag,
  KeyRound,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Tag,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { PROGRAM_META } from '../data/demoPrograms';
import { RECIPES_CATALOG } from '../data/recipesData';
import {
  adminCreateEmailGrant,
  adminDeleteUnusedCode,
  adminFetchAggregatedStats,
  adminGenerateAccessCodes,
  adminGrantSelfOrUserByUid,
  adminListAccessCodes,
  adminListEmailGrants,
  adminListMembers,
  adminRevokeEmailAccess,
  adminSeedProgramBundles,
  fetchProgramBundleOnce,
} from '../lib/firestoreService';
import {
  AccessCodeRecord,
  AdminAggregatedStats,
  AdminMemberView,
  EmailGrantRecord,
  PlanTier,
  ProgramId,
  Recipe,
} from '../types/app';
import { AdminContentManager } from './AdminContentManager';
import { AdminRemindersTab } from './AdminRemindersTab';
import { AdminPixelsTab } from './AdminPixelsTab';
import { AdminAnalyticsTab } from './AdminAnalyticsTab';
import {
  AdminAppointmentsTab,
  AdminModerationTab,
  AdminOffersTab,
} from './AdminSaasPanels';

interface AdminPanelModalProps {
  open: boolean;
  user: User;
  recipes?: Recipe[];
  onClose: () => void;
  onRefreshEntitlements: () => Promise<void>;
  onContentChanged?: () => Promise<void>;
  onOffersChanged?: () => Promise<void>;
  onMarketingConfigChanged?: (next: import('../types/app').MarketingPixelConfig) => void;
}

type AdminTabId =
  | 'stats'
  | 'access'
  | 'members'
  | 'content'
  | 'offers'
  | 'pixels'
  | 'reminders'
  | 'moderation'
  | 'appointments';

function formatFirestoreDate(value: unknown): string {
  if (!value) return 'Aucune';
  if (typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toLocaleDateString('fr-FR');
  }
  if (value instanceof Date) return value.toLocaleDateString('fr-FR');
  if (typeof value === 'string') return value.slice(0, 10);
  return 'Définie';
}

function isExpiredTimestamp(value: unknown): boolean {
  if (!value) return false;
  if (typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis() <= Date.now();
  }
  return false;
}

function escapeCsvCell(cell: string | number | boolean): string {
  const s = String(cell ?? '');
  if (s.includes('"') || s.includes(',') || s.includes(';') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvFile(filename: string, rows: (string | number | boolean)[][]): void {
  const csv = '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  open,
  user,
  recipes = RECIPES_CATALOG,
  onClose,
  onRefreshEntitlements,
  onContentChanged = async () => {},
  onOffersChanged,
  onMarketingConfigChanged,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabId>('stats');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Access & Codes state
  const [codes, setCodes] = useState<AccessCodeRecord[]>([]);
  const [emailGrants, setEmailGrants] = useState<EmailGrantRecord[]>([]);
  const [program, setProgram] = useState<ProgramId>('objectif-forme-30');
  const [planTier, setPlanTier] = useState<PlanTier>('essentiel');
  const [codeCount, setCodeCount] = useState<number>(5);
  const [expiresAtInput, setExpiresAtInput] = useState<string>('');
  const [emailInput, setEmailInput] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Members & Stats state
  const [members, setMembers] = useState<AdminMemberView[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [stats, setStats] = useState<AdminAggregatedStats | null>(null);

  const loadAllAdminData = useCallback(async () => {
    setBusy(true);
    try {
      const [codeList, grantList, memberList, aggStats] = await Promise.all([
        adminListAccessCodes(),
        adminListEmailGrants(),
        adminListMembers(),
        adminFetchAggregatedStats(recipes),
      ]);
      setCodes(codeList);
      setEmailGrants(grantList);
      setMembers(memberList);
      setStats(aggStats);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Erreur lors du chargement des données admin.'
      );
    } finally {
      setBusy(false);
    }
  }, [recipes]);

  useEffect(() => {
    if (open) {
      void loadAllAdminData();
    }
  }, [open, loadAllAdminData]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.programId || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  if (!open) return null;

  const handleGenerateBatch = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const created = await adminGenerateAccessCodes(
        program,
        codeCount,
        expiresAtInput || undefined,
        planTier
      );
      setFeedback(
        `${created.length} code(s) généré(s) pour ${PROGRAM_META[program].shortTitle} (${planTier})${
          expiresAtInput ? ` · expiration : ${expiresAtInput}` : ''
        }.`
      );
      const list = await adminListAccessCodes();
      setCodes(list);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors de la création.');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = emailInput.trim().toLowerCase();
    if (!clean) return;
    setBusy(true);
    setFeedback(null);
    try {
      await adminCreateEmailGrant(clean, program, planTier);
      setFeedback(`Accès autorisé pour ${clean} (${PROGRAM_META[program].shortTitle} · ${planTier}).`);
      setEmailInput('');
      const [grants, memberList] = await Promise.all([
        adminListEmailGrants(),
        adminListMembers(),
      ]);
      setEmailGrants(grants);
      setMembers(memberList);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors de l’attribution.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeEmail = async (
    email: string,
    targetProgram: ProgramId,
    grantId?: string,
    uid?: string
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminRevokeEmailAccess(email, targetProgram, grantId, uid);
      setFeedback(`Accès retiré pour ${email || uid} (${PROGRAM_META[targetProgram].shortTitle}).`);
      await loadAllAdminData();
      if (uid === user.uid) {
        await onRefreshEntitlements();
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors du retrait.');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantSelf = async (targetProgram: ProgramId) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminGrantSelfOrUserByUid(user.uid, targetProgram);
      await onRefreshEntitlements();
      setFeedback(`Accès activé sur ton compte (${PROGRAM_META[targetProgram].shortTitle}).`);
      await loadAllAdminData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedBundles = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminSeedProgramBundles();
      await onContentChanged();
      setFeedback('Contenu initial des 2 programmes publié dans Firestore.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportMembersCsv = () => {
    const rows: (string | number | boolean)[][] = [
      ['UID', 'Nom affiché', 'E-mail', 'Programme principal', 'Accès actifs', 'Accueil terminé', 'Date création'],
      ...members.map((m) => [
        m.uid,
        m.displayName,
        m.email,
        m.programId || '-',
        m.activeEntitlements.map((e) => e.program).join(', ') || 'Aucun',
        m.onboardingCompleted ? 'Oui' : 'Non',
        m.createdAtLabel,
      ]),
    ];
    downloadCsvFile(`shapelift-membres-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    setFeedback('Export CSV des membres téléchargé.');
  };

  const handleExportContentCsv = async () => {
    setBusy(true);
    try {
      const [b30, b90] = await Promise.all([
        fetchProgramBundleOnce('objectif-forme-30', true),
        fetchProgramBundleOnce('minceur-maison-90', true),
      ]);
      const rows: (string | number | boolean)[][] = [
        ['Type', 'Programme/Catégorie', 'ID/Jour', 'Titre', 'Sous-titre/Séance', 'Durée (min)', 'Détail'],
      ];

      [b30, b90].forEach((b) => {
        b.days.forEach((d) => {
          rows.push([
            'Jour programme',
            b.programId,
            `Jour ${d.day}`,
            d.title,
            d.sessionTitle,
            d.durationMin,
            d.nutritionFocus,
          ]);
        });
        (b.weeks || []).forEach((w) => {
          rows.push([
            'Semaine programme',
            b.programId,
            `Semaine ${w.week}`,
            w.title,
            w.intention,
            0,
            w.focusPillars.join(' | '),
          ]);
        });
      });

      recipes.forEach((r) => {
        rows.push([
          'Recette',
          r.category,
          r.id,
          r.title,
          r.description,
          r.durationMin,
          r.ingredients.map((i) => `${i.name} (${i.qty} ${i.unit})`).join(' | '),
        ]);
      });

      downloadCsvFile(`shapelift-contenus-${new Date().toISOString().slice(0, 10)}.csv`, rows);
      setFeedback('Export CSV des contenus (programmes & recettes) téléchargé.');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Espace Administrateur /admin"
    >
      <div className="max-w-5xl mx-auto px-4 py-6 sm:px-8 sm:py-8 space-y-6">
        {/* Top Admin Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 pb-5">
          <div className="flex items-center gap-3">
            <span className="h-11 w-11 rounded-2xl bg-[#E8774E] text-[#FBFCF6] flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">
                  Espace Admin Shapelift
                </h1>
                <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-[#E4F0E4] dark:bg-[#0C291C] text-[#1B6849] dark:text-[#E8774E]">
                  /admin
                </span>
              </div>
              <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void loadAllAdminData()}
              className="min-h-[42px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au jardin</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="sr-only"
              aria-label="Fermer l’espace admin"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Strict Privacy Notice */}
        <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-4 py-3 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0" />
          <span>
            <strong>Confidentialité stricte :</strong> cet espace n’accède jamais aux notes personnelles, humeurs ou données de santé individuelles. Seules les métadonnées d’accès et statistiques anonymisées agrégées sont visibles.
          </span>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Sections d’administration" className="flex flex-wrap gap-2">
          {(
            [
              ['stats', 'Statistiques', BarChart3],
              ['access', 'Accès & Codes', KeyRound],
              ['members', `Membres (${members.length})`, Users],
              ['content', 'Contenus & JSON', BookOpen],
              ['offers', 'Offres & Paiements', Tag],
              ['pixels', 'Pixels & Ebook', Activity],
              ['reminders', 'Rappels', Bell],
              ['moderation', 'Modération', Flag],
              ['appointments', 'Premium RDV', Calendar],
            ] as [AdminTabId, string, React.ElementType][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[44px] rounded-2xl px-4 text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                activeTab === id
                  ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] shadow-sm'
                  : 'bg-white/85 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {feedback && (
          <div className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/45 px-4 py-3 text-xs font-medium">
            {feedback}
          </div>
        )}

        {/* TAB 1: TRAFFIC ANALYTICS + AGGREGATED MEMBER STATS */}
        {activeTab === 'stats' && (
          <div className="space-y-8">
            <AdminAnalyticsTab />

            {stats && (
              <div className="space-y-5 pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                <div>
                  <h2 className="text-base font-semibold">Activité des membres & programmes</h2>
                  <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                    Indicateurs agrégés anonymisés sur la progression dans l’accompagnement.
                  </p>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
                <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">Membres actifs</div>
                <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
                  {stats.activeMembersCount}
                </div>
                <div className="mt-1 text-[11px] text-[#1B6849] dark:text-[#E8774E]">
                  30 J : {stats.membersByProgram['objectif-forme-30']} · 3 M :{' '}
                  {stats.membersByProgram['minceur-maison-90']}
                </div>
              </div>

              <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
                <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Taux d’habitudes complétées
                </div>
                <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
                  {stats.habitCompletionRatePct}%
                </div>
                <div className="mt-1 text-[11px] opacity-70 tabular-nums">
                  {stats.habitCompletionsCount} rituels cochés
                </div>
              </div>

              <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
                <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Séances terminées
                </div>
                <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
                  {stats.completedWorkoutsCount}
                </div>
                <div className="mt-1 text-[11px] opacity-70">Circuits & marches</div>
              </div>

              <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
                <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Codes disponibles
                </div>
                <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
                  {codes.filter((c) => !c.used && !isExpiredTimestamp(c.expiresAt)).length}
                </div>
                <div className="mt-1 text-[11px] opacity-70 tabular-nums">
                  sur {codes.length} générés
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Weekly Drop-off & Progression */}
              <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">
                    Progression & décrochage par semaine
                  </h2>
                  <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                    Cohortes hebdomadaires anonymisées atteintes dans le parcours.
                  </p>
                </div>

                <div className="space-y-3">
                  {stats.weeklyDropOff.map((row) => (
                    <div key={row.weekLabel} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{row.weekLabel}</span>
                        <span className="tabular-nums opacity-75">
                          {row.reachedCount} · {row.retentionPct}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#E4F0E4] dark:bg-[#061810] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#1B6849] dark:bg-[#E8774E] transition-all"
                          style={{ width: `${Math.max(4, row.retentionPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Most Viewed Recipes */}
              <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Recettes les plus consultées</h2>
                  <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                    Comptage anonyme d’ouverture des fiches recettes.
                  </p>
                </div>

                {stats.topRecipes.length === 0 ? (
                  <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 py-4">
                    Les vues de recettes apparaîtront ici dès les premières consultations.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {stats.topRecipes.map((r, idx) => (
                      <div
                        key={r.recipeId}
                        className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium truncate">
                          #{idx + 1} · {r.title}
                        </span>
                        <span className="font-semibold tabular-nums text-[#1B6849] dark:text-[#E8774E] shrink-0">
                          {r.views} vue{r.views > 1 ? 's' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ACCESS & CODES */}
        {activeTab === 'access' && (
          <div className="space-y-6">
            {/* Quick Admin Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGrantSelf('objectif-forme-30')}
                className="min-h-[44px] rounded-2xl bg-[#07452C] text-[#FBFCF6] px-3 py-2 text-xs font-medium hover:opacity-90"
              >
                Me débloquer 30 Jours
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGrantSelf('minceur-maison-90')}
                className="min-h-[44px] rounded-2xl bg-[#1B6849] text-[#FBFCF6] px-3 py-2 text-xs font-medium hover:opacity-90"
              >
                Me débloquer 3 Mois
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSeedBundles()}
                className="min-h-[44px] rounded-2xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-3 py-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
              >
                <Database className="w-3.5 h-3.5" />
                <span>Publier contenus démo</span>
              </button>
            </div>

            {/* Target Program Selector */}
            <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
              <div className="text-xs font-semibold">Programme ciblé pour les actions ci-dessous</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    ['objectif-forme-30', 'Objectif Forme — 30 jours'],
                    ['minceur-maison-90', 'Minceur Maison — 3 mois'],
                  ] as [ProgramId, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setProgram(id);
                      setPlanTier(id === 'objectif-forme-30' ? 'essentiel' : 'transformation');
                    }}
                    className={`min-h-[44px] rounded-2xl px-4 text-xs font-semibold border text-left ${
                      program === id
                        ? 'bg-[#E4F0E4] dark:bg-[#1B6849] border-[#07452C] dark:border-[#E8774E]'
                        : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium">Palier d’offre associé (droits SaaS)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['essentiel', 'Essentiel'],
                      ['transformation', 'Transformation'],
                      ['premium', 'Premium'],
                      ['club', 'Club'],
                    ] as [PlanTier, string][]
                  ).map(([tier, lbl]) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setPlanTier(tier)}
                      className={`min-h-[38px] rounded-xl px-3 text-xs font-medium border ${
                        planTier === tier
                          ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                          : 'border-[#07452C]/15 dark:border-[#E4F0E4]/15'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Email Grants (Add & Remove) */}
              <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
                <h2 className="text-base font-semibold">
                  Ajouter ou retirer l’accès par e-mail
                </h2>
                <form onSubmit={handleGrantEmail} className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="cliente@exemple.fr"
                      className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold whitespace-nowrap"
                  >
                    Autoriser l’e-mail
                  </button>
                </form>

                <div className="max-h-64 overflow-y-auto divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
                  {emailGrants.length === 0 ? (
                    <p className="p-4 text-xs text-center opacity-70">
                      Aucune autorisation par e-mail enregistrée.
                    </p>
                  ) : (
                    emailGrants.map((g) => (
                      <div
                        key={g.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium truncate">{g.email}</div>
                          <div className="opacity-70">
                            {g.program === 'objectif-forme-30' ? '30 J' : '3 M'} ·{' '}
                            {g.claimed ? 'Activé par le compte' : 'En attente de connexion'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleRevokeEmail(
                              g.email,
                              g.program,
                              g.id,
                              g.claimedBy || undefined
                            )
                          }
                          className="min-h-[34px] rounded-xl px-2.5 text-xs font-medium text-[#B3431D] dark:text-[#FFB79D] hover:bg-[#E8774E]/15 inline-flex items-center gap-1 shrink-0"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          <span>Retirer</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Access Codes with Optional Expiration */}
              <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
                <h2 className="text-base font-semibold">Générer des codes d’accès uniques</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="text-xs space-y-1">
                    <span className="font-medium">Quantité</span>
                    <select
                      value={codeCount}
                      onChange={(e) => setCodeCount(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
                    >
                      <option value={1}>1 code</option>
                      <option value={5}>5 codes</option>
                      <option value={10}>10 codes</option>
                    </select>
                  </label>

                  <label className="text-xs space-y-1">
                    <span className="font-medium inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Expiration (facultatif)</span>
                    </span>
                    <input
                      type="date"
                      value={expiresAtInput}
                      onChange={(e) => setExpiresAtInput(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateBatch()}
                  className="w-full min-h-[44px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Générer {codeCount} code(s)</span>
                </button>

                <div className="max-h-60 overflow-y-auto divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
                  {codes.length === 0 ? (
                    <p className="p-4 text-xs text-center opacity-70">
                      Aucun code généré pour l’instant.
                    </p>
                  ) : (
                    codes.map((c) => {
                      const expired = isExpiredTimestamp(c.expiresAt);
                      return (
                        <div
                          key={c.code}
                          className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-semibold tracking-wider">{c.code}</span>
                            <div className="opacity-70 text-[11px]">
                              {c.program === 'objectif-forme-30' ? '30 J' : '3 M'} ·{' '}
                              {c.used ? 'Utilisé' : expired ? 'Expiré' : 'Disponible'} · Exp. :{' '}
                              {formatFirestoreDate(c.expiresAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {!c.used && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void copyCode(c.code)}
                                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center hover:bg-[#E4F0E4]/70 dark:hover:bg-[#1B6849]/40"
                                  title="Copier le code"
                                >
                                  {copiedCode === c.code ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminDeleteUnusedCode(c.code);
                                    const list = await adminListAccessCodes();
                                    setCodes(list);
                                  }}
                                  className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#B3431D] hover:bg-[#E8774E]/15"
                                  title="Supprimer ce code"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: MEMBERS & CSV EXPORTS */}
        {activeTab === 'members' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">Exports CSV (Membres & Contenus)</h2>
                <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Les exports membres contiennent uniquement les informations d’accès administratives.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportMembersCsv}
                  className="min-h-[42px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Exporter Membres (CSV)</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleExportContentCsv()}
                  className="min-h-[42px] rounded-2xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-4 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]"
                >
                  <Download className="w-4 h-4" />
                  <span>Exporter Contenus (CSV)</span>
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Rechercher un membre par nom ou e-mail…"
                  className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm"
                />
              </div>

              <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
                {filteredMembers.length === 0 ? (
                  <p className="p-6 text-xs text-center opacity-70">Aucun membre trouvé.</p>
                ) : (
                  filteredMembers.map((m) => (
                    <div
                      key={m.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-semibold text-sm">{m.displayName}</div>
                        <div className="opacity-75">{m.email || m.uid}</div>
                        <div className="opacity-70">
                          Inscrite : {m.createdAtLabel} · Accueil :{' '}
                          {m.onboardingCompleted ? 'Complété' : 'En attente'}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {m.activeEntitlements.map((ent) => (
                          <button
                            key={ent.id}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleRevokeEmail(m.email, ent.program, undefined, m.uid)
                            }
                            className="min-h-[34px] rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/50 px-3 font-medium inline-flex items-center gap-1.5 hover:bg-[#E8774E]/20"
                            title="Cliquer pour retirer cet accès"
                          >
                            <span>{ent.program === 'objectif-forme-30' ? '30 Jours' : '3 Mois'}</span>
                            <X className="w-3 h-3 text-[#B3431D]" />
                          </button>
                        ))}
                        {!m.activeEntitlements.some((e) => e.program === 'objectif-forme-30') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              await adminGrantSelfOrUserByUid(m.uid, 'objectif-forme-30');
                              await loadAllAdminData();
                            }}
                            className="min-h-[34px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-2.5 font-medium"
                          >
                            + 30 J
                          </button>
                        )}
                        {!m.activeEntitlements.some((e) => e.program === 'minceur-maison-90') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              await adminGrantSelfOrUserByUid(m.uid, 'minceur-maison-90');
                              await loadAllAdminData();
                            }}
                            className="min-h-[34px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-2.5 font-medium"
                          >
                            + 3 M
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CONTENT & JSON IMPORT */}
        {activeTab === 'content' && (
          <AdminContentManager recipes={recipes} onContentChanged={onContentChanged} />
        )}

        {/* TAB 5: OFFERS & PAYMENTS */}
        {activeTab === 'offers' && (
          <AdminOffersTab user={user} onOffersChanged={onOffersChanged} />
        )}

        {/* TAB 5b: MARKETING PIXELS & EBOOK */}
        {activeTab === 'pixels' && (
          <AdminPixelsTab onConfigChanged={onMarketingConfigChanged} />
        )}

        {/* TAB 6: AUTOMATED REMINDERS */}
        {activeTab === 'reminders' && <AdminRemindersTab user={user} />}

        {/* TAB 7: COMMUNITY MODERATION */}
        {activeTab === 'moderation' && <AdminModerationTab />}

        {/* TAB 8: PREMIUM APPOINTMENTS */}
        {activeTab === 'appointments' && <AdminAppointmentsTab />}
      </div>
    </div>
  );
};
