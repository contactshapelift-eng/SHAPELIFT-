import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  CreditCard,
  Download,
  Dumbbell,
  Eye,
  FileText,
  ListChecks,
  ShieldCheck,
  Smartphone,
  Users,
  Utensils,
} from 'lucide-react';
import {
  DEFAULT_EBOOK_CHECKOUT_URL,
  resolveSafeEbookCheckoutUrl,
} from '../lib/pixels';
import { recordPageEvent } from '../lib/firestoreService';
import { CurrencyCode, LegalDocId, MarketingPixelConfig, PublicPageId } from '../types/app';

const CHARIOW_PRODUCT_PREVIEW_URL = 'https://obndryrd.mychariow.shop/prd_gckqseap';
const EBOOK_COVER_IMAGE = '/assets/aistudio/Image_ChatGPT_22_d_c._2026__21_20_11_b264c31c.png';
const EBOOK_BANNER_IMAGE = '/assets/aistudio/Image_ChatGPT_22_d_c._2026__21_20_47_ddc95b7c.png';

interface EbookSalesPageProps {
  marketingConfig: MarketingPixelConfig;
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  onNavigatePage: (p: PublicPageId) => void;
  onOpenAuth: (action: 'signin' | 'signup', offerName?: string) => void;
  onOpenLegal: (doc: LegalDocId) => void;
  onTrackEvent: (
    eventName: 'ViewContent' | 'InitiateCheckout' | 'Lead',
    params?: { contentName?: string; value?: number; currency?: string }
  ) => void;
  isSignedIn?: boolean;
  onEnterApp?: () => void;
}

const KEY_FACTS = [
  { value: '149+', label: 'Clientes ont déjà rejoint le programme', icon: Users },
  { value: '31 pages', label: 'Guide PDF clair, lisible sur téléphone', icon: FileText },
  { value: '14 recettes', label: 'Ingrédients simples (Afrique & Europe)', icon: Utensils },
  { value: '30 jours', label: 'Planning progressif sans matériel', icon: Calendar },
];

const FOR_YOU_POINTS = [
  'Tu veux mieux manger sans compter chaque calorie ni supprimer tes aliments préférés.',
  'Tu veux bouger davantage, chez toi, sans équipement spécialisé.',
  'Tu as besoin d’un cadre simple et clair pour rester régulière jour après jour.',
  'Tu cuisines avec des produits faciles à trouver : riz, haricots, œufs, poisson, patate douce, manioc et légumes de saison.',
];

const PRACTICAL_OUTCOMES = [
  {
    title: 'Mieux organiser tes repas',
    text: 'Des idées de recettes équilibrées, rapides et adaptées au marché local.',
    icon: Utensils,
  },
  {
    title: 'Savoir quoi préparer à l’avance',
    text: 'Des menus types et des listes de courses pour alléger ta charge mentale.',
    icon: ListChecks,
  },
  {
    title: 'Bouger progressivement chez toi',
    text: 'Des séances accessibles aux débutantes, réalisables dans un petit espace.',
    icon: Dumbbell,
  },
  {
    title: 'Garder le cap sur la durée',
    text: 'Un suivi quotidien, des bilans chaque semaine et des pistes après les 30 jours.',
    icon: Calendar,
  },
];

const DELIVERABLES = [
  {
    num: '01',
    title: 'Un guide alimentaire équilibré avec 14 recettes simples',
    body: 'Des recettes accessibles préparées avec des aliments courants comme le riz, les haricots, les œufs, le poisson, la patate douce, le manioc et les légumes de saison.',
  },
  {
    num: '02',
    title: 'Des menus types et des listes de courses',
    body: 'Pour organiser tes repas à l’avance, mieux maîtriser ton budget et ne plus manquer d’idées au moment de cuisiner.',
  },
  {
    num: '03',
    title: 'Un planning de mouvement sur 30 jours',
    body: 'Des séances progressives pensées pour les débutantes, avec des variantes faciles réalisables chez toi sans matériel.',
  },
  {
    num: '04',
    title: 'Un tableau de suivi quotidien et des bilans chaque semaine',
    body: 'Pour noter tes habitudes, reconnaître tes efforts réguliers et ajuster ta semaine sans rechercher la perfection.',
  },
  {
    num: '05',
    title: 'Des conseils pratiques pour continuer après les 30 jours',
    body: 'Des repères concrets pour entretenir durablement les habitudes mises en place bien au-delà du dernier jour du guide.',
  },
];

const PURCHASE_STEPS = [
  {
    step: '1',
    title: 'Clique sur Télécharger maintenant',
    text: 'Tu accèdes directement à la page de paiement sécurisée Chariow de SHAPELIFT.',
    icon: ArrowRight,
  },
  {
    step: '2',
    title: 'Choisis ton moyen de paiement',
    text: 'Règle en quelques secondes par carte bancaire ou Mobile Money selon ton pays.',
    icon: CreditCard,
  },
  {
    step: '3',
    title: 'Télécharge ton guide PDF (31 pages)',
    text: 'Accès immédiat par lien de téléchargement après confirmation du paiement.',
    icon: Download,
  },
];

const CONCRETE_TOOLS = [
  '14 recettes détaillées et économiques',
  'Exemples de menus de la semaine',
  'Listes de courses prêtes à adapter',
  'Planning d’activité physique progressif',
  'Tableau de suivi quotidien',
  'Bilans hebdomadaires guidés',
];

const EBOOK_FAQS = [
  {
    q: 'Puis-je voir un aperçu du guide avant d’acheter ?',
    a: 'Oui. Sur la boutique Chariow, tu peux prévisualiser gratuitement les premières pages du PDF (31 pages au total) avant de finaliser ton achat.',
  },
  {
    q: 'Est-ce un régime ?',
    a: 'Non. Le programme propose des repères simples pour organiser des repas équilibrés, sans aliment systématiquement interdit ni comptage de calories.',
  },
  {
    q: 'Vais-je perdre du poids ?',
    a: 'Les résultats varient selon les personnes. Le programme travaille sur des habitudes durables (alimentation, mouvement, sommeil) et ne garantit aucun résultat chiffré précis.',
  },
  {
    q: 'Faut-il du matériel ?',
    a: 'Non. Une chaise, un mur et un peu d’espace suffisent. Une bouteille d’eau et un tapis sont un plus, pas une obligation.',
  },
  {
    q: 'Les recettes sont-elles faciles à trouver et adaptées à mon budget ?',
    a: 'Oui. Les ingrédients sont courants en Afrique de l’Ouest comme en Europe (riz, haricots, œufs, poisson, patate douce, manioc, légumes de saison), et chaque recette s’adapte à ton budget et à ton marché.',
  },
  {
    q: 'Je suis débutante, est-ce adapté ?',
    a: 'Oui. La première semaine est très douce, et chaque séance peut être raccourcie selon ton énergie du jour.',
  },
  {
    q: 'Comment vais-je recevoir mon programme ?',
    a: 'Par lien de téléchargement immédiat (PDF de 31 pages, 284 Ko) dès confirmation de ton paiement sécurisé sur Chariow.',
  },
  {
    q: 'Puis-je suivre le programme si j’ai un problème de santé ?',
    a: 'Demande d’abord conseil à ton médecin ou professionnel de santé, notamment en cas de grossesse, de post-partum, de maladie chronique, de blessure ou d’antécédents de troubles alimentaires.',
  },
];

export const EbookSalesPage: React.FC<EbookSalesPageProps> = ({
  marketingConfig,
  currency,
  onCurrencyChange,
  onNavigatePage,
  onOpenAuth,
  onOpenLegal,
  onTrackEvent,
  isSignedIn = false,
  onEnterApp,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [coverImgFailed, setCoverImgFailed] = useState(false);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [bowlImgFailed, setBowlImgFailed] = useState(false);
  const [routineImgFailed, setRoutineImgFailed] = useState(false);

  const checkoutUrl = resolveSafeEbookCheckoutUrl(
    marketingConfig.ebookCheckoutUrl || DEFAULT_EBOOK_CHECKOUT_URL
  );
  const priceEur =
    typeof marketingConfig.ebookPriceEur === 'number' && marketingConfig.ebookPriceEur > 0
      ? marketingConfig.ebookPriceEur
      : 7;
  const priceXof =
    typeof marketingConfig.ebookPriceXof === 'number' && marketingConfig.ebookPriceXof > 0
      ? Math.round(marketingConfig.ebookPriceXof)
      : 4600;

  const displayPrice =
    currency === 'XOF'
      ? `≈ ${priceXof.toLocaleString('fr-FR')} FCFA`
      : `${priceEur} €`;
  const secondaryPrice =
    currency === 'XOF'
      ? `${priceEur} € sur Chariow`
      : `≈ ${priceXof.toLocaleString('fr-FR')} FCFA`;

  useEffect(() => {
    onTrackEvent('ViewContent', {
      contentName: 'SHAPELIFT — Objectif Forme 30 Jours (Ebook)',
      value: priceEur,
      currency: 'EUR',
    });
  }, [onTrackEvent, priceEur]);

  const handleCheckoutClick = () => {
    onTrackEvent('InitiateCheckout', {
      contentName: 'SHAPELIFT — Objectif Forme 30 Jours (Ebook)',
      value: priceEur,
      currency: 'EUR',
    });
    void recordPageEvent('ebook_cta_click', 'ebook');
  };

  const handlePreviewClick = () => {
    onTrackEvent('ViewContent', {
      contentName: 'SHAPELIFT — Aperçu gratuit Ebook Chariow',
      value: 0,
      currency: 'EUR',
    });
  };

  const handleAppDiscoveryClick = () => {
    onTrackEvent('Lead', {
      contentName: 'SHAPELIFT — Découverte Application',
      value: 0,
      currency: 'EUR',
    });
    void recordPageEvent('ebook_app_click', 'ebook');
    if (isSignedIn && onEnterApp) {
      onEnterApp();
    } else {
      onNavigatePage('application');
    }
  };

  return (
    <div className="bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] pb-24 lg:pb-0">
      {/* 1. HERO — Conversion Split Featuring the Real 3D Ebook Cover */}
      <section className="relative overflow-hidden bg-[#071A12] text-[#F4F7F2]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-[520px] w-[580px] rounded-full bg-[radial-gradient(circle,rgba(94,206,152,0.24)_0%,rgba(228,240,228,0.08)_46%,transparent_72%)] blur-2xl"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs sm:text-sm font-medium text-[#5ECE98] tabular-nums">
                149+ clientes · Guide PDF 31 pages · Accès immédiat
              </p>

              <h1 className="font-display text-[2.1rem] sm:text-5xl lg:text-[3.3rem] font-extrabold leading-[1.08] tracking-[-0.025em] text-white">
                Assez des régimes frustrants ? Passe à un plan{' '}
                <span className="relative inline-block text-[#5ECE98]">
                  simple et durable
                  <svg
                    viewBox="0 0 260 16"
                    fill="none"
                    aria-hidden="true"
                    className="absolute -bottom-1.5 left-0 w-full h-3 text-[#E8774E]"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M3 11.5C70 3.5 186 3 257 10.5"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>{' '}
                sur 30 jours.
              </h1>

              <p className="text-base sm:text-lg text-[#D2E2DA] leading-relaxed max-w-xl">
                Des repas accessibles avec des produits faciles à trouver, des séances progressives chez toi sans matériel et un tableau de suivi bienveillant pour rester régulière à ton rythme.
              </p>

              {/* Price Anchor directly from Chariow */}
              <div className="flex flex-wrap items-baseline gap-3 pt-1 tabular-nums">
                <span className="font-display text-4xl font-extrabold text-[#5ECE98]">
                  {displayPrice}
                </span>
                <span className="text-sm text-[#A8C0B4] line-through">33,62 $US</span>
                <span className="text-xs font-semibold text-[#E8774E]">
                  Offre de lancement · -78 %
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="min-h-[54px] rounded-full bg-[#E8774E] text-white px-7 py-3.5 text-sm sm:text-base font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap shadow-lg"
                >
                  <span>Télécharger maintenant · {priceEur} €</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
                <a
                  href={CHARIOW_PRODUCT_PREVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handlePreviewClick}
                  className="min-h-[54px] rounded-full border border-white/25 bg-white/[0.04] text-white px-6 py-3.5 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 shrink-0 text-[#5ECE98]" />
                  <span>Aperçu gratuit</span>
                </a>
              </div>

              <p className="text-xs text-[#A8C0B4] inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5ECE98] shrink-0" />
                <span>Paiement unique sécurisé sur Chariow (Carte & Mobile Money) · Aucun abonnement</span>
              </p>
            </div>

            {/* Real 3D Ebook Cover Visual */}
            <div className="lg:col-span-6 flex flex-col items-center">
              <div className="relative w-full max-w-[440px]">
                {!coverImgFailed ? (
                  <img
                    src={EBOOK_COVER_IMAGE}
                    alt="Couverture officielle de l’ebook SHAPELIFT — Objectif Forme 30 Jours : recettes saines, programme à domicile et suivi des progrès"
                    onError={() => setCoverImgFailed(true)}
                    className="w-full h-auto rounded-2xl shadow-[0_28px_65px_rgba(0,0,0,0.48)] object-contain"
                  />
                ) : (
                  <div className="aspect-[3/4] w-full rounded-2xl flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0E3524] to-[#071A12] text-[#D6E8DE] border border-white/10">
                    <BookOpen className="w-10 h-10 text-[#5ECE98] mb-3" />
                    <p className="font-display font-semibold text-xl">Objectif Forme 30 Jours</p>
                    <p className="text-xs opacity-75 mt-1">Guide pratique PDF · 31 pages</p>
                  </div>
                )}
              </div>
              <p className="mt-4 text-xs text-[#A8C0B4] text-center">
                Fichier numérique livré instantanément : <span className="text-white font-medium">31 pages PDF · 284 Ko</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. VERIFIED KEY FACTS BAR */}
      <section className="border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-white dark:bg-[#0A2218]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {KEY_FACTS.map(({ value, label, icon: Icon }) => (
              <div key={value} className="flex items-start gap-3">
                <span className="h-10 w-10 rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 flex items-center justify-center text-[#07452C] dark:text-[#5ECE98] shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-display text-xl sm:text-2xl font-bold tabular-nums leading-tight">
                    {value}
                  </div>
                  <p className="mt-0.5 text-xs text-[#07452C]/72 dark:text-[#E4F0E4]/72 leading-snug">
                    {label}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. FULL BRAND BANNER VISUAL (User-Provided Asset — Uncropped) */}
      {!bannerImgFailed && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16">
          <div className="rounded-3xl overflow-hidden border border-[#07452C]/10 dark:border-[#E4F0E4]/12 shadow-xl bg-[#FBFCF6]">
            <img
              src={EBOOK_BANNER_IMAGE}
              alt="Bannière SHAPELIFT : mieux manger, bouger, se sentir bien — programme complet Objectif Forme 30 Jours à 7 € sur tablette et smartphone"
              onError={() => setBannerImgFailed(true)}
              className="w-full h-auto block object-cover"
            />
          </div>
        </section>
      )}

      {/* 4. EMPATHY + FOR YOU IF */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
              Une approche réaliste
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold leading-tight tracking-tight">
              Le problème n’est pas forcément ton manque de motivation.
            </h2>
            <p className="text-sm sm:text-base text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
              Tu as peut-être déjà essayé des conseils trouvés sur Internet, commencé plusieurs programmes ou pris de bonnes résolutions sans réussir à rester régulière.
            </p>
            <p className="text-sm sm:text-base font-medium text-[#07452C] dark:text-white leading-relaxed">
              C’est parfois simplement l’absence d’une méthode claire et facile à appliquer au quotidien.
            </p>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-7 sm:p-9 space-y-5">
            <h3 className="text-lg font-semibold">Ce guide est fait pour toi si :</h3>
            <ul className="space-y-4 text-sm sm:text-base leading-relaxed">
              {FOR_YOU_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full bg-[#E4F0E4] dark:bg-[#1B6849]/40 flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3.5 h-3.5 text-[#07452C] dark:text-[#5ECE98]" />
                  </span>
                  <span className="text-[#07452C]/88 dark:text-[#E4F0E4]/88">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 5. DARK GREEN OUTCOMES BAND */}
      <section className="bg-[#07452C] text-[#F4F7F2] py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight tracking-tight text-white">
                  À quoi sert concrètement Objectif Forme 30 Jours ?
                </h2>
                <p className="text-sm sm:text-base text-[#D6E8DE] leading-relaxed max-w-xl">
                  Un plan clair pour savoir quoi préparer et comment bouger, jour après jour, sans bouleverser ton emploi du temps ni ton budget.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {PRACTICAL_OUTCOMES.map(({ title, text, icon: Icon }) => (
                  <div
                    key={title}
                    className="rounded-2xl bg-[#053622] border border-white/10 p-5 space-y-2"
                  >
                    <Icon className="w-5 h-5 text-[#E8774E]" />
                    <h3 className="text-sm font-semibold text-white">{title}</h3>
                    <p className="text-xs text-[#C7DDD2] leading-relaxed">{text}</p>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="min-h-[48px] rounded-full bg-[#E8774E] text-white px-7 py-3 text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
                >
                  <span>Commencer maintenant · {priceEur} €</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
                <a
                  href={CHARIOW_PRODUCT_PREVIEW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handlePreviewClick}
                  className="min-h-[48px] rounded-full border border-white/25 text-white px-5 py-3 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-[#5ECE98]" />
                  <span>Voir les premières pages</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 lg:pl-4">
              <div className="relative rounded-[2rem] overflow-hidden aspect-[4/3] w-full bg-[#053622] shadow-2xl">
                {!bowlImgFailed ? (
                  <img
                    src="/src/assets/images/ebook_balanced_bowl_1797764475742.jpg"
                    alt="Bol équilibré composé de riz, haricots, patate douce rôtie, poisson grillé, œuf, avocat et herbes fraîches"
                    referrerPolicy="no-referrer"
                    onError={() => setBowlImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-8 text-center text-[#D6E8DE]">
                    <p className="text-sm font-medium">Assiette équilibrée aux ingrédients locaux</p>
                  </div>
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#071A12]/65 via-transparent to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute bottom-5 left-5 right-5 sm:right-auto sm:max-w-xs rounded-2xl bg-[#0A2017]/95 backdrop-blur-md border border-white/12 px-5 py-4 text-white shadow-xl">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#A8C0B4]">
                    Suggestion du guide
                  </p>
                  <p className="mt-1 font-display text-sm sm:text-base font-semibold text-white">
                    Bol riz, haricots, poisson & patate douce
                  </p>
                  <p className="mt-1 text-xs text-[#C7DDD2]">
                    25 min · économique · équilibré
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. EXACTLY WHAT YOU RECEIVE (01–05) + FREE PREVIEW CALLOUT */}
      <section
        id="contenu-ebook"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 scroll-mt-20 space-y-12"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
              Contenu du guide · 31 pages PDF
            </p>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
              Voici exactement ce que tu recevras après ton achat
            </h2>
            <p className="text-sm sm:text-base text-[#07452C]/75 dark:text-[#E4F0E4]/80">
              Tout est regroupé dans un seul document numérique clair, consultable à ton rythme sur téléphone, tablette ou ordinateur.
            </p>
          </div>
          <a
            href={CHARIOW_PRODUCT_PREVIEW_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handlePreviewClick}
            className="min-h-[44px] rounded-full border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-5 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/30 transition-colors self-start md:self-auto whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#E8774E]" />
            <span>Prévisualiser gratuitement</span>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-7 divide-y divide-[#07452C]/12 dark:divide-[#E4F0E4]/12 border-y border-[#07452C]/12 dark:border-[#E4F0E4]/12">
            {DELIVERABLES.map((item) => (
              <div key={item.num} className="py-6 flex items-start gap-5">
                <span className="font-display text-xl font-bold text-[#E8774E] tabular-nums shrink-0 mt-0.5">
                  {item.num}.
                </span>
                <div className="space-y-1.5">
                  <h3 className="text-base sm:text-lg font-semibold leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#07452C]/78 dark:text-[#E4F0E4]/78 leading-relaxed">
                    {item.body}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl overflow-hidden aspect-[4/3] bg-[#E4F0E4] dark:bg-[#0C291C]">
              {!routineImgFailed ? (
                <img
                  src="/src/assets/images/ebook_home_routine_1797764475375.jpg"
                  alt="Coin calme à la maison avec une chaise en bois, un tapis roulé et une bouteille d’eau"
                  referrerPolicy="no-referrer"
                  onError={() => setRoutineImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-xs opacity-70">
                  Une chaise, un mur et un peu d’espace suffisent.
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-[#E4F0E4]/65 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
              <h3 className="text-base font-semibold">Des outils concrets dès l’ouverture</h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                {CONCRETE_TOOLS.map((tool) => (
                  <li key={tool} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0 mt-0.5" />
                    <span>{tool}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 7. HOW IT WORKS IN 3 SIMPLE STEPS */}
      <section className="bg-white dark:bg-[#0A2218] border-y border-[#07452C]/10 dark:border-[#E4F0E4]/10 py-14 sm:py-18">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
              Achat simple et rapide
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Reçois ton guide en moins d’une minute
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PURCHASE_STEPS.map(({ step, title, text, icon: Icon }) => (
              <div
                key={step}
                className="rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-bold text-[#E8774E] tabular-nums">
                    0{step}
                  </span>
                  <Icon className="w-5 h-5 text-[#1B6849] dark:text-[#5ECE98]" />
                </div>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="text-xs sm:text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75 leading-relaxed">
                  {text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. PRICING DECISION + CROSS-SELL TO THE SHAPELIFT APP */}
      <section className="bg-[#E4F0E4]/55 dark:bg-[#061810] py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
                Pourquoi investir {priceEur} € ?
              </p>
              <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
                Une méthode structurée, sans passer des heures à improviser
              </h2>
            </div>
            <div
              className="inline-flex rounded-xl bg-white dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/12"
              role="group"
              aria-label="Choisir la devise d’affichage"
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
                  {code === 'EUR' ? 'EUR (€)' : 'FCFA'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Dominant Primary Offer: 7 € Ebook */}
            <article className="lg:col-span-7 rounded-3xl bg-[#071A12] text-[#F4F7F2] border border-[#5ECE98]/35 p-7 sm:p-10 flex flex-col justify-between space-y-8 shadow-xl">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                <div className="sm:col-span-8 space-y-4">
                  <p className="text-xs font-semibold text-[#5ECE98]">
                    Offre principale · Tarif de lancement Chariow
                  </p>
                  <div className="space-y-1">
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                      Ebook — Objectif Forme 30 Jours
                    </h3>
                    <p className="text-sm text-[#C7DDD2]">
                      PDF complet de 31 pages déjà adopté par 149+ clientes.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-3 pb-4 border-b border-white/12 tabular-nums">
                    <span className="font-display text-4xl sm:text-5xl font-extrabold text-white">
                      {displayPrice}
                    </span>
                    <span className="text-xs text-[#A8C0B4] line-through">33,62 $US</span>
                    <span className="text-xs text-[#A8C0B4]">
                      {secondaryPrice} · paiement unique
                    </span>
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[#E4F0E4]">
                    {[
                      'Paiement unique',
                      'Aucun abonnement',
                      'Téléchargement immédiat (PDF)',
                      '14 recettes simples & menus',
                      'Planning mouvement 30 jours',
                      'Tableau de suivi & bilans',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#5ECE98] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {!coverImgFailed && (
                  <div className="hidden sm:block sm:col-span-4">
                    <img
                      src={EBOOK_COVER_IMAGE}
                      alt="Guide Objectif Forme 30 Jours"
                      onError={() => setCoverImgFailed(true)}
                      className="w-full h-auto rounded-xl shadow-2xl object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="w-full min-h-[54px] rounded-full bg-[#E8774E] text-white px-6 py-3.5 text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                >
                  <span>Télécharger maintenant · {priceEur} €</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A8C0B4]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#5ECE98] shrink-0" />
                    <span>Paiement sécurisé (Carte & Mobile Money)</span>
                  </span>
                  <a
                    href={CHARIOW_PRODUCT_PREVIEW_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handlePreviewClick}
                    className="underline underline-offset-2 text-[#D6E8DE] hover:text-white"
                  >
                    Aperçu gratuit avant achat
                  </a>
                </div>
              </div>
            </article>

            {/* Secondary Invitation: Discover the SHAPELIFT App */}
            <article className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-[#1B6849] dark:text-[#5ECE98] inline-flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  <span>Pour aller encore plus loin</span>
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold leading-snug">
                  Et si tu veux un accompagnement interactif au quotidien ?
                </h3>
                <p className="text-sm text-[#07452C]/78 dark:text-[#E4F0E4]/78 leading-relaxed">
                  L’application <strong>SHAPELIFT — Mon Jardin</strong> prolonge le guide directement sur ton téléphone pour rester régulière sans effort :
                </p>
                <ul className="space-y-2.5 text-sm">
                  {[
                    'Photo de tes repas analysée par IA (sans calories)',
                    'Coach IA éducatif adapté à ton profil',
                    'Séances guidées avec minuteur à la maison',
                    'Planificateur hebdomadaire et liste de courses',
                    'Rappels quotidiens et communauté bienveillante',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#E8774E] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleAppDiscoveryClick}
                  className="w-full min-h-[48px] rounded-full bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#071A12] px-5 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
                >
                  <span>{isSignedIn ? 'Ouvrir mon tableau de bord' : 'Découvrir l’application'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup', 'Essentiel')}
                    className="w-full min-h-[40px] text-xs font-medium text-[#1B6849] dark:text-[#5ECE98] hover:underline"
                  >
                    Créer mon compte gratuitement
                  </button>
                )}
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 9. FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
            Questions fréquentes
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Toutes les réponses avant de commencer
          </h2>
        </div>

        <div className="divide-y divide-[#07452C]/12 dark:divide-[#E4F0E4]/12 border-y border-[#07452C]/12 dark:border-[#E4F0E4]/12">
          {EBOOK_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left text-sm sm:text-base font-semibold hover:text-[#1B6849] dark:hover:text-[#5ECE98] transition-colors"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-5 h-5 shrink-0 text-[#E8774E] transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed pr-8">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 10. FINAL CONVERSION BAND + HEALTH NOTICE */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24 space-y-6">
        <div className="rounded-3xl bg-[#07452C] text-[#F4F7F2] p-8 sm:p-12 text-center space-y-6 shadow-xl">
          <p className="text-xs font-medium text-[#5ECE98] tabular-nums">
            149+ clientes · Prix de lancement : {priceEur} € · Paiement unique · Accès immédiat
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-white max-w-2xl mx-auto leading-tight">
            Imagine tes 30 prochains jours avec un plan clair et réalisable
          </h2>
          <p className="text-sm sm:text-base text-[#D6E8DE] max-w-xl mx-auto leading-relaxed">
            Avance à ton rythme, adapte les repas à ton budget et télécharge immédiatement ton guide Objectif Forme 30 Jours.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleCheckoutClick}
              className="min-h-[52px] rounded-full bg-[#E8774E] text-white px-8 py-3.5 text-sm sm:text-base font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span>Télécharger maintenant · {priceEur} €</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
            <a
              href={CHARIOW_PRODUCT_PREVIEW_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handlePreviewClick}
              className="min-h-[52px] rounded-full border border-white/25 text-white px-7 py-3.5 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Eye className="w-4 h-4 text-[#5ECE98]" />
              <span>Aperçu gratuit</span>
            </a>
          </div>
        </div>

        <p className="text-xs text-center text-[#07452C]/65 dark:text-[#E4F0E4]/65 max-w-3xl mx-auto leading-relaxed">
          Bon à savoir : les résultats varient selon les personnes. Ce programme éducatif encourage des habitudes durables et ne garantit pas une perte de poids précise. Il ne remplace pas l’avis d’un médecin ou d’un diététicien.{' '}
          <button
            type="button"
            onClick={() => onOpenLegal('sante')}
            className="underline underline-offset-2 hover:opacity-80"
          >
            Consulter la notice santé
          </button>
          .
        </p>
      </section>

      {/* Compact mobile sticky bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#071A12]/95 backdrop-blur-md border-t border-white/12 px-4 py-3 flex items-center justify-between gap-3 text-white pb-safe">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">Objectif Forme 30 Jours</div>
          <div className="text-[11px] text-[#A8C0B4] tabular-nums">
            {priceEur} € · 31 pages PDF · 149+ clientes
          </div>
        </div>
        <a
          href={checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleCheckoutClick}
          className="min-h-[42px] rounded-full bg-[#E8774E] text-white px-4 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          <span>Télécharger</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
