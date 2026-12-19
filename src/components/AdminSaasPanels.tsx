import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Calendar,
  Check,
  Copy,
  CreditCard,
  Flag,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Tag,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { DEFAULT_OFFERS } from '../data/saasCatalog';
import {
  adminCreateEmailGrant,
  adminDeleteCoupon,
  adminListAppointments,
  adminListCoupons,
  adminListReports,
  adminResolveReport,
  adminSaveCoupon,
  adminSaveOffer,
  deleteCommunityPost,
  fetchPublicOffers,
  updateAppointment,
} from '../lib/firestoreService';
import {
  WhopPublicConfig,
  WhopWebhookEventRecord,
  fetchAdminWhopEvents,
  fetchWhopPublicConfig,
  isSafeWhopUrl,
  markAdminWhopEventSynced,
  testAdminWhopConnection,
} from '../lib/whop';
import {
  SaspayPublicConfig,
  SaspayWebhookEventRecord,
  fetchAdminSaspayEvents,
  fetchSaspayPublicConfig,
  isSafeSaspayUrl,
  markAdminSaspayEventSynced,
  testAdminSaspayConnection,
} from '../lib/saspay';
import {
  AppointmentRecord,
  AppointmentStatus,
  CommunityReport,
  CouponRecord,
  OfferPlan,
  PlanTier,
  ProgramId,
} from '../types/app';

const ROLES_MATRIX = [
  { role: 'super_admin', label: 'Super Admin', scope: 'Accès complet configuration, rôles, offres, sécurité et audit.' },
  { role: 'admin', label: 'Administratrice', scope: 'Gestion des membres, codes, contenus, offres et statistiques agrégées.' },
  { role: 'content_manager', label: 'Responsable contenu', scope: 'Édition des recettes, programmes, semaines, articles et ressources.' },
  { role: 'dietitian', label: 'Diététicien(ne)', scope: 'Suivi nutritionnel Premium assigné uniquement (hors notes intimes non partagées).' },
  { role: 'coach', label: 'Coach sportif', scope: 'Suivi mouvement Premium assigné et comptes rendus de séance.' },
  { role: 'moderator', label: 'Modérateur(trice)', scope: 'Gestion des signalements et suppression de messages communautaires non conformes.' },
  { role: 'support', label: 'Support client', scope: 'Assistance accès, codes et demandes techniques sans accès aux données de santé.' },
  { role: 'client', label: 'Cliente', scope: 'Accès privé à son jardin et aux modules inclus dans son offre active.' },
];

export const AdminOffersTab: React.FC<{
  user?: User;
  onOffersChanged?: () => Promise<void>;
}> = ({ user, onOffersChanged }) => {
  const [offers, setOffers] = useState<OfferPlan[]>(DEFAULT_OFFERS);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [whopConfig, setWhopConfig] = useState<WhopPublicConfig | null>(null);
  const [whopEvents, setWhopEvents] = useState<WhopWebhookEventRecord[]>([]);
  const [whopLoading, setWhopLoading] = useState(false);
  const [testingWhop, setTestingWhop] = useState(false);
  const [whopTestResult, setWhopTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedEnvTemplate, setCopiedEnvTemplate] = useState(false);
  const [eventTierOverrides, setEventTierOverrides] = useState<Record<string, PlanTier>>({});
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [saspayConfig, setSaspayConfig] = useState<SaspayPublicConfig | null>(null);
  const [saspayEvents, setSaspayEvents] = useState<SaspayWebhookEventRecord[]>([]);
  const [saspayLoading, setSaspayLoading] = useState(false);
  const [testingSaspay, setTestingSaspay] = useState(false);
  const [saspayTestResult, setSaspayTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedSaspayEnvTemplate, setCopiedSaspayEnvTemplate] = useState(false);
  const [copiedSaspayWebhook, setCopiedSaspayWebhook] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed_eur'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const whopEnvTemplate = [
    'WHOP_API_KEY=',
    'WHOP_COMPANY_ID=',
    'WHOP_WEBHOOK_SECRET=',
    'WHOP_SANDBOX=false',
    '# Facultatif si tu préfères les renseigner côté serveur plutôt que ci-dessus :',
    'WHOP_PLAN_ESSENTIEL=',
    'WHOP_PLAN_TRANSFORMATION=',
    'WHOP_PLAN_PREMIUM=',
    'WHOP_PLAN_CLUB=',
  ].join('\n');

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/whop`
      : '/api/webhooks/whop';

  const saspayEnvTemplate = [
    'SASPAY_API_KEY=',
    'SASPAY_WEBHOOK_SECRET=',
    'SASPAY_SANDBOX=false',
    'SASPAY_CURRENCY=XOF',
  ].join('\n');

  const saspayWebhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhooks/saspay`
      : '/api/webhooks/saspay';

  const loadWhop = useCallback(async () => {
    setWhopLoading(true);
    try {
      const cfg = await fetchWhopPublicConfig();
      setWhopConfig(cfg);
      if (user) {
        const evs = await fetchAdminWhopEvents(user);
        setWhopEvents(evs);
      }
    } finally {
      setWhopLoading(false);
    }
  }, [user]);

  const loadSaspay = useCallback(async () => {
    setSaspayLoading(true);
    try {
      const cfg = await fetchSaspayPublicConfig();
      setSaspayConfig(cfg);
      if (user) {
        const evs = await fetchAdminSaspayEvents(user);
        setSaspayEvents(evs);
      }
    } finally {
      setSaspayLoading(false);
    }
  }, [user]);

  const load = useCallback(async () => {
    const [oList, cList] = await Promise.all([fetchPublicOffers(), adminListCoupons()]);
    setOffers(oList.length > 0 ? oList : DEFAULT_OFFERS);
    setCoupons(cList);
  }, []);

  useEffect(() => {
    void load();
    void loadWhop();
    void loadSaspay();
  }, [load, loadWhop, loadSaspay]);

  const updateOfferField = <K extends keyof OfferPlan>(idx: number, key: K, val: OfferPlan[K]) => {
    setOffers((prev) => prev.map((o, i) => (i === idx ? { ...o, [key]: val } : o)));
  };

  const handleSaveOffer = async (offer: OfferPlan) => {
    const cleanPlanId = (offer.whopPlanId || '').trim();
    const cleanUrl = (offer.whopCheckoutUrl || '').trim();
    const cleanSaspayUrl = (offer.saspayPaymentUrl || '').trim();

    if (cleanPlanId && !/^plan_[a-zA-Z0-9_-]{3,80}$/.test(cleanPlanId)) {
      setMsg(`Identifiant de plan Whop invalide pour ${offer.name} (attendu : plan_...).`);
      return;
    }
    if (cleanUrl && (!isSafeWhopUrl(cleanUrl) || cleanUrl.length > 320)) {
      setMsg(
        `Lien de paiement Whop invalide pour ${offer.name} (attendu : https://whop.com/...).`
      );
      return;
    }
    if (cleanSaspayUrl && (!isSafeSaspayUrl(cleanSaspayUrl) || cleanSaspayUrl.length > 320)) {
      setMsg(
        `Lien de paiement SasPay invalide pour ${offer.name} (attendu : https://...saspay.me/...).`
      );
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      await adminSaveOffer({
        ...offer,
        whopPlanId: cleanPlanId || undefined,
        whopCheckoutUrl: cleanUrl || undefined,
        saspayPaymentUrl: cleanSaspayUrl || undefined,
      });
      await onOffersChanged?.();
      setMsg(`Offre ${offer.name} enregistrée.`);
    } catch {
      setMsg('Erreur lors de la sauvegarde de l’offre.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      setMsg('Impossible de copier automatiquement l’adresse du webhook.');
    }
  };

  const handleCopyEnvTemplate = async () => {
    try {
      await navigator.clipboard.writeText(whopEnvTemplate);
      setCopiedEnvTemplate(true);
      window.setTimeout(() => setCopiedEnvTemplate(false), 1800);
    } catch {
      setMsg('Impossible de copier automatiquement la liste des variables.');
    }
  };

  const handleTestWhopConnection = async () => {
    if (!user || testingWhop) return;
    setTestingWhop(true);
    setWhopTestResult(null);
    try {
      const result = await testAdminWhopConnection(user);
      setWhopTestResult({ ok: result.ok, message: result.message });
      await loadWhop();
    } finally {
      setTestingWhop(false);
    }
  };

  const handleGrantFromWhopEvent = async (ev: WhopWebhookEventRecord) => {
    if (!user || !ev.customerEmail) return;
    const chosenTier: PlanTier = eventTierOverrides[ev.id] || ev.tier || 'transformation';
    const chosenProgram: ProgramId =
      ev.programId || (chosenTier === 'essentiel' ? 'objectif-forme-30' : 'minceur-maison-90');

    setBusy(true);
    setMsg(null);
    try {
      await adminCreateEmailGrant(ev.customerEmail, chosenProgram, chosenTier);
      await markAdminWhopEventSynced(user, ev.id);
      setWhopEvents((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, synced: true } : item))
      );
      setMsg(
        `Accès ${chosenTier} accordé à ${ev.customerEmail} (${
          chosenProgram === 'objectif-forme-30' ? '30 Jours' : '3 Mois'
        }).`
      );
    } catch {
      setMsg('Erreur lors de l’attribution de l’accès depuis l’événement Whop.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopySaspayWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(saspayWebhookUrl);
      setCopiedSaspayWebhook(true);
      window.setTimeout(() => setCopiedSaspayWebhook(false), 1800);
    } catch {
      setMsg('Impossible de copier automatiquement l’adresse du webhook SasPay.');
    }
  };

  const handleCopySaspayEnvTemplate = async () => {
    try {
      await navigator.clipboard.writeText(saspayEnvTemplate);
      setCopiedSaspayEnvTemplate(true);
      window.setTimeout(() => setCopiedSaspayEnvTemplate(false), 1800);
    } catch {
      setMsg('Impossible de copier automatiquement la liste des variables SasPay.');
    }
  };

  const handleTestSaspayConnection = async () => {
    if (!user || testingSaspay) return;
    setTestingSaspay(true);
    setSaspayTestResult(null);
    try {
      const result = await testAdminSaspayConnection(user);
      setSaspayTestResult({ ok: result.ok, message: result.message });
      await loadSaspay();
    } finally {
      setTestingSaspay(false);
    }
  };

  const handleGrantFromSaspayEvent = async (ev: SaspayWebhookEventRecord) => {
    if (!user || !ev.customerEmail) return;
    const chosenTier: PlanTier = eventTierOverrides[`saspay_${ev.id}`] || ev.tier || 'transformation';
    const chosenProgram: ProgramId =
      ev.programId || (chosenTier === 'essentiel' ? 'objectif-forme-30' : 'minceur-maison-90');

    setBusy(true);
    setMsg(null);
    try {
      await adminCreateEmailGrant(ev.customerEmail, chosenProgram, chosenTier);
      await markAdminSaspayEventSynced(user, ev.id);
      setSaspayEvents((prev) =>
        prev.map((item) => (item.id === ev.id ? { ...item, synced: true } : item))
      );
      setMsg(
        `Accès ${chosenTier} accordé à ${ev.customerEmail} (${
          chosenProgram === 'objectif-forme-30' ? '30 Jours' : '3 Mois'
        }).`
      );
    } catch {
      setMsg('Erreur lors de l’attribution de l’accès depuis l’événement SasPay.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean || discountValue <= 0) return;
    setBusy(true);
    try {
      await adminSaveCoupon({
        code: clean,
        discountType,
        discountValue,
        active: true,
        note: note.trim().slice(0, 120) || undefined,
      });
      setNewCode('');
      setNote('');
      setMsg(`Code promo ${clean} créé.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 py-2.5 text-xs font-medium">
          {msg}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#E8774E]" />
          <span>Tarifs & durée des 4 offres</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {offers.map((offer, idx) => (
            <div
              key={offer.id}
              className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{offer.name}</h3>
                  <p className="text-[11px] text-[#1B6849] dark:text-[#5ECE98] mt-0.5">
                    {whopConfig?.plansConfigured?.[offer.tier]
                      ? 'Whop prêt (variable serveur)'
                      : offer.whopPlanId
                        ? `Whop prêt (${offer.whopPlanId})`
                        : isSafeWhopUrl(offer.whopCheckoutUrl)
                          ? 'Whop prêt (lien direct)'
                          : 'Whop à renseigner'}
                    {' · '}
                    {saspayConfig?.configured && offer.priceXof > 0
                      ? `SasPay prêt (${offer.priceXof.toLocaleString('fr-FR')} ${saspayConfig.defaultCurrency})`
                      : isSafeSaspayUrl(offer.saspayPaymentUrl)
                        ? 'SasPay prêt (lien direct)'
                        : 'SasPay à configurer'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={offer.active}
                    onChange={(e) => updateOfferField(idx, 'active', e.target.checked)}
                    className="accent-[#07452C] dark:accent-[#E8774E]"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="opacity-70">Prix EUR (€)</span>
                  <input
                    type="number"
                    min={0}
                    value={offer.priceEur}
                    onChange={(e) => updateOfferField(idx, 'priceEur', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Prix FCFA</span>
                  <input
                    type="number"
                    min={0}
                    value={offer.priceXof}
                    onChange={(e) => updateOfferField(idx, 'priceXof', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Durée (jours)</span>
                  <input
                    type="number"
                    min={1}
                    value={offer.durationDays}
                    onChange={(e) => updateOfferField(idx, 'durationDays', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2 text-xs pt-1 border-t border-[#07452C]/8 dark:border-[#E4F0E4]/10">
                <label className="space-y-1">
                  <span className="opacity-70">ID de plan Whop (facultatif)</span>
                  <input
                    type="text"
                    maxLength={85}
                    value={offer.whopPlanId || ''}
                    onChange={(e) => updateOfferField(idx, 'whopPlanId', e.target.value)}
                    placeholder="plan_xxxxxxxxxxxxx"
                    className="w-full min-h-[38px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 font-mono text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Lien de paiement direct Whop (facultatif)</span>
                  <input
                    type="url"
                    maxLength={320}
                    value={offer.whopCheckoutUrl || ''}
                    onChange={(e) => updateOfferField(idx, 'whopCheckoutUrl', e.target.value)}
                    placeholder="https://whop.com/checkout/plan_..."
                    className="w-full min-h-[38px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-[11px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Lien de paiement direct SasPay (FCFA, facultatif)</span>
                  <input
                    type="url"
                    maxLength={320}
                    value={offer.saspayPaymentUrl || ''}
                    onChange={(e) => updateOfferField(idx, 'saspayPaymentUrl', e.target.value)}
                    placeholder="https://pay.saspay.me/..."
                    className="w-full min-h-[38px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-[11px]"
                  />
                  <span className="block text-[10px] opacity-60">
                    Si SASPAY_API_KEY est configurée côté serveur, le montant « Prix FCFA » ci-dessus crée automatiquement la page SasPay.
                  </span>
                </label>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveOffer(offer)}
                className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#E8774E]" />
              <span>Paiements Whop</span>
            </h2>
            <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 mt-0.5">
              Connecte tes plans Whop ci-dessus ou via les variables serveur, puis enregistre l’adresse de webhook dans ton tableau de bord Whop.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <button
                type="button"
                disabled={testingWhop}
                onClick={() => void handleTestWhopConnection()}
                className="min-h-[36px] rounded-xl bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60"
              >
                <Activity className={`w-3.5 h-3.5 ${testingWhop ? 'animate-pulse' : ''}`} />
                <span>{testingWhop ? 'Test…' : 'Tester la connexion'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={whopLoading}
              onClick={() => void loadWhop()}
              className="min-h-[36px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/40 dark:hover:bg-[#061810]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${whopLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {whopTestResult && (
          <div
            role={whopTestResult.ok ? 'status' : 'alert'}
            className={`rounded-2xl px-4 py-2.5 text-xs font-medium border ${
              whopTestResult.ok
                ? 'bg-[#E4F0E4] dark:bg-[#1B6849]/35 border-[#1B6849]/25 text-[#07452C] dark:text-[#D6F5E3]'
                : 'bg-[#E8774E]/15 border-[#E8774E]/35 text-[#8C3618] dark:text-[#FFC5B0]'
            }`}
          >
            {whopTestResult.message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-y border-[#07452C]/10 dark:border-[#E4F0E4]/10 py-3">
          <div>
            <div className="opacity-65">API serveur Whop</div>
            <div className="font-semibold mt-0.5">
              {whopConfig?.configured ? 'Configurée' : 'À configurer (WHOP_API_KEY)'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Signature webhook</div>
            <div className="font-semibold mt-0.5">
              {whopConfig?.webhookConfigured ? 'Active' : 'Inactive (WHOP_WEBHOOK_SECRET)'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Environnement</div>
            <div className="font-semibold mt-0.5">
              {whopConfig?.sandbox ? 'Test (Sandbox)' : 'Production'}
            </div>
          </div>
        </div>

        {/* Guided 3-step Whop checklist (no secret input fields in UI) */}
        <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-4 text-xs">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                1. Clés privées côté serveur (Vercel, Render ou Settings → Secrets)
              </p>
              <button
                type="button"
                onClick={() => void handleCopyEnvTemplate()}
                className="min-h-[32px] rounded-lg border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
              >
                {copiedEnvTemplate ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedEnvTemplate ? 'Copié' : 'Copier les noms'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#07452C]/70 dark:text-[#E4F0E4]/70 leading-relaxed">
              Par sécurité, tes clés secrètes ne sont jamais saisies dans cette interface : colle leurs valeurs directement dans les variables d’environnement de ton hébergeur (puis redéploie).
            </p>
            <pre className="rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {whopEnvTemplate}
            </pre>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            <p className="font-semibold">2. État des 4 offres (renseigne les plan_... ou liens publics ci-dessus)</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {offers.map((o) => {
                const viaEnv = Boolean(whopConfig?.plansConfigured?.[o.tier]);
                const viaPlan = Boolean(o.whopPlanId && /^plan_[a-zA-Z0-9_-]{3,80}$/.test(o.whopPlanId));
                const viaUrl = isSafeWhopUrl(o.whopCheckoutUrl);
                const ready = viaEnv || viaPlan || viaUrl;
                return (
                  <div
                    key={o.id}
                    className="rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-3 py-2"
                  >
                    <div className="font-semibold truncate">{o.name}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        ready
                          ? 'text-[#1B6849] dark:text-[#5ECE98]'
                          : 'text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                      }`}
                    >
                      {viaEnv
                        ? 'Variable serveur'
                        : viaPlan
                          ? 'ID plan_... ok'
                          : viaUrl
                            ? 'Lien direct ok'
                            : 'En attente'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            <div className="font-semibold">3. Adresse de webhook à enregistrer dans Whop</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={webhookUrl}
                aria-label="Adresse URL du webhook Whop"
                className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhookUrl()}
                className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] dark:text-[#071A12] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Copiée' : 'Copier l’URL'}</span>
              </button>
            </div>
            <p className="text-[11px] opacity-70">
              Événements recommandés : payment.succeeded, membership.activated, membership.went_valid, membership.went_invalid.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold">
            Derniers paiements vérifiés par signature ({whopEvents.length})
          </div>
          <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
            {whopEvents.length === 0 ? (
              <p className="p-4 text-xs text-center opacity-70">
                Aucun événement Whop vérifié reçu pour le moment.
              </p>
            ) : (
              whopEvents.map((ev) => {
                const selectedTier: PlanTier =
                  eventTierOverrides[ev.id] || ev.tier || 'transformation';
                const isCancellation =
                  ev.eventType.includes('invalid') ||
                  ev.eventType.includes('cancel') ||
                  ev.eventType.includes('refund');
                return (
                  <div
                    key={ev.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold truncate">
                        {ev.customerEmail || 'E-mail non communiqué'}
                      </div>
                      <div className="opacity-75">
                        <span className="font-mono text-[11px]">{ev.eventType}</span>
                        {ev.amountLabel ? ` · ${ev.amountLabel}` : ''}
                        {ev.tier ? ` · ${ev.tier}` : ''}
                      </div>
                      <div className="text-[11px] opacity-60 tabular-nums">
                        Reçu le {new Date(ev.receivedAt).toLocaleString('fr-FR')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ev.synced ? (
                        <span className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Accès accordé</span>
                        </span>
                      ) : !isCancellation && ev.customerEmail && user ? (
                        <>
                          {!ev.tier && (
                            <select
                              aria-label="Choisir le palier d’offre"
                              value={selectedTier}
                              onChange={(e) =>
                                setEventTierOverrides((prev) => ({
                                  ...prev,
                                  [ev.id]: e.target.value as PlanTier,
                                }))
                              }
                              className="min-h-[34px] rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2 text-xs"
                            >
                              <option value="essentiel">Essentiel</option>
                              <option value="transformation">Transformation</option>
                              <option value="premium">Premium</option>
                              <option value="club">Club</option>
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleGrantFromWhopEvent(ev)}
                            className="min-h-[34px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-3 text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Accorder l’accès par e-mail</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] opacity-65">
                          {isCancellation ? 'Vérifier le retrait dans Accès' : 'E-mail manquant'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#E8774E]" />
              <span>Paiements SasPay (FCFA & Afrique)</span>
            </h2>
            <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 mt-0.5">
              Encaisse en FCFA (XOF / XAF) par Mobile Money et carte bancaire via SasPay. Les sessions hébergées utilisent automatiquement le « Prix FCFA » de chaque offre ci-dessus.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <button
                type="button"
                disabled={testingSaspay}
                onClick={() => void handleTestSaspayConnection()}
                className="min-h-[36px] rounded-xl bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60"
              >
                <Activity className={`w-3.5 h-3.5 ${testingSaspay ? 'animate-pulse' : ''}`} />
                <span>{testingSaspay ? 'Test…' : 'Tester la connexion'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={saspayLoading}
              onClick={() => void loadSaspay()}
              className="min-h-[36px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/40 dark:hover:bg-[#061810]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${saspayLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {saspayTestResult && (
          <div
            role={saspayTestResult.ok ? 'status' : 'alert'}
            className={`rounded-2xl px-4 py-2.5 text-xs font-medium border ${
              saspayTestResult.ok
                ? 'bg-[#E4F0E4] dark:bg-[#1B6849]/35 border-[#1B6849]/25 text-[#07452C] dark:text-[#D6F5E3]'
                : 'bg-[#E8774E]/15 border-[#E8774E]/35 text-[#8C3618] dark:text-[#FFC5B0]'
            }`}
          >
            {saspayTestResult.message}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-[#07452C]/10 dark:border-[#E4F0E4]/10 py-3">
          <div>
            <div className="opacity-65">API serveur SasPay</div>
            <div className="font-semibold mt-0.5">
              {saspayConfig?.configured ? 'Configurée' : 'À configurer (SASPAY_API_KEY)'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Signature webhook</div>
            <div className="font-semibold mt-0.5">
              {saspayConfig?.webhookConfigured ? 'Active' : 'Inactive (SASPAY_WEBHOOK_SECRET)'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Environnement</div>
            <div className="font-semibold mt-0.5">
              {saspayConfig?.sandbox ? 'Test (Sandbox)' : 'Production'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Devise par défaut</div>
            <div className="font-semibold mt-0.5">
              {saspayConfig?.defaultCurrency === 'XAF'
                ? 'XAF (Afrique centrale)'
                : 'XOF (Afrique de l’Ouest)'}
            </div>
          </div>
        </div>

        {/* Guided 3-step SasPay checklist (no secret input fields in UI) */}
        <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-4 text-xs">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                1. Clés privées côté serveur (Settings → Secrets, Vercel ou Render)
              </p>
              <button
                type="button"
                onClick={() => void handleCopySaspayEnvTemplate()}
                className="min-h-[32px] rounded-lg border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
              >
                {copiedSaspayEnvTemplate ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSaspayEnvTemplate ? 'Copié' : 'Copier les noms'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#07452C]/70 dark:text-[#E4F0E4]/70 leading-relaxed">
              Récupère ta clé API dans ton tableau de bord <strong>app.saspay.me</strong> (<code>sk_test_...</code> pour les tests ou <code>sk_live_...</code> en production) et ton secret webhook. Par sécurité, ces clés ne sont jamais saisies dans l’interface : colle-les dans les variables d’environnement de ton hébergeur (puis redéploie). Une clé <code>sk_test_...</code> active automatiquement le mode Sandbox.
            </p>
            <pre className="rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {saspayEnvTemplate}
            </pre>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            <p className="font-semibold">
              2. État des 4 offres en FCFA (vérifie « Prix FCFA » ou ajoute un lien saspay.me ci-dessus)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {offers.map((o) => {
                const viaApi = Boolean(saspayConfig?.configured && o.priceXof > 0);
                const viaUrl = isSafeSaspayUrl(o.saspayPaymentUrl);
                const ready = viaApi || viaUrl;
                return (
                  <div
                    key={`saspay-${o.id}`}
                    className="rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-3 py-2"
                  >
                    <div className="font-semibold truncate">{o.name}</div>
                    <div className="text-[11px] opacity-75 tabular-nums">
                      {o.priceXof.toLocaleString('fr-FR')} {saspayConfig?.defaultCurrency || 'XOF'}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        ready
                          ? 'text-[#1B6849] dark:text-[#5ECE98]'
                          : 'text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                      }`}
                    >
                      {viaApi ? 'Checkout API prêt' : viaUrl ? 'Lien direct ok' : 'En attente'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            <div className="font-semibold">3. Adresse de webhook à enregistrer dans SasPay</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={saspayWebhookUrl}
                aria-label="Adresse URL du webhook SasPay"
                className="flex-1 min-h-[40px] rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => void handleCopySaspayWebhookUrl()}
                className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] dark:text-[#071A12] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {copiedSaspayWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSaspayWebhook ? 'Copiée' : 'Copier l’URL'}</span>
              </button>
            </div>
            <p className="text-[11px] opacity-70">
              Événements recommandés dans app.saspay.me : transaction.created, transaction.success, transaction.failed, transaction.cancelled.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold">
            Derniers paiements SasPay vérifiés par signature ({saspayEvents.length})
          </div>
          <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
            {saspayEvents.length === 0 ? (
              <p className="p-4 text-xs text-center opacity-70">
                Aucun événement SasPay vérifié reçu pour le moment.
              </p>
            ) : (
              saspayEvents.map((ev) => {
                const overrideKey = `saspay_${ev.id}`;
                const selectedTier: PlanTier =
                  eventTierOverrides[overrideKey] || ev.tier || 'transformation';
                const isSuccess = ev.eventType === 'transaction.success';
                const isFailure =
                  ev.eventType.includes('fail') || ev.eventType.includes('cancel');
                return (
                  <div
                    key={overrideKey}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold truncate">
                        {ev.customerEmail || 'E-mail non communiqué'}
                      </div>
                      <div className="opacity-75">
                        <span className="font-mono text-[11px]">{ev.eventType}</span>
                        {ev.amountLabel ? ` · ${ev.amountLabel}` : ''}
                        {ev.tier ? ` · ${ev.tier}` : ''}
                        {ev.reference ? ` · ${ev.reference}` : ''}
                      </div>
                      <div className="text-[11px] opacity-60 tabular-nums">
                        Reçu le {new Date(ev.receivedAt).toLocaleString('fr-FR')}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ev.synced ? (
                        <span className="text-xs font-semibold text-[#1B6849] dark:text-[#5ECE98] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Accès accordé</span>
                        </span>
                      ) : isSuccess && ev.customerEmail && user ? (
                        <>
                          {!ev.tier && (
                            <select
                              aria-label="Choisir le palier d’offre SasPay"
                              value={selectedTier}
                              onChange={(e) =>
                                setEventTierOverrides((prev) => ({
                                  ...prev,
                                  [overrideKey]: e.target.value as PlanTier,
                                }))
                              }
                              className="min-h-[34px] rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2 text-xs"
                            >
                              <option value="essentiel">Essentiel</option>
                              <option value="transformation">Transformation</option>
                              <option value="premium">Premium</option>
                              <option value="club">Club</option>
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleGrantFromSaspayEvent(ev)}
                            className="min-h-[34px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-3 text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Accorder l’accès par e-mail</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] opacity-65">
                          {isFailure
                            ? 'Paiement non abouti'
                            : !isSuccess
                              ? 'En attente de confirmation'
                              : 'E-mail manquant'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
        <h2 className="text-base font-semibold">Codes promotionnels (référence prestataire)</h2>
        <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            required
            maxLength={24}
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            placeholder="BIENVENUE15"
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono uppercase"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed_eur')}
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-xs"
          >
            <option value="percent">% réduction</option>
            <option value="fixed_eur">€ fixe</option>
          </select>
          <input
            type="number"
            min={1}
            max={1000}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
          />
          <input
            type="text"
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note interne…"
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </form>

        <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
          {coupons.length === 0 ? (
            <p className="p-4 text-xs text-center opacity-70">Aucun code promo enregistré.</p>
          ) : (
            coupons.map((c) => (
              <div key={c.code} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold">{c.code}</span> ·{' '}
                  {c.discountType === 'percent' ? `-${c.discountValue}%` : `-${c.discountValue} €`}{' '}
                  {c.note ? `· ${c.note}` : ''}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSaveCoupon({ ...c, active: !c.active });
                      await load();
                    }}
                    className="min-h-[32px] rounded-lg px-2.5 bg-[#E4F0E4] dark:bg-[#1B6849]/40 font-medium"
                  >
                    {c.active ? 'Actif' : 'Inactif'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteCoupon(c.code);
                      await load();
                    }}
                    className="text-[#B3431D] p-1"
                    aria-label="Supprimer le code promo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Users className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
          <span>Matrice des 8 rôles prévus (RBAC)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {ROLES_MATRIX.map((r) => (
            <div key={r.role} className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
              <div className="font-semibold">
                {r.label} <span className="font-mono font-normal opacity-60">({r.role})</span>
              </div>
              <p className="mt-0.5 opacity-80">{r.scope}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export const AdminModerationTab: React.FC = () => {
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReports(await adminListReports());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
      <h2 className="text-base font-semibold inline-flex items-center gap-2">
        <Flag className="w-4 h-4 text-[#E8774E]" />
        <span>Signalements communauté ({reports.filter((r) => r.status === 'open').length} ouvert(s))</span>
      </h2>
      {loading ? (
        <p className="text-xs opacity-70">Chargement…</p>
      ) : reports.length === 0 ? (
        <p className="text-xs opacity-70 py-4 text-center">Aucun signalement communautaire.</p>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#E8774E]">{rep.reason}</span>
                <span className="opacity-70 uppercase text-[11px]">{rep.status}</span>
              </div>
              <p className="italic opacity-85">« {rep.postExcerpt} »</p>
              {rep.status === 'open' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCommunityPost(rep.postId);
                      await adminResolveReport(rep.id, 'resolved');
                      await load();
                    }}
                    className="min-h-[34px] rounded-xl bg-[#B3431D] text-white px-3 font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Supprimer le message & clore</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminResolveReport(rep.id, 'dismissed');
                      await load();
                    }}
                    className="min-h-[34px] rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-3 font-medium inline-flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>Classer sans suite</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const AdminAppointmentsTab: React.FC = () => {
  const [items, setItems] = useState<AppointmentRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminListAppointments();
      setItems(list);
      setNotes(Object.fromEntries(list.map((a) => [a.id, a.specialistNote || ''])));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpdate = async (id: string, status: AppointmentStatus) => {
    await updateAppointment(id, { status, specialistNote: (notes[id] || '').trim() });
    await load();
  };

  return (
    <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
      <h2 className="text-base font-semibold inline-flex items-center gap-2">
        <Calendar className="w-4 h-4 text-[#E8774E]" />
        <span>Rendez-vous Premium ({items.length})</span>
      </h2>
      {loading ? (
        <p className="text-xs opacity-70">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="text-xs opacity-70 py-4 text-center">Aucune demande de rendez-vous Premium.</p>
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-sm">{a.clientName}</span> ({a.clientEmail})
                  <div className="opacity-75">
                    {a.specialty} · {a.preferredDate} · {a.preferredSlot}
                  </div>
                </div>
                <span className="font-semibold uppercase text-[#1B6849] dark:text-[#E8774E]">
                  {a.status}
                </span>
              </div>
              {a.clientNote && <p className="opacity-85">Note cliente : {a.clientNote}</p>}
              <textarea
                rows={2}
                value={notes[a.id] || ''}
                onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                placeholder="Compte rendu partagé avec la cliente…"
                className="w-full rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-2.5 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {(['confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleUpdate(a.id, st)}
                    className={`min-h-[34px] rounded-xl px-3 font-medium ${
                      st === 'confirmed'
                        ? 'bg-[#07452C] text-[#FBFCF6]'
                        : st === 'completed'
                          ? 'bg-[#1B6849] text-[#FBFCF6]'
                          : 'bg-[#E8774E]/15 text-[#B3431D] dark:text-[#FFB79D]'
                    }`}
                  >
                    {st === 'confirmed' ? 'Confirmer + sauvegarder note' : st === 'completed' ? 'Marquer terminé' : 'Annuler'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
