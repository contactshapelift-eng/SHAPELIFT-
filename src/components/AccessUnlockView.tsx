import React, { useCallback, useEffect, useState } from 'react';
import { User, signOut } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  CreditCard,
  ExternalLink,
  KeyRound,
  Leaf,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { claimPendingEmailGrants, recordPageEvent, redeemAccessCode } from '../lib/firestoreService';
import {
  WhopPublicConfig,
  createWhopCheckoutSession,
  fetchWhopPublicConfig,
  isSafeWhopUrl,
  verifyWhopMembership,
} from '../lib/whop';
import {
  SaspayPublicConfig,
  createSaspayCheckoutSession,
  fetchSaspayPublicConfig,
  isSafeSaspayUrl,
  verifySaspayPayment,
} from '../lib/saspay';
import { DEFAULT_OFFERS, formatPrice } from '../data/saasCatalog';
import { CurrencyCode, LegalDocId, OfferPlan, PlanTier, ProgramId } from '../types/app';
import { triggerHaptic } from '../lib/haptics';

interface AccessUnlockViewProps {
  user: User;
  isAdmin: boolean;
  offers?: OfferPlan[];
  onUnlocked: (program: ProgramId) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenPrivacy: () => void;
  onOpenLegal?: (doc: LegalDocId) => void;
  onBackToSite?: () => void;
}

export const AccessUnlockView: React.FC<AccessUnlockViewProps> = ({
  user,
  isAdmin,
  offers,
  onUnlocked,
  onOpenAdmin,
  onOpenPrivacy,
  onOpenLegal,
  onBackToSite,
}) => {
  const [code, setCode] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');
  const [loading, setLoading] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [checkingWhop, setCheckingWhop] = useState(false);
  const [checkingSaspay, setCheckingSaspay] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [whopConfig, setWhopConfig] = useState<WhopPublicConfig | null>(null);
  const [saspayConfig, setSaspayConfig] = useState<SaspayPublicConfig | null>(null);
  const [creatingCheckout, setCreatingCheckout] = useState<{
    tier: PlanTier;
    provider: 'whop' | 'saspay';
  } | null>(null);
  const [readyCheckout, setReadyCheckout] = useState<{
    tier: PlanTier;
    provider: 'whop' | 'saspay';
    url: string;
  } | null>(null);
  const [returnNotice, setReturnNotice] = useState<'whop' | 'saspay' | null>(null);

  const visibleOffers = (offers && offers.length > 0 ? offers : DEFAULT_OFFERS).filter(
    (o) => o.active !== false
  );

  useEffect(() => {
    let active = true;
    void Promise.all([fetchWhopPublicConfig(), fetchSaspayPublicConfig()]).then(([wCfg, sCfg]) => {
      if (!active) return;
      setWhopConfig(wCfg);
      setSaspayConfig(sCfg);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleVerifyWhop = useCallback(async () => {
    setError(null);
    setStatusMsg(null);
    setCheckingWhop(true);
    try {
      const grantedCount = await claimPendingEmailGrants(user);
      if (grantedCount > 0) {
        triggerHaptic('success');
        setStatusMsg('Ton accès est activé ! Ouverture de ton jardin…');
        await onUnlocked('objectif-forme-30');
        return;
      }
      const res = await verifyWhopMembership(user);
      if (res.found) {
        triggerHaptic('success');
      }
      setStatusMsg(res.message);
    } finally {
      setCheckingWhop(false);
    }
  }, [user, onUnlocked]);

  const handleVerifySaspay = useCallback(
    async (overrideSessionId?: string, overridePaymentId?: string) => {
      setError(null);
      setStatusMsg(null);
      setCheckingSaspay(true);
      try {
        const grantedCount = await claimPendingEmailGrants(user);
        if (grantedCount > 0) {
          triggerHaptic('success');
          setStatusMsg('Ton accès est activé ! Ouverture de ton jardin…');
          await onUnlocked('objectif-forme-30');
          return;
        }
        let storedSessionId: string | undefined;
        try {
          storedSessionId = window.sessionStorage.getItem('sl_saspay_last_session') || undefined;
        } catch {
          storedSessionId = undefined;
        }
        const res = await verifySaspayPayment(user, {
          sessionId: overrideSessionId || storedSessionId,
          paymentId: overridePaymentId,
        });
        if (res.found) {
          triggerHaptic('success');
          try {
            window.sessionStorage.removeItem('sl_saspay_last_session');
          } catch {
            // Ignore storage restrictions
          }
        }
        setStatusMsg(res.message);
      } finally {
        setCheckingSaspay(false);
      }
    },
    [user, onUnlocked]
  );

  // Detect return from Whop or SasPay checkout — never trust redirect alone; always verify server-side
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentParam = params.get('payment');
    if (paymentParam === 'whop_return' || paymentParam === 'saspay_return') {
      const sessionId = params.get('session_id') || params.get('checkout_session_id') || undefined;
      const paymentId = params.get('payment_id') || params.get('reference') || undefined;
      params.delete('payment');
      params.delete('tier');
      params.delete('session_id');
      params.delete('checkout_session_id');
      params.delete('payment_id');
      params.delete('reference');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
      );
      if (paymentParam === 'whop_return') {
        setReturnNotice('whop');
        void handleVerifyWhop();
      } else {
        setCurrency('XOF');
        setReturnNotice('saspay');
        void handleVerifySaspay(sessionId, paymentId);
      }
    }
  }, [handleVerifyWhop, handleVerifySaspay]);

  const handleStartWhopCheckout = async (offer: OfferPlan) => {
    void recordPageEvent('checkout_whop_click', 'premium');
    setError(null);
    setStatusMsg(null);
    setCreatingCheckout({ tier: offer.tier, provider: 'whop' });
    setReadyCheckout(null);
    try {
      const res = await createWhopCheckoutSession(user, offer.tier);
      if (res.ok && res.checkoutUrl) {
        setReadyCheckout({ tier: offer.tier, provider: 'whop', url: res.checkoutUrl });
        setStatusMsg(
          `Ta page de paiement sécurisée Whop pour ${offer.name} est prête. Clique sur « Finaliser sur Whop » ci-dessous.`
        );
      } else {
        setError(res.error || 'Paiement Whop indisponible pour cette offre.');
      }
    } finally {
      setCreatingCheckout(null);
    }
  };

  const handleStartSaspayCheckout = async (offer: OfferPlan) => {
    void recordPageEvent('checkout_saspay_click', 'premium');
    setError(null);
    setStatusMsg(null);
    setCreatingCheckout({ tier: offer.tier, provider: 'saspay' });
    setReadyCheckout(null);
    try {
      const res = await createSaspayCheckoutSession(
        user,
        offer.tier,
        saspayConfig?.defaultCurrency
      );
      if (res.ok && res.checkoutUrl) {
        if (res.sessionId) {
          try {
            window.sessionStorage.setItem('sl_saspay_last_session', res.sessionId);
          } catch {
            // Ignore storage restrictions
          }
        }
        setReadyCheckout({ tier: offer.tier, provider: 'saspay', url: res.checkoutUrl });
        setStatusMsg(
          `Ta page de paiement sécurisée SasPay pour ${offer.name} est prête. Clique sur « Finaliser sur SasPay » ci-dessous.`
        );
      } else {
        setError(res.error || 'Paiement SasPay indisponible pour cette offre.');
      }
    } finally {
      setCreatingCheckout(null);
    }
  };

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setLoading(true);
    try {
      const res = await redeemAccessCode(user.uid, code);
      if (res.success && res.program) {
        triggerHaptic('success');
        setStatusMsg('Ton programme est débloqué ! Préparation de ton jardin…');
        await onUnlocked(res.program);
      } else {
        setError(res.error || 'Code non valide.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la vérification du code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckEmailGrant = async () => {
    setError(null);
    setStatusMsg(null);
    setCheckingEmail(true);
    try {
      const count = await claimPendingEmailGrants(user);
      if (count > 0) {
        triggerHaptic('success');
        setStatusMsg('Accès trouvé et activé pour ton adresse e-mail !');
        await onUnlocked('objectif-forme-30');
      } else {
        setStatusMsg('Aucun accès en attente trouvé pour cet e-mail pour le moment.');
      }
    } finally {
      setCheckingEmail(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] px-4 py-6 sm:px-8 sm:py-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#07452C] text-[#FBFCF6] flex items-center justify-center">
              <Leaf className="w-4 h-4" />
            </span>
            <span className="font-display font-semibold tracking-tight whitespace-nowrap">
              SHAPELIFT — Mon Jardin
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onBackToSite && (
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 py-2 text-xs font-medium min-h-[40px] whitespace-nowrap hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voir le site</span>
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8774E] text-[#FBFCF6] px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap hover:opacity-95"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Console Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 py-2 text-xs font-medium min-h-[40px] whitespace-nowrap hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </header>

        {returnNotice && (
          <div
            role="status"
            className="rounded-3xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 border border-[#1B6849]/25 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
          >
            <p className="leading-relaxed">
              Merci pour ta commande {returnNotice === 'saspay' ? 'SasPay' : 'Whop'} ! Par sécurité, nous vérifions toujours la confirmation serveur du paiement avant d’ouvrir l’accès.
            </p>
            <button
              type="button"
              disabled={returnNotice === 'saspay' ? checkingSaspay : checkingWhop}
              onClick={() =>
                void (returnNotice === 'saspay' ? handleVerifySaspay() : handleVerifyWhop())
              }
              className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  (returnNotice === 'saspay' ? checkingSaspay : checkingWhop) ? 'animate-spin' : ''
                }`}
              />
              <span>Revérifier mon paiement</span>
            </button>
          </div>
        )}

        {/* Main Unlock Card */}
        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-8 shadow-sm">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
              Bienvenue {user.displayName || user.email}
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight">
              Débloque ton programme Shapelift
            </h1>
            <p className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
              Choisis une offre ci-dessous pour régler en EUR avec Whop ou en FCFA (Mobile Money / carte) avec SasPay, ou saisis le code d’accès reçu après ta commande.
            </p>
          </div>

          <form onSubmit={handleSubmitCode} className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#07452C]/45 dark:text-[#E4F0E4]/45" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex : SL30-A8K9M2"
                aria-label="Code d’accès après achat"
                maxLength={40}
                className="w-full min-h-[48px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/20 dark:border-[#E4F0E4]/20 pl-11 pr-4 text-sm font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-medium whitespace-nowrap hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              {loading ? 'Vérification…' : 'Activer mon accès'}
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-3 text-sm text-[#B3431D] dark:text-[#FFB79D]">
              {error}
            </p>
          )}
          {statusMsg && (
            <p role="status" className="mt-3 text-sm text-[#1B6849] dark:text-[#E4F0E4] font-medium">
              {statusMsg}
            </p>
          )}

          <div className="mt-5 pt-5 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleCheckEmailGrant}
                disabled={checkingEmail}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#1B6849] dark:text-[#E4F0E4] hover:underline min-h-[40px]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingEmail ? 'animate-spin' : ''}`} />
                <span>Vérifier mon accès e-mail</span>
              </button>

              <button
                type="button"
                onClick={() => void handleVerifyWhop()}
                disabled={checkingWhop}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#07452C] dark:text-[#E8774E] hover:underline min-h-[40px]"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{checkingWhop ? 'Vérification Whop…' : 'Déjà payé sur Whop ? Vérifier'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleVerifySaspay()}
                disabled={checkingSaspay}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#07452C] dark:text-[#5ECE98] hover:underline min-h-[40px]"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{checkingSaspay ? 'Vérification SasPay…' : 'Déjà payé sur SasPay ? Vérifier'}</span>
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8774E] hover:underline min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Admin : codes & paiements</span>
              </button>
            )}
          </div>
        </section>

        {/* Offers overview with Whop (EUR) & SasPay (FCFA) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">
                Les offres SHAPELIFT · {currency === 'XOF' ? 'FCFA (SasPay)' : 'EUR (Whop)'}
              </h2>
              <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                Utilise la même adresse e-mail ({user.email}) lors du règlement (Whop en EUR/carte ou SasPay en FCFA/Mobile Money) pour faciliter l’activation.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#E4F0E4] dark:bg-[#0C291C] p-1">
              {(['EUR', 'XOF'] as CurrencyCode[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    currency === c
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                      : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
                  }`}
                >
                  {c === 'EUR' ? 'EUR (Whop)' : 'FCFA (SasPay)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {visibleOffers.map((offer) => {
              const hasWhopDirect = isSafeWhopUrl(offer.whopCheckoutUrl);
              const hasWhopApi = Boolean(
                whopConfig?.configured &&
                  (offer.whopPlanId || whopConfig.plansConfigured[offer.tier])
              );
              const hasWhop = hasWhopDirect || hasWhopApi;

              const hasSaspayDirect = isSafeSaspayUrl(offer.saspayPaymentUrl);
              const hasSaspayApi = Boolean(saspayConfig?.configured && offer.priceXof > 0);
              const hasSaspay = hasSaspayDirect || hasSaspayApi;

              const whopSessionUrl =
                readyCheckout?.tier === offer.tier &&
                readyCheckout.provider === 'whop' &&
                isSafeWhopUrl(readyCheckout.url)
                  ? readyCheckout.url
                  : null;
              const saspaySessionUrl =
                readyCheckout?.tier === offer.tier &&
                readyCheckout.provider === 'saspay' &&
                isSafeSaspayUrl(readyCheckout.url)
                  ? readyCheckout.url
                  : null;

              const primaryBtnClass = `w-full min-h-[44px] rounded-2xl px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 ${
                offer.highlighted
                  ? 'bg-[#E8774E] text-[#FBFCF6]'
                  : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
              }`;
              const secondaryBtnClass = `w-full min-h-[38px] rounded-2xl border px-3 py-1.5 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-60 ${
                offer.highlighted
                  ? 'border-[#FBFCF6]/35 text-[#FBFCF6] hover:bg-white/10'
                  : 'border-[#07452C]/20 dark:border-[#E4F0E4]/20 hover:bg-[#E4F0E4]/45 dark:hover:bg-[#061810]'
              }`;

              const renderWhopAction = (isPrimary: boolean) => {
                const cls = isPrimary ? primaryBtnClass : secondaryBtnClass;
                if (whopSessionUrl) {
                  return (
                    <a
                      href={whopSessionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95"
                    >
                      <span>Finaliser sur Whop</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  );
                }
                if (hasWhopDirect && offer.whopCheckoutUrl) {
                  return (
                    <a
                      href={offer.whopCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void recordPageEvent('checkout_whop_click', 'premium')}
                      className={cls}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{isPrimary ? 'Payer avec Whop' : 'Ou payer en EUR (Whop)'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  );
                }
                if (hasWhopApi) {
                  const isCreating =
                    creatingCheckout?.tier === offer.tier && creatingCheckout.provider === 'whop';
                  return (
                    <button
                      type="button"
                      disabled={isCreating}
                      onClick={() => void handleStartWhopCheckout(offer)}
                      className={cls}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>
                        {isCreating
                          ? 'Préparation…'
                          : isPrimary
                            ? 'Payer avec Whop'
                            : 'Ou payer en EUR (Whop)'}
                      </span>
                    </button>
                  );
                }
                return null;
              };

              const renderSaspayAction = (isPrimary: boolean) => {
                const cls = isPrimary ? primaryBtnClass : secondaryBtnClass;
                if (saspaySessionUrl) {
                  return (
                    <a
                      href={saspaySessionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] rounded-2xl bg-[#E8774E] text-[#FBFCF6] px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95"
                    >
                      <span>Finaliser sur SasPay</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  );
                }
                if (hasSaspayApi) {
                  const isCreating =
                    creatingCheckout?.tier === offer.tier && creatingCheckout.provider === 'saspay';
                  return (
                    <button
                      type="button"
                      disabled={isCreating}
                      onClick={() => void handleStartSaspayCheckout(offer)}
                      className={cls}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>
                        {isCreating
                          ? 'Préparation…'
                          : isPrimary
                            ? 'Payer en FCFA (SasPay)'
                            : 'Ou payer en FCFA (SasPay)'}
                      </span>
                    </button>
                  );
                }
                if (hasSaspayDirect && offer.saspayPaymentUrl) {
                  return (
                    <a
                      href={offer.saspayPaymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void recordPageEvent('checkout_saspay_click', 'premium')}
                      className={cls}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>
                        {isPrimary ? 'Payer en FCFA (SasPay)' : 'Ou payer en FCFA (SasPay)'}
                      </span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  );
                }
                return null;
              };

              const preferSaspay = currency === 'XOF';
              const primaryAction = preferSaspay
                ? hasSaspay
                  ? renderSaspayAction(true)
                  : renderWhopAction(true)
                : hasWhop
                  ? renderWhopAction(true)
                  : renderSaspayAction(true);
              const secondaryAction = preferSaspay
                ? hasSaspay && hasWhop
                  ? renderWhopAction(false)
                  : null
                : hasWhop && hasSaspay
                  ? renderSaspayAction(false)
                  : null;

              const footerNote =
                hasWhop && hasSaspay
                  ? 'Paiement sécurisé via Whop (EUR) ou SasPay (FCFA · Mobile Money & carte).'
                  : hasSaspay
                    ? 'Paiement sécurisé FCFA via SasPay (Mobile Money & carte).'
                    : hasWhop
                      ? 'Paiement sécurisé géré par Whop.'
                      : offer.accessConditions;

              return (
                <article
                  key={offer.id}
                  className={`rounded-3xl p-5 border flex flex-col justify-between space-y-4 ${
                    offer.highlighted
                      ? 'bg-[#07452C] text-[#FBFCF6] border-[#07452C]'
                      : 'bg-white/90 dark:bg-[#0C291C]/90 border-[#07452C]/10 dark:border-[#E4F0E4]/10'
                  }`}
                >
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wide">{offer.name}</h3>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">
                      {formatPrice(
                        offer.priceEur,
                        offer.priceXof,
                        currency,
                        offer.billingType === 'monthly' ? ' / mois' : ''
                      )}
                    </div>
                    <p
                      className={`text-xs mt-0.5 ${
                        offer.highlighted ? 'text-[#E4F0E4]/80' : 'opacity-70'
                      }`}
                    >
                      {offer.durationLabel}
                    </p>
                    <ul className="mt-4 space-y-1.5 text-xs">
                      {offer.features.slice(0, 4).map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#E8774E] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    {primaryAction}
                    {secondaryAction}
                    {!primaryAction && isAdmin && (
                      <button
                        type="button"
                        onClick={onOpenAdmin}
                        className={secondaryBtnClass}
                      >
                        Configurer Whop / SasPay
                      </button>
                    )}

                    <p
                      className={`text-[11px] leading-snug ${
                        offer.highlighted ? 'text-[#E4F0E4]/75' : 'opacity-65'
                      }`}
                    >
                      {footerNote}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="text-center pb-4 flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={() => (onOpenLegal ? onOpenLegal('confidentialite') : onOpenPrivacy())}
            className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 underline underline-offset-2 hover:opacity-80"
          >
            Confidentialité & gestion de mes données
          </button>
          {onOpenLegal && (
            <button
              type="button"
              onClick={() => onOpenLegal('cgv')}
              className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 underline underline-offset-2 hover:opacity-80"
            >
              CGV & Mentions légales
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
