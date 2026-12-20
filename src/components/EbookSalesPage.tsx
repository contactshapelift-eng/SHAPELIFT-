import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Dumbbell,
  ListChecks,
  ShieldCheck,
  Smartphone,
  Utensils,
} from 'lucide-react';
import {
  DEFAULT_EBOOK_CHECKOUT_URL,
  resolveSafeEbookCheckoutUrl,
} from '../lib/pixels';
import { recordPageEvent } from '../lib/firestoreService';
import { CurrencyCode, LegalDocId, MarketingPixelConfig, PublicPageId } from '../types/app';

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

const CONCRETE_TOOLS = [
  'Recettes détaillées et accessibles',
  'Exemples de menus de la semaine',
  'Listes de courses prêtes à adapter',
  'Planning d’activité physique progressif',
  'Tableau de suivi quotidien',
  'Bilans hebdomadaires guidés',
];

const EBOOK_FAQS = [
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
    a: 'Par lien ou pièce jointe, immédiatement après la confirmation de ton paiement sécurisé.',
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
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
      ? `${priceEur} € sur la page de paiement`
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

  const handleScrollToContent = () => {
    const el = document.getElementById('contenu-ebook');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] pb-24 lg:pb-0">
      {/* 1. HERO — Deep Forest Editorial Split inspired by attached visual */}
      <section className="relative overflow-hidden bg-[#071A12] text-[#F4F7F2]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-[500px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(94,206,152,0.22)_0%,rgba(228,240,228,0.08)_46%,transparent_72%)] blur-2xl"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs sm:text-sm font-medium text-[#5ECE98]">
                Guide numérique · Objectif Forme 30 Jours · Accès immédiat
              </p>

              <h1 className="font-display text-[2.15rem] sm:text-5xl lg:text-[3.35rem] font-extrabold leading-[1.09] tracking-[-0.025em] text-white">
                Tu en as assez des régimes qui promettent beaucoup et se terminent en{' '}
                <span className="relative inline-block text-[#5ECE98]">
                  frustration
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
                ?
              </h1>

              <p className="text-base sm:text-lg text-[#D2E2DA] leading-relaxed max-w-xl">
                Ce programme te propose autre chose : des repas simples, du mouvement progressif chez toi et un suivi bienveillant, pas à pas. Sans régime extrême ni comptage de calories.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="min-h-[52px] rounded-full bg-[#5ECE98] text-[#071A12] px-7 py-3.5 text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#70D9A6] transition-colors whitespace-nowrap"
                >
                  <span>Acheter maintenant · {priceEur} €</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={handleScrollToContent}
                  className="min-h-[52px] rounded-full border border-white/22 bg-white/[0.03] text-white px-7 py-3.5 text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Voir le contenu
                </button>
              </div>

              <p className="text-xs text-[#A8C0B4] tabular-nums">
                Prix de lancement : {priceEur} € ({secondaryPrice}) · Paiement unique · Aucun abonnement
              </p>
            </div>

            <div className="lg:col-span-6 lg:pl-4">
              <div className="relative rounded-[2rem] overflow-hidden aspect-[4/5] max-h-[590px] w-full bg-[#0D2B1F] shadow-2xl">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/ebook_hero_stretch_1797764474400.jpg"
                    alt="Femme souriante faisant des étirements doux à la maison sur un tapis"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0E3524] to-[#071A12] text-[#D6E8DE]">
                    <BookOpen className="w-10 h-10 text-[#5ECE98] mb-3" />
                    <p className="font-display font-semibold text-lg">Objectif Forme 30 Jours</p>
                    <p className="text-xs opacity-75 mt-1">Guide pratique nutrition & mouvement</p>
                  </div>
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#071A12]/72 via-transparent to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute bottom-5 left-5 right-5 sm:right-auto sm:min-w-[260px] rounded-2xl bg-[#0A2017]/95 backdrop-blur-md border border-white/12 px-5 py-4 text-white shadow-xl">
                  <p className="text-xs font-medium text-[#A8C0B4]">Programme guidé</p>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-2xl font-bold text-[#5ECE98]">30 jours</span>
                    <span className="text-xs text-[#D6E8DE]">14 recettes · sans matériel</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. EMPATHY + FOR YOU IF */}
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

      {/* 3. DARK GREEN BAND — Inspired directly by 2nd attached screenshot */}
      <section className="bg-[#07452C] text-[#F4F7F2] py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <h2 className="font-display text-2xl sm:text-4xl font-bold leading-tight tracking-tight text-white">
                  Découvre SHAPELIFT — Objectif Forme 30 Jours
                </h2>
                <p className="text-sm sm:text-base text-[#D6E8DE] leading-relaxed max-w-xl">
                  Un plan clair pour savoir quoi faire, jour après jour : organiser ton alimentation, bouger à domicile et installer des habitudes équilibrées sans bouleverser ta vie.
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

              <div className="pt-2">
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

      {/* 4. EXACTLY WHAT YOU RECEIVE (01–05) + ZERO-EQUIPMENT HOME VISUAL */}
      <section
        id="contenu-ebook"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 scroll-mt-20 space-y-12"
      >
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1B6849] dark:text-[#5ECE98]">
            Contenu du guide
          </p>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
            Voici exactement ce que tu recevras après ton achat
          </h2>
          <p className="text-sm sm:text-base text-[#07452C]/75 dark:text-[#E4F0E4]/80">
            Tout est regroupé dans un seul programme numérique clair, à consulter à ton rythme sur téléphone, tablette ou ordinateur.
          </p>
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
              <h3 className="text-base font-semibold">Pourquoi faire confiance à ce programme ?</h3>
              <p className="text-xs sm:text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                Tu investis dans des outils concrets, utilisables immédiatement dès l’ouverture du guide :
              </p>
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

      {/* 5. PRICING DECISION + CROSS-SELL TO THE SHAPELIFT APP */}
      <section className="bg-[#E4F0E4]/55 dark:bg-[#0A2218] py-16 sm:py-24">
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
            <article className="lg:col-span-7 rounded-3xl bg-[#071A12] text-[#F4F7F2] border border-[#5ECE98]/35 p-8 sm:p-10 flex flex-col justify-between space-y-8 shadow-xl">
              <div className="space-y-5">
                <p className="text-xs font-semibold text-[#5ECE98]">
                  Offre principale · Prix de lancement
                </p>
                <div className="space-y-1">
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Ebook — Objectif Forme 30 Jours
                  </h3>
                  <p className="text-sm text-[#C7DDD2]">
                    Un petit investissement pour gagner du temps et avancer avec un cadre clair pendant 30 jours.
                  </p>
                </div>

                <div className="flex flex-wrap items-baseline gap-3 pb-5 border-b border-white/12 tabular-nums">
                  <span className="font-display text-4xl sm:text-5xl font-extrabold text-white">
                    {displayPrice}
                  </span>
                  <span className="text-xs text-[#A8C0B4]">
                    {secondaryPrice} · paiement unique
                  </span>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#E4F0E4]">
                  {[
                    'Paiement unique',
                    'Aucun abonnement',
                    'Accès immédiat après paiement',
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

              <div className="space-y-3">
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCheckoutClick}
                  className="w-full min-h-[54px] rounded-full bg-[#E8774E] text-white px-6 py-3.5 text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                >
                  <span>Acheter maintenant · {priceEur} €</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
                <p className="text-xs text-[#A8C0B4] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#5ECE98] shrink-0" />
                  <span>Paiement externe sécurisé · Réception immédiate par lien ou pièce jointe.</span>
                </p>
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
                  <span>{isSignedIn ? 'Ouvrir mon jardin' : 'Découvrir l’application'}</span>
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

      {/* 6. FAQ */}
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

      {/* 7. FINAL CONVERSION BAND + HEALTH NOTICE */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24 space-y-6">
        <div className="rounded-3xl bg-[#07452C] text-[#F4F7F2] p-8 sm:p-12 text-center space-y-6 shadow-xl">
          <p className="text-xs font-medium text-[#5ECE98]">
            Prix de lancement : {priceEur} € · Paiement unique · Accès immédiat
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-white max-w-2xl mx-auto leading-tight">
            Imagine tes 30 prochains jours avec un plan clair et réalisable
          </h2>
          <p className="text-sm sm:text-base text-[#D6E8DE] max-w-xl mx-auto leading-relaxed">
            Avance à ton rythme, adapte les repas à ton budget et commence dès aujourd’hui avec ton guide Objectif Forme 30 Jours.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleCheckoutClick}
              className="min-h-[52px] rounded-full bg-[#E8774E] text-white px-8 py-3.5 text-sm sm:text-base font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <span>Acheter maintenant · {priceEur} €</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </a>
            <button
              type="button"
              onClick={handleAppDiscoveryClick}
              className="min-h-[52px] rounded-full border border-white/25 text-white px-7 py-3.5 text-sm font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Découvrir l’app SHAPELIFT
            </button>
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

      {/* Compact mobile sticky bar (≤ 68px, under 10% of mobile viewport) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#071A12]/95 backdrop-blur-md border-t border-white/12 px-4 py-3 flex items-center justify-between gap-3 text-white pb-safe">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">Objectif Forme 30 Jours</div>
          <div className="text-[11px] text-[#A8C0B4] tabular-nums">
            {priceEur} € · Paiement unique
          </div>
        </div>
        <a
          href={checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleCheckoutClick}
          className="min-h-[42px] rounded-full bg-[#E8774E] text-white px-4 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
        >
          <span>Acheter</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
