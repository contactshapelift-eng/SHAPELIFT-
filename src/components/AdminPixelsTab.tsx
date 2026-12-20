import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  ExternalLink,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  adminSaveMarketingConfig,
  fetchMarketingConfig,
} from '../lib/firestoreService';
import {
  DEFAULT_EBOOK_CHECKOUT_URL,
  DEFAULT_MARKETING_CONFIG,
  isSafeEbookCheckoutUrl,
  isValidGa4Id,
  isValidGtmId,
  isValidMetaPixelId,
  isValidPinterestTagId,
  isValidSnapPixelId,
  isValidTikTokPixelId,
  trackPixelEvent,
} from '../lib/pixels';
import { MarketingPixelConfig } from '../types/app';

interface AdminPixelsTabProps {
  onConfigChanged?: (next: MarketingPixelConfig) => void;
}

export const AdminPixelsTab: React.FC<AdminPixelsTabProps> = ({ onConfigChanged }) => {
  const [cfg, setCfg] = useState<MarketingPixelConfig>(DEFAULT_MARKETING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const ebookPageUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/ebook` : '/ebook';

  useEffect(() => {
    let active = true;
    void fetchMarketingConfig()
      .then((loaded) => {
        if (active) setCfg(loaded);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = <K extends keyof MarketingPixelConfig>(key: K, value: MarketingPixelConfig[K]) => {
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (!isSafeEbookCheckoutUrl(cfg.ebookCheckoutUrl)) {
      setMsg({
        ok: false,
        text: 'Lien de paiement invalide. Utilise une URL HTTPS Chariow, SasPay ou Whop.',
      });
      return;
    }
    if (!isValidMetaPixelId(cfg.metaPixelId)) {
      setMsg({
        ok: false,
        text: 'ID Meta Pixel invalide : renseigne uniquement les chiffres (ex : 123456789012345).',
      });
      return;
    }
    if (!isValidTikTokPixelId(cfg.tiktokPixelId)) {
      setMsg({
        ok: false,
        text: 'ID TikTok Pixel invalide : lettres majuscules et chiffres uniquement (10 à 30 caractères).',
      });
      return;
    }
    if (!isValidGa4Id(cfg.ga4MeasurementId)) {
      setMsg({
        ok: false,
        text: 'ID Google Analytics 4 invalide (format attendu : G-XXXXXXXXXX).',
      });
      return;
    }
    if (!isValidGtmId(cfg.gtmContainerId)) {
      setMsg({
        ok: false,
        text: 'ID Google Tag Manager invalide (format attendu : GTM-XXXXXXX).',
      });
      return;
    }
    if (!isValidSnapPixelId(cfg.snapchatPixelId)) {
      setMsg({
        ok: false,
        text: 'ID Snapchat Pixel invalide (format UUID attendu).',
      });
      return;
    }
    if (!isValidPinterestTagId(cfg.pinterestTagId)) {
      setMsg({
        ok: false,
        text: 'ID Pinterest Tag invalide : chiffres uniquement (8 à 20 chiffres).',
      });
      return;
    }

    setSaving(true);
    try {
      const normalized: MarketingPixelConfig = {
        ...cfg,
        metaPixelId: (cfg.metaPixelId || '').trim(),
        tiktokPixelId: (cfg.tiktokPixelId || '').trim().toUpperCase(),
        ga4MeasurementId: (cfg.ga4MeasurementId || '').trim().toUpperCase(),
        gtmContainerId: (cfg.gtmContainerId || '').trim().toUpperCase(),
        snapchatPixelId: (cfg.snapchatPixelId || '').trim(),
        pinterestTagId: (cfg.pinterestTagId || '').trim(),
        ebookCheckoutUrl: (cfg.ebookCheckoutUrl || DEFAULT_EBOOK_CHECKOUT_URL).trim(),
        ebookPriceEur: Math.max(0, Math.min(10000, Number(cfg.ebookPriceEur) || 7)),
        ebookPriceXof: Math.max(0, Math.min(10000000, Math.round(Number(cfg.ebookPriceXof) || 4600))),
      };
      await adminSaveMarketingConfig(normalized);
      onConfigChanged?.(normalized);
      setCfg(normalized);
      setMsg({
        ok: true,
        text: 'Configuration Pixels & Ebook enregistrée. Les identifiants valides sont maintenant actifs sur le site public.',
      });
    } catch {
      setMsg({
        ok: false,
        text: 'Erreur lors de la sauvegarde. Vérifie que tu es connectée avec le compte administrateur.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEbookUrl = async () => {
    try {
      await navigator.clipboard.writeText(ebookPageUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setMsg({ ok: false, text: 'Impossible de copier automatiquement l’adresse de la page.' });
    }
  };

  const handleFireTestEvent = () => {
    if (!cfg.enabled) {
      setMsg({
        ok: false,
        text: 'Active d’abord le suivi des pixels et enregistre la configuration pour tester un événement.',
      });
      return;
    }
    trackPixelEvent(cfg, 'accepted', 'ViewContent', {
      contentName: 'Test Admin — Objectif Forme 30 Jours',
      value: cfg.ebookPriceEur || 7,
      currency: 'EUR',
    });
    setMsg({
      ok: true,
      text: 'Événement test « ViewContent » envoyé aux pixels actifs dans ce navigateur (vérifiable dans Meta Pixel Helper / TikTok Pixel Helper / Tag Assistant).',
    });
  };

  const configuredList = [
    { label: 'Meta Pixel', active: Boolean(cfg.metaPixelId && isValidMetaPixelId(cfg.metaPixelId)) },
    { label: 'TikTok Pixel', active: Boolean(cfg.tiktokPixelId && isValidTikTokPixelId(cfg.tiktokPixelId)) },
    { label: 'Google Analytics 4', active: Boolean(cfg.ga4MeasurementId && isValidGa4Id(cfg.ga4MeasurementId)) },
    { label: 'Tag Manager', active: Boolean(cfg.gtmContainerId && isValidGtmId(cfg.gtmContainerId)) },
    { label: 'Snapchat', active: Boolean(cfg.snapchatPixelId && isValidSnapPixelId(cfg.snapchatPixelId)) },
    { label: 'Pinterest', active: Boolean(cfg.pinterestTagId && isValidPinterestTagId(cfg.pinterestTagId)) },
  ];

  if (loading) {
    return (
      <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-8 text-center text-xs opacity-70">
        Chargement de la configuration Pixels & Ebook…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {msg && (
        <div
          role={msg.ok ? 'status' : 'alert'}
          className={`rounded-2xl px-4 py-3 text-xs font-medium border ${
            msg.ok
              ? 'bg-[#E4F0E4] dark:bg-[#1B6849]/40 border-[#1B6849]/25 text-[#07452C] dark:text-[#D6F5E3]'
              : 'bg-[#E8774E]/15 border-[#E8774E]/35 text-[#8C3618] dark:text-[#FFC5B0]'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Ebook Sales Page Link & Checkout URL */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#E8774E]" />
              <span>Page de vente Ebook — Objectif Forme 30 Jours</span>
            </h2>
            <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 mt-0.5">
              Partage ce lien dans tes publicités Meta / TikTok pour envoyer tes visiteuses vers ta page de vente.
            </p>
          </div>
          <a
            href="/ebook"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[36px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/45 dark:hover:bg-[#061810]"
          >
            <span>Voir la page</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={ebookPageUrl}
            aria-label="Adresse de la page de vente Ebook"
            className="flex-1 min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => void handleCopyEbookUrl()}
            className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'Copiée' : 'Copier le lien'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 text-xs">
          <label className="md:col-span-2 space-y-1">
            <span className="font-medium opacity-80">Lien de paiement Ebook (Chariow / SasPay / Whop)</span>
            <input
              type="url"
              required
              maxLength={350}
              value={cfg.ebookCheckoutUrl || ''}
              onChange={(e) => update('ebookCheckoutUrl', e.target.value)}
              placeholder={DEFAULT_EBOOK_CHECKOUT_URL}
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium opacity-80">Prix affiché (EUR)</span>
            <input
              type="number"
              min={1}
              max={10000}
              value={cfg.ebookPriceEur ?? 7}
              onChange={(e) => update('ebookPriceEur', Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium opacity-80">Équivalent (FCFA)</span>
            <input
              type="number"
              min={100}
              max={10000000}
              value={cfg.ebookPriceXof ?? 4600}
              onChange={(e) => update('ebookPriceXof', Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Tracking Pixels Configuration */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#E8774E]" />
              <span>Pixels de suivi & mesure d’audience</span>
            </h2>
            <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 mt-0.5">
              Renseigne uniquement tes identifiants officiels (aucun script brut à coller, protection maximale contre les erreurs).
            </p>
          </div>
          <button
            type="button"
            onClick={handleFireTestEvent}
            className="min-h-[36px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/45 dark:hover:bg-[#061810]"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Tester un événement</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-6 py-3 border-y border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => update('enabled', e.target.checked)}
              className="accent-[#07452C] dark:accent-[#E8774E] w-4 h-4"
            />
            <span>Activer les pixels sur le site public</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={cfg.respectCookieConsent}
              onChange={(e) => update('respectCookieConsent', e.target.checked)}
              className="accent-[#07452C] dark:accent-[#E8774E] w-4 h-4"
            />
            <span>Demander le consentement cookies avant le chargement</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1">
            <span className="font-medium">Meta Pixel ID (Facebook / Instagram)</span>
            <input
              type="text"
              maxLength={20}
              value={cfg.metaPixelId || ''}
              onChange={(e) => update('metaPixelId', e.target.value.replace(/\D/g, ''))}
              placeholder="123456789012345"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium">TikTok Pixel ID</span>
            <input
              type="text"
              maxLength={30}
              value={cfg.tiktokPixelId || ''}
              onChange={(e) => update('tiktokPixelId', e.target.value.toUpperCase())}
              placeholder="CXXXXXXXXXXXXXXX"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium">Google Analytics 4 (Measurement ID)</span>
            <input
              type="text"
              maxLength={18}
              value={cfg.ga4MeasurementId || ''}
              onChange={(e) => update('ga4MeasurementId', e.target.value.toUpperCase())}
              placeholder="G-XXXXXXXXXX"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium">Google Tag Manager ID</span>
            <input
              type="text"
              maxLength={16}
              value={cfg.gtmContainerId || ''}
              onChange={(e) => update('gtmContainerId', e.target.value.toUpperCase())}
              placeholder="GTM-XXXXXXX"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium">Snapchat Pixel ID (facultatif)</span>
            <input
              type="text"
              maxLength={40}
              value={cfg.snapchatPixelId || ''}
              onChange={(e) => update('snapchatPixelId', e.target.value)}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium">Pinterest Tag ID (facultatif)</span>
            <input
              type="text"
              maxLength={20}
              value={cfg.pinterestTagId || ''}
              onChange={(e) => update('pinterestTagId', e.target.value.replace(/\D/g, ''))}
              placeholder="2612345678901"
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 font-mono text-xs"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {configuredList.map((item) => (
            <div
              key={item.label}
              className="rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 px-3 py-2 text-[11px]"
            >
              <div className="font-semibold truncate">{item.label}</div>
              <div
                className={
                  item.active
                    ? 'text-[#1B6849] dark:text-[#5ECE98] mt-0.5'
                    : 'text-[#07452C]/55 dark:text-[#E4F0E4]/55 mt-0.5'
                }
              >
                {item.active ? (cfg.enabled ? 'Actif' : 'Prêt (en pause)') : 'Non renseigné'}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 text-xs space-y-1.5">
          <div className="font-semibold inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98]" />
            <span>Événements déclenchés automatiquement</span>
          </div>
          <p className="opacity-80 leading-relaxed">
            <strong>PageView</strong> sur chaque page publique · <strong>ViewContent</strong> à l’ouverture de la page de vente <code>/ebook</code> · <strong>InitiateCheckout</strong> à chaque clic sur « Acheter maintenant » vers Chariow · <strong>Lead</strong> lors d’une inscription newsletter ou découverte de l’app · <strong>CompleteRegistration</strong> après création de compte.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Enregistrement…' : 'Enregistrer les pixels'}</span>
          </button>
        </div>
      </section>
    </form>
  );
};
