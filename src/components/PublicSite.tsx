import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Dumbbell,
  HeartHandshake,
  Leaf,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { recordPageEvent } from '../lib/firestoreService';
import {
  BLOG_ARTICLES,
  COMMUNITY_CHARTER,
  COMMUNITY_GROUPS,
  DEFAULT_OFFERS,
  EIGHT_PILLARS,
  FAQ_ITEMS,
  OFFER_COMPARISON_ROWS,
  THREE_PHASES,
  TWELVE_WEEKS_PROGRAM,
  formatPrice,
} from '../data/saasCatalog';
import {
  BlogArticle,
  CurrencyCode,
  LegalDocId,
  OfferPlan,
  PublicPageId,
} from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';
import { useTheme } from './ThemeProvider';
import { isSafeWhopUrl } from '../lib/whop';
import { isSafeSaspayUrl } from '../lib/saspay';
import { DEFAULT_MARKETING_CONFIG } from '../lib/pixels';
import { EbookSalesPage } from './EbookSalesPage';
import { MarketingPixelConfig } from '../types/app';

interface PublicSiteProps {
  activePage: PublicPageId;
  offers: OfferPlan[];
  currency: CurrencyCode;
  marketingConfig?: MarketingPixelConfig;
  onCurrencyChange: (c: CurrencyCode) => void;
  onNavigatePage: (p: PublicPageId) => void;
  onOpenAuth: (action: 'signin' | 'signup', offerName?: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
  onTrackEvent?: (
    eventName: 'ViewContent' | 'InitiateCheckout' | 'Lead',
    params?: { contentName?: string; value?: number; currency?: string }
  ) => void;
  isSignedIn?: boolean;
  onEnterApp?: () => void;
}

const NAV_LINKS: { id: PublicPageId; label: string }[] = [
  { id: 'ebook', label: 'Ebook 7 €' },
  { id: 'methode', label: 'Méthode' },
  { id: 'programmes', label: 'Programmes' },
  { id: 'application', label: 'Application' },
  { id: 'blog', label: 'Blog' },
];

const SHOWCASE_PILLARS = [
  {
    id: 'journee',
    title: 'Ma journée',
    description: 'Missions, routine, repas et activité du jour au même endroit.',
    icon: Calendar,
    image: '/src/assets/images/sanctuary_botanical_hero_1796327931367.jpg',
    imageAlt: 'Espace calme et botanique pour suivre sa routine quotidienne',
    cardKicker: 'Rituel du jour',
    cardTitle: 'Un cap clair en moins de 30 secondes',
    cardMeta: '4 piliers · jour de repos offert · Mode doux',
  },
  {
    id: 'alimentation',
    title: 'Alimentation',
    description: 'Photo IA des repas, journal sans calories, recettes, menus et courses.',
    icon: Utensils,
    image: '/src/assets/images/recipe_bowl_quinoa_1796330988936.jpg',
    imageAlt: 'Bol de saison composé de quinoa, pois chiches rôtis, avocat et herbes fraîches',
    cardKicker: 'Suggestion du jour',
    cardTitle: 'Bol de saison, légumineuses et quinoa',
    cardMeta: '25 min · économique · riche en fibres',
  },
  {
    id: 'bibliotheque',
    title: 'Bibliothèque',
    description: 'Ebooks, guides, templates et fiches pratiques selon ton offre.',
    icon: BookOpen,
    image: '/src/assets/images/program_minceur_90_1796327932390.jpg',
    imageAlt: 'Moment de lecture bien-être avec infusion aux herbes et figues fraîches',
    cardKicker: 'Ressources incluses',
    cardTitle: 'Guides concrets et fiches à garder',
    cardMeta: 'Lecture calme · accessible hors ligne',
  },
  {
    id: 'accompagnement',
    title: 'Accompagnement',
    description: 'Communauté, défis, coach IA éducatif et rendez-vous Premium.',
    icon: HeartHandshake,
    image: '/src/assets/images/recipe_smoothie_green_1796330987878.jpg',
    imageAlt: 'Smoothie vert frais préparé dans un cadre lumineux',
    cardKicker: 'Soutien continu',
    cardTitle: 'Coach éducatif et groupes bienveillants',
    cardMeta: 'Adapté à tes repas récents · sans jugement',
  },
];

const APP_MODULES_PREVIEW = [
  {
    id: 'jardin',
    label: 'Mon Jardin',
    icon: Leaf,
    title: 'Une progression vivante, jamais punitive',
    summary:
      'Chaque repas équilibré, séance, verre d’eau et nuit reposante fait grandir ton jardin intérieur. Un jour de repos offert chaque semaine évite la culpabilité.',
    image: '/src/assets/images/sanctuary_botanical_hero_1796327931367.jpg',
    points: [
      'Check-in quotidien en moins de 30 secondes',
      'Jour de repos offert chaque semaine sans casser ton élan',
      'Mode doux activable pour masquer tout chiffre énergétique ou corporel',
    ],
  },
  {
    id: 'parcours',
    label: 'Aujourd’hui',
    icon: Calendar,
    title: 'Un plan clair jour après jour, sur 12 semaines',
    summary:
      'Plus besoin de te demander par où commencer. Chaque matin t’indique ta mission du jour, ton action nutrition, ta séance adaptée et ton repère bien-être.',
    image: '/src/assets/images/program_forme_30_1796327931193.jpg',
    points: [
      '3 phases progressives : Reprendre le contrôle, Construire, Devenir autonome',
      '12 semaines détaillées avec leçons courtes et fiches pratiques',
      'Adaptation automatique au Mode doux et à ton rythme préféré',
    ],
  },
  {
    id: 'cuisine',
    label: 'Alimentation & Recettes',
    icon: Utensils,
    title: 'Des recettes africaines, européennes et économiques',
    summary:
      'Du thiéboudienne léger au bol quinoa, du mafé patate douce aux soupes express : cuisine avec un mode plein écran étape par étape et génère ta liste de courses.',
    image: '/src/assets/images/recipe_bowl_quinoa_1796330988936.jpg',
    points: [
      'Analyse photo IA des repas : photographie ton assiette pour repérer les familles (sans calories)',
      'Mode Cuisine plein écran avec minuteurs et écran maintenu allumé',
      'Planificateur hebdomadaire et liste de courses regroupée par rayon',
    ],
  },
  {
    id: 'sport',
    label: 'Sport guidé',
    icon: Dumbbell,
    title: 'Bouger à la maison, sans matériel obligatoire',
    summary:
      'Circuits A, B et C, exercices de base et marches guidées avec grand chronomètre, rappel de sécurité, variante facile et variante plus active.',
    image: '/src/assets/images/program_minceur_90_1796327932390.jpg',
    points: [
      'Pause, exercice suivant et arrêt immédiat en un geste',
      'Signaux sonores doux facultatifs',
      'Échelle de ressenti d’effort de 1 à 10 après chaque séance',
    ],
  },
  {
    id: 'coach',
    label: 'Coach IA & Communauté',
    icon: MessageCircle,
    title: 'Rester soutenue, encadrée et entourée',
    summary:
      'Pose tes questions d’organisation, de recettes ou de motivation à un assistant éducatif encadré, et avance avec des femmes qui partagent le même élan.',
    image: '/src/assets/images/recipe_smoothie_green_1796330987878.jpg',
    points: [
      'Coach IA strictement non médical (15 messages/jour, option vocale coupable)',
      'Groupes thématiques modérés avec charte de bienveillance',
      'Journal personnel privé, exportable en JSON et supprimable à tout moment',
    ],
  },
];

const DIFFICULTIES = [
  {
    title: 'Fatiguée des régimes yoyo',
    body: 'Les règles trop strictes tiennent quelques jours avant d’épuiser la motivation. Ici, aucune interdiction brutale ni chiffre culpabilisant.',
  },
  {
    title: 'Manque de temps et charge mentale',
    body: 'Ne plus savoir quoi cuisiner le soir fait vite dérailler la semaine. Le planificateur, les recettes express et la liste par rayon t’allègent l’esprit.',
  },
  {
    title: 'Programmes déconnectés de ta cuisine',
    body: 'Inutile d’acheter des produits importés introuvables. Nos assiettes valorisent les marchés locaux d’Afrique francophone comme d’Europe.',
  },
  {
    title: 'Besoin de reprendre en douceur',
    body: 'Que tu débutes complètement, reprennes après une pause ou actives le Mode doux, chaque étape s’ajuste à ton énergie réelle.',
  },
];

const LEGAL_FOOTER_LINKS: { id: LegalDocId; label: string }[] = [
  { id: 'mentions', label: 'Mentions légales' },
  { id: 'cgv', label: 'CGV' },
  { id: 'cgu', label: 'CGU' },
  { id: 'confidentialite', label: 'Confidentialité' },
  { id: 'cookies', label: 'Cookies' },
  { id: 'remboursement', label: 'Remboursement' },
  { id: 'abonnements', label: 'Abonnements' },
  { id: 'sante', label: 'Santé & sport' },
];

export const PublicSite: React.FC<PublicSiteProps> = ({
  activePage,
  offers,
  currency,
  marketingConfig,
  onCurrencyChange,
  onNavigatePage,
  onOpenAuth,
  onOpenLegal,
  onTrackEvent,
  isSignedIn = false,
  onEnterApp,
}) => {
  const { resolved, setPreference } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeShowcaseId, setActiveShowcaseId] = useState<string>('alimentation');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [blogCategory, setBlogCategory] = useState<string>('Tous');
  const [selectedArticle, setSelectedArticle] = useState<BlogArticle | null>(null);
  const [copiedArticle, setCopiedArticle] = useState(false);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const [newsletterStatus, setNewsletterStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const visibleOffers = (offers.length > 0 ? offers : DEFAULT_OFFERS).filter((o) => o.active !== false);
  const activeShowcase =
    SHOWCASE_PILLARS.find((item) => item.id === activeShowcaseId) || SHOWCASE_PILLARS[1];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMobileMenuOpen(false);
  }, [activePage]);

  useEffect(() => {
    if (!selectedArticle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedArticle(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedArticle]);

  const handlePrimaryCta = () => {
    if (isSignedIn && onEnterApp) {
      onEnterApp();
    } else {
      onOpenAuth('signin');
    }
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterStatus(null);
    const trimmed = newsletterEmail.trim();
    if (!trimmed) return;
    setNewsletterLoading(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        onTrackEvent?.('Lead', { contentName: 'Newsletter SHAPELIFT', value: 0, currency: 'EUR' });
        void recordPageEvent('newsletter_signup', activePage);
        setNewsletterStatus({
          ok: true,
          text: data.message || 'Merci ! Ton adresse a bien été enregistrée pour nos prochains conseils.',
        });
        setNewsletterEmail('');
      } else {
        setNewsletterStatus({
          ok: false,
          text: data.error || 'Adresse e-mail invalide ou inscription impossible pour le moment.',
        });
      }
    } catch {
      setNewsletterStatus({
        ok: false,
        text: 'Impossible de joindre le serveur pour le moment. Réessaie dans un instant.',
      });
    } finally {
      setNewsletterLoading(false);
    }
  };

  const handleCopyArticleLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedArticle(true);
      window.setTimeout(() => setCopiedArticle(false), 2000);
    } catch {
      setCopiedArticle(false);
    }
  };

  const renderCurrencyToggle = () => (
    <div
      className="inline-flex rounded-xl bg-[#E4F0E4] dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/12"
      role="group"
      aria-label="Choisir la devise"
    >
      {(['EUR', 'XOF'] as CurrencyCode[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onCurrencyChange(code)}
          className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            currency === code
              ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
              : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:text-[#07452C]'
          }`}
        >
          {code === 'EUR' ? 'EUR (€)' : 'FCFA (XOF)'}
        </button>
      ))}
    </div>
  );

  const renderOfferCards = (compact = false) => (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
      {visibleOffers.map((offer) => {
        const suffix = offer.billingType === 'monthly' ? ' / mois' : '';
        const list = compact ? offer.features.slice(0, 5) : offer.features;
        return (
          <article
            key={offer.id}
            className={`rounded-3xl p-6 flex flex-col justify-between border transition-shadow ${
              offer.highlighted
                ? 'bg-[#071A12] text-[#FBFCF6] border-[#5ECE98]/35 shadow-xl'
                : 'bg-white dark:bg-[#0C291C] text-[#07452C] dark:text-[#F4F7F2] border-[#07452C]/12 dark:border-[#E4F0E4]/12'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold tracking-tight">
                  {offer.name}
                </h3>
                {offer.highlighted && (
                  <span className="text-xs font-semibold text-[#5ECE98]">Recommandée</span>
                )}
              </div>
              <p
                className={`mt-2 text-xs leading-relaxed ${
                  offer.highlighted ? 'text-[#E4F0E4]/85' : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
                }`}
              >
                {offer.tagline}
              </p>

              <div className="mt-5 pb-5 border-b border-current/12">
                <div className="text-3xl font-semibold tracking-tight tabular-nums">
                  {formatPrice(offer.priceEur, offer.priceXof, currency, suffix)}
                </div>
                <p
                  className={`mt-1 text-xs ${
                    offer.highlighted ? 'text-[#E4F0E4]/80' : 'text-[#07452C]/65 dark:text-[#E4F0E4]/65'
                  }`}
                >
                  {offer.durationLabel}
                </p>
              </div>

              <ul className="mt-5 space-y-2.5 text-xs leading-relaxed">
                {list.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        offer.highlighted ? 'text-[#E8774E]' : 'text-[#1B6849] dark:text-[#E8774E]'
                      }`}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 space-y-2.5">
              {isSignedIn &&
              currency === 'XOF' &&
              isSafeSaspayUrl(offer.saspayPaymentUrl) &&
              offer.saspayPaymentUrl ? (
                <a
                  href={offer.saspayPaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full min-h-[46px] rounded-full px-4 py-2.5 text-sm font-semibold inline-flex items-center justify-center text-center transition-opacity hover:opacity-95 ${
                    offer.highlighted
                      ? 'bg-[#5ECE98] text-[#071A12]'
                      : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] dark:text-[#071A12]'
                  }`}
                >
                  Payer {offer.name} en FCFA (SasPay)
                </a>
              ) : isSignedIn && isSafeWhopUrl(offer.whopCheckoutUrl) && offer.whopCheckoutUrl ? (
                <a
                  href={offer.whopCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full min-h-[46px] rounded-full px-4 py-2.5 text-sm font-semibold inline-flex items-center justify-center text-center transition-opacity hover:opacity-95 ${
                    offer.highlighted
                      ? 'bg-[#5ECE98] text-[#071A12]'
                      : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] dark:text-[#071A12]'
                  }`}
                >
                  Payer {offer.name} avec Whop
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup', offer.name)}
                  className={`w-full min-h-[46px] rounded-full px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-95 ${
                    offer.highlighted
                      ? 'bg-[#5ECE98] text-[#071A12]'
                      : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] dark:text-[#071A12]'
                  }`}
                >
                  Choisir {offer.name}
                </button>
              )}
              <p
                className={`text-[11px] leading-snug ${
                  offer.highlighted ? 'text-[#E4F0E4]/75' : 'text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                }`}
              >
                {currency === 'XOF'
                  ? isSafeSaspayUrl(offer.saspayPaymentUrl)
                    ? 'Paiement sécurisé FCFA via SasPay (Mobile Money & carte) · Activation par compte ou code.'
                    : 'Paiement FCFA via SasPay (Mobile Money & carte) ou EUR via Whop depuis ton espace.'
                  : isSafeWhopUrl(offer.whopCheckoutUrl) || offer.whopPlanId
                    ? 'Paiement sécurisé via Whop (EUR) ou SasPay (FCFA) · Activation par compte ou code.'
                    : offer.accessConditions}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );

  const renderNewsletterSection = () => (
    <section className="rounded-3xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-7 sm:p-10">
      <div className="max-w-2xl mx-auto text-center space-y-4">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          Recevoir nos idées de recettes et repères hebdomadaires
        </h2>
        <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
          Une lettre calme et pratique, sans spam ni promesse irréaliste. Désinscription possible à tout moment.
        </p>
        <form onSubmit={handleNewsletterSubmit} className="mt-4 flex flex-col sm:flex-row gap-3 max-w-lg mx-auto">
          <div className="relative flex-1">
            <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#07452C]/50 dark:text-[#E4F0E4]/50" />
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="ton.email@exemple.fr"
              aria-label="Adresse e-mail pour la newsletter"
              className="w-full min-h-[48px] rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
            />
          </div>
          <button
            type="submit"
            disabled={newsletterLoading}
            className="min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-sm font-medium whitespace-nowrap hover:opacity-95 disabled:opacity-60"
          >
            {newsletterLoading ? 'Envoi…' : 'M’inscrire'}
          </button>
        </form>
        {newsletterStatus && (
          <p
            role={newsletterStatus.ok ? 'status' : 'alert'}
            className={`text-xs font-medium ${
              newsletterStatus.ok ? 'text-[#1B6849] dark:text-[#A9DFBF]' : 'text-[#B3431D] dark:text-[#FFB79D]'
            }`}
          >
            {newsletterStatus.text}
          </p>
        )}
      </div>
    </section>
  );

  const blogCategories = ['Tous', ...Array.from(new Set(BLOG_ARTICLES.map((a) => a.category)))];
  const filteredArticles =
    blogCategory === 'Tous' ? BLOG_ARTICLES : BLOG_ARTICLES.filter((a) => a.category === blogCategory);

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col">
      {/* Strict 3-zone sticky header (deep obsidian anchor matching editorial hero) */}
      <header className="sticky top-0 z-40 bg-[#071A12]/95 backdrop-blur-md border-b border-white/10 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigatePage('accueil')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <span className="h-9 w-9 rounded-full bg-[#5ECE98] text-[#071A12] font-display font-extrabold text-sm flex items-center justify-center">
              S
            </span>
            <span className="font-display font-bold tracking-[0.14em] text-sm text-white">
              SHAPE<span className="text-[#E8774E]">LIFT</span>
            </span>
          </button>

          {/* Zone 2: 5 single-line links (desktop) */}
          <nav aria-label="Navigation principale" className="hidden lg:flex items-center gap-7">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigatePage(link.id)}
                className={`text-sm whitespace-nowrap transition-colors ${
                  activePage === link.id
                    ? 'font-semibold text-[#5ECE98]'
                    : 'text-[#DCEAE2]/85 hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary CTA (desktop) / hamburger + CTA (mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="min-h-[40px] rounded-full bg-[#5ECE98] text-[#071A12] px-5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap hover:bg-[#70D9A6] transition-colors"
            >
              {isSignedIn ? 'Ouvrir mon jardin' : 'Mon espace'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-full border border-white/15 text-white flex items-center justify-center hover:bg-white/10"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#071A12] px-4 py-4 space-y-1 text-white">
            <button
              type="button"
              onClick={() => onNavigatePage('accueil')}
              className={`w-full text-left px-3 py-3 rounded-xl text-sm ${
                activePage === 'accueil'
                  ? 'bg-white/10 text-[#5ECE98] font-semibold'
                  : 'text-[#DCEAE2]'
              }`}
            >
              Accueil
            </button>
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => onNavigatePage(link.id)}
                className={`w-full text-left px-3 py-3 rounded-xl text-sm ${
                  activePage === link.id
                    ? 'bg-white/10 text-[#5ECE98] font-semibold'
                    : 'text-[#DCEAE2]'
                }`}
              >
                {link.label}
              </button>
            ))}
            <div className="pt-3 mt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] rounded-xl border border-white/15 px-3 text-xs font-medium text-[#DCEAE2] hover:bg-white/10"
              >
                {resolved === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{resolved === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}</span>
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ================= EBOOK SALES PAGE ================= */}
        {activePage === 'ebook' && (
          <EbookSalesPage
            marketingConfig={marketingConfig || DEFAULT_MARKETING_CONFIG}
            currency={currency}
            onCurrencyChange={onCurrencyChange}
            onNavigatePage={onNavigatePage}
            onOpenAuth={onOpenAuth}
            onOpenLegal={onOpenLegal}
            onTrackEvent={(name, params) => onTrackEvent?.(name, params)}
            isSignedIn={isSignedIn}
            onEnterApp={onEnterApp}
          />
        )}

        {/* ================= ACCUEIL ================= */}
        {activePage === 'accueil' && (
          <div className="space-y-20 sm:space-y-24 pb-20">
            {/* Full-bleed dark forest editorial hero */}
            <section className="relative overflow-hidden bg-[#071A12] text-[#F4F7F2]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-28 -right-24 h-[460px] w-[540px] rounded-full bg-[radial-gradient(circle,rgba(94,206,152,0.22)_0%,rgba(228,240,228,0.09)_46%,transparent_72%)] blur-2xl"
              />
              <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20 min-h-[calc(100vh-4rem)] flex items-center">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center w-full">
                  <div className="lg:col-span-6 space-y-6">
                    <p className="text-xs sm:text-sm font-medium text-[#5ECE98]">
                      Programme 12 semaines · Afrique francophone & Europe
                    </p>
                    <h1 className="font-display text-[2.25rem] sm:text-5xl lg:text-[3.5rem] font-extrabold leading-[1.08] tracking-[-0.025em] text-white">
                      Tu n’as pas besoin d’un nouveau régime. Tu as besoin d’une{' '}
                      <span className="relative inline-block text-[#5ECE98]">
                        méthode
                        <svg
                          viewBox="0 0 240 16"
                          fill="none"
                          aria-hidden="true"
                          className="absolute -bottom-1.5 left-0 w-full h-3 text-[#E8774E]"
                          preserveAspectRatio="none"
                        >
                          <path
                            d="M3 11.5C62 3.5 168 3 237 10.5"
                            stroke="currentColor"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>{' '}
                      qui t’accompagne.
                    </h1>
                    <p className="text-base sm:text-lg text-[#D2E2DA] leading-relaxed max-w-xl">
                      Alimentation, activité physique, organisation et motivation : découvre un programme progressif pour construire des habitudes plus saines à ton rythme, sans culpabilité.
                    </p>
                    <div className="flex flex-wrap items-center gap-3.5 pt-2">
                      <button
                        type="button"
                        onClick={() => onNavigatePage('ebook')}
                        className="min-h-[50px] rounded-full bg-[#5ECE98] text-[#071A12] px-7 py-3.5 text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#70D9A6] transition-colors whitespace-nowrap"
                      >
                        <span>Voir l’ebook 30 jours · 7 €</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigatePage('application')}
                        className="min-h-[50px] rounded-full border border-white/22 bg-white/[0.03] text-white px-7 py-3.5 text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
                      >
                        Découvrir l’application
                      </button>
                    </div>
                    <p className="text-xs text-[#A8C0B4]">
                      Plateforme éducative réservée aux adultes (18+) · Ne remplace pas un suivi médical.
                    </p>
                  </div>

                  <div className="lg:col-span-6 lg:pl-4">
                    <div className="relative rounded-[2rem] overflow-hidden aspect-[4/5] max-h-[580px] w-full bg-[#0D2B1F] shadow-2xl">
                      <img
                        src="/src/assets/images/program_forme_30_1796327931193.jpg"
                        alt="Espace lumineux et apaisant avec tapis de sport pour la remise en forme à la maison"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-[#071A12]/70 via-transparent to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-5 left-5 right-5 sm:right-auto sm:min-w-[240px] rounded-2xl bg-[#0A2017]/95 backdrop-blur-md border border-white/12 px-5 py-4 text-white shadow-xl">
                        <p className="text-xs font-medium text-[#A8C0B4]">Ma progression</p>
                        <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                          <span className="font-display text-2xl font-bold text-[#5ECE98]">12</span>
                          <span className="text-xs text-[#D6E8DE]">semaines · À ton rythme</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Difficulties addressed */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Pensé pour la vraie vie, pas pour un emploi du temps parfait
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                  SHAPELIFT répond aux quatre freins qui font habituellement abandonner les programmes classiques.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {DIFFICULTIES.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-6 space-y-2"
                  >
                    <h3 className="text-base font-semibold">{item.title}</h3>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 8 Pillars */}
            <section className="bg-[#E4F0E4]/55 dark:bg-[#0C291C]/55 py-16 sm:py-20">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="max-w-2xl">
                    <p className="text-xs font-semibold text-[#1B6849] dark:text-[#5ECE98]">
                      La méthode SHAPELIFT
                    </p>
                    <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">
                      8 piliers complémentaires pour avancer sereinement
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('methode')}
                    className="text-sm font-medium text-[#07452C] dark:text-[#E8774E] inline-flex items-center gap-1.5 hover:underline whitespace-nowrap"
                  >
                    <span>Explorer la méthode</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {EIGHT_PILLARS.map((pillar) => (
                    <div
                      key={pillar.number}
                      className="rounded-3xl bg-[#FBFCF6] dark:bg-[#061810]/85 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-6 space-y-2.5"
                    >
                      <span className="text-xs font-semibold tabular-nums text-[#E8774E]">
                        {pillar.number}
                      </span>
                      <h3 className="text-base font-semibold">{pillar.title}</h3>
                      <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                        {pillar.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 3 Phases */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  Un parcours structuré en 3 phases sur 12 semaines
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                  Chaque mois poursuit un cap simple, avec des actions concrètes et un bilan bienveillant.
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {THREE_PHASES.map((phase) => (
                  <div
                    key={phase.phase}
                    className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-7 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      Phase {phase.phase} · {phase.weeksLabel}
                    </p>
                    <h3 className="text-xl font-semibold">{phase.title}</h3>
                    <p className="text-sm font-medium text-[#07452C]/90 dark:text-[#E4F0E4]/95">
                      {phase.objective}
                    </p>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75 leading-relaxed">
                      {phase.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Full-bleed Deep Emerald App Showcase Band (high-contrast ivory/mint on #053D25) */}
            <section className="bg-[#053D25] text-[#F4F7F2] py-16 sm:py-24">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                  <div className="lg:col-span-6 space-y-7">
                    <div className="space-y-3">
                      <p className="text-xs sm:text-sm font-medium text-[#5ECE98]">
                        L’application · Installable & utilisable hors ligne
                      </p>
                      <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                        Tout ton écosystème dans une seule application
                      </h2>
                      <p className="text-sm sm:text-base text-[#D6E8DE] leading-relaxed max-w-xl">
                        Un tableau de bord clair, sans surcharge. Tu vois ce qui compte aujourd’hui, tu coches ce que tu as fait, tu photographies tes repas si tu le souhaites, et tu avances.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {SHOWCASE_PILLARS.map((pillar) => {
                        const Icon = pillar.icon;
                        const isActive = pillar.id === activeShowcase.id;
                        return (
                          <button
                            key={pillar.id}
                            type="button"
                            onClick={() => setActiveShowcaseId(pillar.id)}
                            aria-pressed={isActive}
                            className={`rounded-2xl p-5 text-left transition-colors border space-y-2.5 ${
                              isActive
                                ? 'bg-white/[0.11] border-[#5ECE98]/60'
                                : 'bg-white/[0.05] border-white/10 hover:bg-white/[0.09]'
                            }`}
                          >
                            <Icon className="w-5 h-5 text-[#E8774E]" />
                            <h3 className="text-base font-semibold text-white">{pillar.title}</h3>
                            <p className="text-xs sm:text-sm text-[#CFE3D8] leading-relaxed">
                              {pillar.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => onNavigatePage('application')}
                        className="min-h-[50px] rounded-full bg-[#E8774E] text-[#071A12] px-7 py-3.5 text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#F08862] transition-colors"
                      >
                        <span>Voir l’application en détail</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="relative rounded-[2rem] overflow-hidden aspect-[4/3] sm:aspect-[5/4] bg-[#042A19] shadow-2xl">
                      <img
                        src={activeShowcase.image}
                        alt={activeShowcase.imageAlt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-[#041F13]/65 via-transparent to-transparent"
                        aria-hidden="true"
                      />
                      <div className="absolute bottom-5 left-5 right-5 sm:right-auto sm:max-w-xs rounded-2xl bg-[#0A1F17]/95 backdrop-blur-md border border-white/12 p-5 text-white shadow-xl space-y-1">
                        <p className="text-xs font-medium text-[#A8C0B4]">
                          {activeShowcase.cardKicker}
                        </p>
                        <p className="font-display text-base font-semibold text-white leading-snug">
                          {activeShowcase.cardTitle}
                        </p>
                        <p className="text-xs text-[#CFE3D8] pt-0.5">{activeShowcase.cardMeta}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Offers */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                    Des formules claires, adaptées à ton niveau d’accompagnement
                  </h2>
                  <p className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                    Tarifs affichés en Euros ou en Francs CFA. Activation sécurisée après paiement confirmé.
                  </p>
                </div>
                {renderCurrencyToggle()}
              </div>

              {renderOfferCards(true)}

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => onNavigatePage('programmes')}
                  className="text-sm font-medium text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1.5 hover:underline"
                >
                  <span>Comparer toutes les fonctionnalités</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>

            {/* Honest verified-only testimonials block (Part 5.8 — ZERO fake reviews) */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-8 sm:p-10 text-center space-y-4">
                <div className="h-11 w-11 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 text-[#07452C] dark:text-[#E8774E] flex items-center justify-center mx-auto">
                  <HeartHandshake className="w-5 h-5" />
                </div>
                <h2 className="text-2xl font-semibold tracking-tight">
                  Des retours d’expérience uniquement authentiques
                </h2>
                <p className="text-sm sm:text-base text-[#07452C]/75 dark:text-[#E4F0E4]/80 max-w-2xl mx-auto leading-relaxed">
                  Par respect pour toi, SHAPELIFT ne publie aucun faux avis ni témoignage inventé. Les retours vérifiés et expressément autorisés par les premières participantes seront affichés ici au fil des cohortes.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[44px] rounded-2xl border border-[#07452C]/25 dark:border-[#E4F0E4]/25 px-5 py-2.5 text-sm font-medium hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/25"
                  >
                    Rejoindre les premières participantes
                  </button>
                </div>
              </div>
            </section>

            {/* FAQ */}
            <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-center">
                Questions fréquentes
              </h2>
              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={item.question}
                      className="rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 min-h-[56px]"
                      >
                        <span className="text-sm sm:text-base font-medium">{item.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 text-[#1B6849] dark:text-[#E8774E] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 text-sm text-[#07452C]/78 dark:text-[#E4F0E4]/80 leading-relaxed">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Newsletter */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">{renderNewsletterSection()}</div>

            {/* Final CTA */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
              <p className="text-xs sm:text-sm font-medium text-[#1B6849] dark:text-[#5ECE98]">
                SHAPELIFT — Chaque jour, un pas de plus vers une meilleure version de toi.
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                Prête à cultiver des habitudes qui te ressemblent ?
              </h2>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="min-h-[48px] rounded-full bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] px-7 py-3 text-sm font-semibold hover:opacity-95"
                >
                  Créer mon compte
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('programmes')}
                  className="min-h-[48px] rounded-full border border-[#07452C]/25 dark:border-[#E4F0E4]/25 px-6 py-3 text-sm font-medium hover:bg-[#E4F0E4]/60 dark:hover:bg-[#0C291C]"
                >
                  Comparer les offres
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ================= MÉTHODE ================= */}
        {activePage === 'methode' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-16">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                Philosophie & progression
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Une méthode progressive, éducative et profondément humaine
              </h1>
              <p className="text-base text-[#07452C]/78 dark:text-[#E4F0E4]/80 leading-relaxed">
                SHAPELIFT remplace la restriction temporaire par des repères simples : comprendre son assiette, bouger avec plaisir, organiser ses semaines et respecter son niveau d’énergie.
              </p>
            </div>

            <section className="space-y-6">
              <h2 className="text-2xl font-semibold">Les 8 piliers</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {EIGHT_PILLARS.map((p) => (
                  <div
                    key={p.number}
                    className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-6 space-y-2"
                  >
                    <span className="text-xs font-semibold text-[#E8774E] tabular-nums">{p.number}</span>
                    <h3 className="text-base font-semibold">{p.title}</h3>
                    <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">{p.description}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-6">
              <h2 className="text-2xl font-semibold">Aperçu des 12 semaines (3 phases)</h2>
              <div className="space-y-8">
                {THREE_PHASES.map((phase) => (
                  <div key={phase.phase} className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                        Phase {phase.phase} · {phase.weeksLabel}
                      </p>
                      <h3 className="text-xl font-semibold">{phase.title}</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {TWELVE_WEEKS_PROGRAM.filter((w) => w.phase === phase.phase).map((week) => (
                        <div
                          key={week.week}
                          className="rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-5 space-y-1.5"
                        >
                          <p className="text-xs font-semibold text-[#E8774E]">Semaine {week.week}</p>
                          <h4 className="text-base font-semibold">{week.title}</h4>
                          <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80">
                            {week.objective}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl bg-[#E4F0E4]/65 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-7 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="w-5 h-5 text-[#1B6849] dark:text-[#E8774E]" />
                  <span>Précautions & cadre de santé</span>
                </div>
                <p className="text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                  Plateforme réservée aux adultes (18+). Les contenus sont purement éducatifs et ne constituent pas un acte médical ni diététique. En cas de grossesse, post-partum récent, pathologie chronique, blessure ou antécédents de troubles alimentaires, demande l’avis d’un professionnel de santé avant de commencer.
                </p>
              </div>
              <div className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-7 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Users className="w-5 h-5 text-[#1B6849] dark:text-[#E8774E]" />
                  <span>Transparence sur l’équipe & les intervenants</span>
                </div>
                <p className="text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                  Pour l’offre Premium, les qualifications exactes, diplômes et limites d’intervention des coachs ou diététiciens assignés sont communiqués de manière transparente avant la validation de chaque accompagnement.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* ================= PROGRAMMES ================= */}
        {activePage === 'programmes' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                  Offres & tarifs
                </p>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                  Choisis le niveau d’accompagnement qui te convient
                </h1>
                <p className="text-sm sm:text-base text-[#07452C]/78 dark:text-[#E4F0E4]/80">
                  Commence avec Essentiel sur 30 jours, plonge dans le programme complet Transformation 12 semaines, ou ajoute un suivi individuel avec Premium.
                </p>
              </div>
              {renderCurrencyToggle()}
            </div>

            {renderOfferCards(false)}

            {/* Comparison matrix */}
            <section className="space-y-4">
              <h2 className="text-2xl font-semibold">Comparatif détaillé</h2>
              <div className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-xs uppercase tracking-wider text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                      <th className="py-4 px-5 font-semibold">Fonctionnalité</th>
                      <th className="py-4 px-4 font-semibold">Essentiel</th>
                      <th className="py-4 px-4 font-semibold text-[#1B6849] dark:text-[#E8774E]">Transformation</th>
                      <th className="py-4 px-4 font-semibold">Premium</th>
                      <th className="py-4 px-4 font-semibold">Club</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#07452C]/8 dark:divide-[#E4F0E4]/8 text-sm">
                    {OFFER_COMPARISON_ROWS.map((row) => (
                      <tr key={row.label}>
                        <td className="py-3.5 px-5 font-medium">{row.label}</td>
                        <td className="py-3.5 px-4 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">{row.values.essentiel}</td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-[#07452C] dark:text-[#FBFCF6]">{row.values.transformation}</td>
                        <td className="py-3.5 px-4 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">{row.values.premium}</td>
                        <td className="py-3.5 px-4 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">{row.values.club}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Payment transparency */}
            <section className="rounded-3xl bg-[#E4F0E4]/65 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-7 space-y-2.5">
              <h2 className="text-lg font-semibold">Paiement & activation de ton accès</h2>
              <p className="text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                Les paiements sont traités exclusivement via des prestataires externes sécurisés : <strong>Whop</strong> (EUR / international par carte bancaire) et <strong>SasPay</strong> (FCFA XOF / XAF en Afrique francophone par Mobile Money et carte bancaire). Aucune donnée bancaire n’est stockée dans SHAPELIFT. Après validation du paiement, ton accès est débloqué après vérification serveur (API, webhook signé, attribution sur ton e-mail ou code d’accès unique).
              </p>
            </section>
          </div>
        )}

        {/* ================= APPLICATION ================= */}
        {activePage === 'application' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                L’application SHAPELIFT — Mon Jardin
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Un compagnon calme, rapide et pensé pour ton téléphone
              </h1>
              <p className="text-base text-[#07452C]/78 dark:text-[#E4F0E4]/80 leading-relaxed">
                Conçue comme une PWA installable sans passer par un store, l’application conserve tes recettes, ton menu et ta liste de courses même hors ligne, puis synchronise tes avancées dès le retour du réseau.
              </p>
            </div>

            <div className="space-y-8">
              {APP_MODULES_PREVIEW.map((mod, idx) => (
                <div
                  key={mod.id}
                  className="rounded-3xl overflow-hidden bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 grid grid-cols-1 lg:grid-cols-12"
                >
                  <div
                    className={`lg:col-span-5 aspect-[16/11] lg:aspect-auto ${
                      idx % 2 === 1 ? 'lg:order-2' : ''
                    }`}
                  >
                    <img src={mod.image} alt={mod.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#E8774E]">
                      {mod.label}
                    </p>
                    <h2 className="text-2xl font-semibold">{mod.title}</h2>
                    <p className="text-sm text-[#07452C]/78 dark:text-[#E4F0E4]/80 leading-relaxed">
                      {mod.summary}
                    </p>
                    <ul className="space-y-2 text-sm">
                      {mod.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0 mt-1" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= BLOG ================= */}
        {activePage === 'blog' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                Le journal éditorial
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Conseils pratiques pour ton quotidien
              </h1>
              <p className="text-sm sm:text-base text-[#07452C]/78 dark:text-[#E4F0E4]/80">
                Des articles clairs sur l’alimentation équilibrée, la cuisine africaine et européenne, le mouvement et l’organisation.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {blogCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBlogCategory(cat)}
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-medium transition-colors ${
                    blogCategory === cat
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                      : 'bg-[#E4F0E4]/70 dark:bg-[#0C291C] text-[#07452C]/80 dark:text-[#E4F0E4]/80'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredArticles.map((art) => (
                <article
                  key={art.id}
                  className="rounded-3xl overflow-hidden bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-col"
                >
                  <div className="aspect-[16/10] bg-[#E4F0E4] dark:bg-[#061810] overflow-hidden">
                    <img src={art.image} alt={art.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs text-[#1B6849] dark:text-[#E8774E] font-medium">
                        {art.category} · {art.readTime}
                      </p>
                      <h2 className="text-lg font-semibold leading-snug">{art.title}</h2>
                      <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                        {art.excerpt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedArticle(art)}
                      className="text-sm font-medium text-[#07452C] dark:text-[#E8774E] inline-flex items-center gap-1.5 hover:underline self-start"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Lire l’article</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {renderNewsletterSection()}
          </div>
        )}

        {/* ================= COMMUNAUTÉ ================= */}
        {activePage === 'communaute' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#E8774E]">
                Avancer entourée
              </p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Une communauté privée, bienveillante et modérée
              </h1>
              <p className="text-base text-[#07452C]/78 dark:text-[#E4F0E4]/80 leading-relaxed">
                Parce que la régularité est plus douce à plusieurs, les membres Transformation, Club et Premium échangent dans des espaces dédiés, sans jugement ni publicité.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {COMMUNITY_GROUPS.map((grp) => (
                <div
                  key={grp.id}
                  className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-6 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">{grp.name}</h2>
                    {grp.premiumOnly && (
                      <span className="text-xs font-medium text-[#E8774E]">Premium</span>
                    )}
                  </div>
                  <p className="text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                    {grp.description}
                  </p>
                </div>
              ))}
            </div>

            <section className="rounded-3xl bg-[#E4F0E4]/65 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-7 sm:p-9 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#1B6849] dark:text-[#E8774E]" />
                <h2 className="text-xl font-semibold">Notre charte communautaire</h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#07452C]/85 dark:text-[#E4F0E4]/85">
                {COMMUNITY_CHARTER.map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => onNavigatePage('programmes')}
                  className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-2.5 text-sm font-medium hover:opacity-95"
                >
                  Rejoindre la communauté
                </button>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-white/60 dark:bg-[#04110B] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="h-8 w-8 rounded-full bg-[#5ECE98] text-[#071A12] font-display font-extrabold text-xs flex items-center justify-center">
                  S
                </span>
                <span className="font-display font-bold tracking-[0.14em] text-sm">
                  SHAPE<span className="text-[#E8774E]">LIFT</span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75 max-w-sm leading-relaxed">
                Plateforme éducative de remise en forme, nutrition apaisée et habitudes durables. Réservée aux adultes (18+).
              </p>
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Contact :{' '}
                <a href="mailto:contact.shapelift@gmail.com" className="underline underline-offset-2">
                  contact.shapelift@gmail.com
                </a>
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Navigation
              </h3>
              <ul className="space-y-2 text-sm">
                <li>
                  <button type="button" onClick={() => onNavigatePage('accueil')} className="hover:underline">
                    Accueil
                  </button>
                </li>
                {NAV_LINKS.map((l) => (
                  <li key={l.id}>
                    <button type="button" onClick={() => onNavigatePage(l.id)} className="hover:underline">
                      {l.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => onNavigatePage('communaute')} className="hover:underline">
                    Communauté
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Informations légales
              </h3>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">
                {LEGAL_FOOTER_LINKS.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onOpenLegal(doc.id)}
                    className="hover:underline underline-offset-2"
                  >
                    {doc.label}
                  </button>
                ))}
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <PWAInstallButton />
                <button
                  type="button"
                  onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}
                  className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
                >
                  {resolved === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{resolved === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-xs text-[#07452C]/60 dark:text-[#E4F0E4]/60 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} SHAPELIFT. Tous droits réservés.</span>
            <span>Contenu éducatif de bien-être · Ne remplace pas un avis médical.</span>
          </div>
        </div>
      </footer>

      {/* Blog Article Reader Modal */}
      {selectedArticle && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedArticle(null);
          }}
        >
          <article className="w-full max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] text-[#07452C] dark:text-[#F4F7F2] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 overflow-hidden flex flex-col shadow-2xl">
            <div className="relative h-52 sm:h-60 shrink-0">
              <img
                src={selectedArticle.image}
                alt={selectedArticle.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Fermer l’article"
                className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-xl bg-black/50 text-white backdrop-blur-md flex items-center justify-center hover:bg-black/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                  {selectedArticle.category} · {selectedArticle.dateLabel} · {selectedArticle.readTime}
                </p>
                <h2 id="article-modal-title" className="text-2xl font-semibold leading-tight">
                  {selectedArticle.title}
                </h2>
                <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                  Par {selectedArticle.author}
                </p>
              </div>
              <div className="space-y-4 text-sm sm:text-base leading-relaxed text-[#07452C]/88 dark:text-[#E4F0E4]/88">
                {selectedArticle.paragraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              <div className="pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => void handleCopyArticleLink()}
                  className="inline-flex items-center gap-2 min-h-[40px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-xs font-medium hover:bg-[#E4F0E4]/50 dark:hover:bg-[#061810]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedArticle ? 'Lien copié !' : 'Copier le lien'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedArticle(null);
                    onNavigatePage('programmes');
                  }}
                  className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium"
                >
                  Découvrir les offres
                </button>
              </div>
            </div>
          </article>
        </div>
      )}
    </div>
  );
};
