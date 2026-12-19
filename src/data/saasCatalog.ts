import {
  BlogArticle,
  CommunityGroupId,
  CurrencyCode,
  LegalDocId,
  LibraryResource,
  OfferPlan,
  PlanTier,
} from '../types/app';

export function formatPrice(eur: number, xof: number, currency: CurrencyCode, suffix = ''): string {
  if (currency === 'XOF') {
    const formatted = Math.round(xof)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${formatted} FCFA${suffix}`;
  }
  return `${eur} €${suffix}`;
}

export const DEFAULT_OFFERS: OfferPlan[] = [
  {
    id: 'essentiel',
    tier: 'essentiel',
    name: 'ESSENTIEL',
    tagline: 'Une première expérience accessible pour poser des bases sereines.',
    priceEur: 19,
    priceXof: 12500,
    durationLabel: '30 jours · Accès aux guides inclus',
    durationDays: 30,
    billingType: 'one_time',
    linkedProgram: 'objectif-forme-30',
    active: true,
    highlighted: false,
    accessConditions: 'Paiement unique via prestataire externe, activation par code ou e-mail.',
    features: [
      'Programme de démarrage de 30 jours',
      'Ebooks éducatifs & guide d’alimentation équilibrée',
      'Bibliothèque de recettes (dont africaines & économiques)',
      'Programme sportif débutant & marches guidées',
      'Templates PDF imprimables & journal d’habitudes',
      'Accès communautaire limité (lecture & charte)',
    ],
  },
  {
    id: 'transformation',
    tier: 'transformation',
    name: 'TRANSFORMATION',
    tagline: 'L’expérience complète SHAPELIFT pour ancrer des habitudes durables.',
    priceEur: 59,
    priceXof: 39000,
    durationLabel: '90 jours · 12 semaines guidées',
    durationDays: 90,
    billingType: 'one_time',
    linkedProgram: 'minceur-maison-90',
    active: true,
    highlighted: true,
    accessConditions: 'Paiement unique pour 90 jours, renouvelable ensuite via Shapelift Club.',
    features: [
      'Tout le contenu de l’offre ESSENTIEL',
      'Programme structuré complet de 12 semaines (3 phases)',
      'Application SaaS complète & Mon Jardin interactif',
      'Suivi alimentaire, journal des repas & bilans hebdomadaires',
      'Planificateur de menus & liste de courses par rayon',
      'Accès complet à la communauté & défis mensuels',
      'Coach IA éducatif (15 messages/jour, cadre non médical)',
    ],
  },
  {
    id: 'premium',
    tier: 'premium',
    name: 'PREMIUM',
    tagline: 'Un accompagnement humain rapproché avec des intervenants qualifiés.',
    priceEur: 149,
    priceXof: 98000,
    durationLabel: '90 jours · Accompagnement renforcé',
    durationDays: 90,
    billingType: 'one_time',
    linkedProgram: 'minceur-maison-90',
    active: true,
    highlighted: false,
    accessConditions:
      'Créneaux de rendez-vous et qualifications des intervenants précisés avant confirmation. Accompagnement non médical.',
    features: [
      'Tout le contenu de l’offre TRANSFORMATION',
      'Bilan initial personnalisé & plan d’organisation',
      'Espace Premium : réservation de rendez-vous individuels',
      'Comptes rendus partagés & suivi renforcé',
      'Accès au groupe privé Premium',
      'Bilan final & plan de continuité après les 90 jours',
    ],
  },
  {
    id: 'club',
    tier: 'club',
    name: 'SHAPELIFT CLUB',
    tagline: 'Abonnement facultatif de continuité pour garder ton élan.',
    priceEur: 12,
    priceXof: 7900,
    durationLabel: 'Mensuel · Sans engagement',
    durationDays: 30,
    billingType: 'monthly',
    linkedProgram: 'minceur-maison-90',
    active: true,
    highlighted: false,
    accessConditions: 'Résiliable à tout moment avant la prochaine échéance.',
    features: [
      'Accès continu à l’application & Mon Jardin',
      'Nouvelles recettes & bibliothèque évolutive',
      'Défis mensuels & communauté complète',
      'Coach IA éducatif & bilans mensuels',
    ],
  },
];

export const OFFER_COMPARISON_ROWS: {
  label: string;
  values: Record<PlanTier, string>;
}[] = [
  {
    label: 'Programme 30 jours (Objectif Forme)',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Programme 12 semaines (3 phases)',
    values: { essentiel: '—', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Recettes (africaines, européennes, éco)',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Évolutif' },
  },
  {
    label: 'Journal alimentaire & repères familles',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Planificateur de menus & courses PDF',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Séances sport guidées & Mode doux',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Ebooks, templates & audios',
    values: { essentiel: 'Essentiels', transformation: 'Complet', premium: 'Complet', club: 'Complet' },
  },
  {
    label: 'Communauté & défis collectifs',
    values: { essentiel: 'Lecture', transformation: 'Complète', premium: 'Complète + Privé', club: 'Complète' },
  },
  {
    label: 'Coach IA éducatif (15 msg/jour)',
    values: { essentiel: 'Inclus', transformation: 'Inclus', premium: 'Inclus', club: 'Inclus' },
  },
  {
    label: 'Rendez-vous individuels & Espace Premium',
    values: { essentiel: '—', transformation: '—', premium: 'Inclus', club: '—' },
  },
];

export const EIGHT_PILLARS: { number: string; title: string; description: string }[] = [
  {
    number: '01',
    title: 'Alimentation apaisée',
    description: 'Comprendre les familles alimentaires et composer des assiettes variées sans restriction ni calcul obligatoire.',
  },
  {
    number: '02',
    title: 'Mouvement progressif',
    description: 'Des séances à la maison, sans matériel, avec une variante facile et une variante plus active à chaque exercice.',
  },
  {
    number: '03',
    title: 'Organisation des repas',
    description: 'Un planificateur simple et une liste de courses regroupée par rayon pour alléger la charge mentale.',
  },
  {
    number: '04',
    title: 'Routines quotidiennes',
    description: 'De petits repères du matin, de la journée et du soir adaptés à ton emploi du temps réel.',
  },
  {
    number: '05',
    title: 'Habitudes durables',
    description: 'Ancrer une action à la fois avec un jour de repos offert chaque semaine, sans rupture culpabilisante.',
  },
  {
    number: '06',
    title: 'Sommeil & récupération',
    description: 'Respecter l’énergie du jour, la respiration calme et la qualité du repos comme moteurs de régularité.',
  },
  {
    number: '07',
    title: 'Mindset & bienveillance',
    description: 'Un journal privé et des bilans guidés pour célébrer tes pas, même modestes, et traverser les imprévus.',
  },
  {
    number: '08',
    title: 'Communauté & autonomie',
    description: 'Avancer entourée dans un espace modéré et respectueux, jusqu’à piloter ton équilibre en toute liberté.',
  },
];

export const THREE_PHASES: {
  phase: number;
  title: string;
  weeksLabel: string;
  objective: string;
  summary: string;
}[] = [
  {
    phase: 1,
    title: 'Reprendre le contrôle',
    weeksLabel: 'Semaines 1 à 4',
    objective: 'Comprendre tes habitudes et créer tes premières routines.',
    summary:
      'Observer ton point de départ sans jugement, maîtriser les bases de l’assiette équilibrée et installer tes premiers repères de mouvement.',
  },
  {
    phase: 2,
    title: 'Construire de nouvelles habitudes',
    weeksLabel: 'Semaines 5 à 8',
    objective: 'Développer une meilleure régularité au quotidien.',
    summary:
      'Optimiser tes courses, diversifier ta cuisine (africaine, européenne, économique), progresser en forme physique et déjouer les baisses de motivation.',
  },
  {
    phase: 3,
    title: 'Devenir autonome',
    weeksLabel: 'Semaines 9 à 12',
    objective: 'Consolider tes apprentissages sur le long terme.',
    summary:
      'Personnaliser tes routines, gérer les imprévus avec souplesse, bâtir ton organisation propre et préparer sereinement la suite.',
  },
];

export interface CurriculumWeek {
  week: number;
  phase: 1 | 2 | 3;
  phaseTitle: string;
  title: string;
  objective: string;
  lessonSummary: string;
  pdfTitle: string;
  mission: string;
  nutritionAction: string;
  sportAction: string;
  habit: string;
  tip: string;
}

export const TWELVE_WEEKS_PROGRAM: CurriculumWeek[] = [
  {
    week: 1,
    phase: 1,
    phaseTitle: 'Reprendre le contrôle',
    title: 'Découvrir son point de départ',
    objective: 'Observer tes rythmes actuels de repas, de sommeil et d’énergie sans aucun jugement.',
    lessonSummary:
      'Pourquoi tout changer en un lundi mène à l’épuisement, et comment une observation honnête de 7 jours devient ta meilleure boussole.',
    pdfTitle: 'Fiche S1 — Ma carte de départ',
    mission: 'Complète ton check-in quotidien au moins 4 jours cette semaine.',
    nutritionAction: 'Prends un repas par jour assise, sans écran, en écoutant ta satiété.',
    sportAction: '3 marches douces de 10 à 15 minutes ou 2 séances d’éveil articulaire.',
    habit: 'Boire un grand verre d’eau au réveil.',
    tip: 'La clarté vaut mieux que la perfection. Observe avec curiosité.',
  },
  {
    week: 2,
    phase: 1,
    phaseTitle: 'Reprendre le contrôle',
    title: 'Comprendre les bases de l’alimentation équilibrée',
    objective: 'Identifier les 4 grandes familles alimentaires dans n’importe quel plat maison.',
    lessonSummary:
      'Légumes et fibres, protéines (animales ou végétales), féculents rassasiants et bonnes graisses : un repère visuel universel qui fonctionne avec le riz, l’attiéké, le mil comme le quinoa.',
    pdfTitle: 'Guide S2 — L’assiette simple en un coup d’œil',
    mission: 'Note 3 déjeuners dans ton journal repas en cochant les familles présentes.',
    nutritionAction: 'Ajoute une portion de légumes ou crudités à ton repas principal.',
    sportAction: '2 circuits doux (Circuit A) avec variante facile si besoin.',
    habit: 'Ajouter une touche de végétal frais à un repas chaque jour.',
    tip: 'Ajouter ce qui nourrit fonctionne toujours mieux que tout interdire.',
  },
  {
    week: 3,
    phase: 1,
    phaseTitle: 'Reprendre le contrôle',
    title: 'Apprendre à composer ses repas',
    objective: 'Assembler rapidement un petit-déjeuner, un déjeuner et un dîner sans te casser la tête.',
    lessonSummary:
      'La méthode des 3 briques pour éviter les pannes d’inspiration en rentrant le soir et limiter les grignotages liés à la faim réelle.',
    pdfTitle: 'Template S3 — Générateur de 9 repas rapides',
    mission: 'Teste le Mode Cuisine plein écran sur au moins 2 recettes du catalogue.',
    nutritionAction: 'Prépare une collation simple et rassasiante (fruit + oléagineux ou yaourt).',
    sportAction: '2 séances guidées (Circuit A ou B) + 1 marche active.',
    habit: 'Manger lentement pendant au moins 15 minutes sur un repas.',
    tip: 'Un repas simple et fait maison surpasse toujours un menu compliqué jamais cuisiné.',
  },
  {
    week: 4,
    phase: 1,
    phaseTitle: 'Reprendre le contrôle',
    title: 'Organiser ses repas et ses premières activités',
    objective: 'Poser un premier planning léger et réaliste pour ta semaine.',
    lessonSummary:
      'Comment bloquer deux ou trois créneaux de 15 minutes dans ton agenda et planifier 4 à 5 repas clés sans rigidité.',
    pdfTitle: 'Template S4 — Semainier souple Phase 1',
    mission: 'Complète ton bilan de fin de Phase 1 dans l’onglet Suivi.',
    nutritionAction: 'Planifie 4 dîners à l’avance dans le planificateur.',
    sportAction: 'Choisis 3 jours fixes pour bouger (15 min minimum) + 1 jour de repos assumé.',
    habit: 'Préparer ta tenue ou tes chaussures la veille de ta séance.',
    tip: 'Tu viens de terminer le premier mois : félicite-toi pour chaque pas accompli.',
  },
  {
    week: 5,
    phase: 2,
    phaseTitle: 'Construire de nouvelles habitudes',
    title: 'Mieux organiser ses courses',
    objective: 'Gagner du temps et maîtriser ton budget grâce à une liste structurée.',
    lessonSummary:
      'Les indispensables du placard (céréales, légumineuses, épices, légumes de saison) et comment limiter les achats impulsifs au marché ou en magasin.',
    pdfTitle: 'Checklist S5 — Placard malin & économique',
    mission: 'Génère ta liste de courses depuis le planificateur et coche tes produits achetés.',
    nutritionAction: 'Cuis une double portion de céréales ou légumineuses pour deux repas.',
    sportAction: 'Circuit B + 2 marches guidées rythmées.',
    habit: 'Vérifier le placard avant d’aller faire les courses.',
    tip: 'Une bonne cuisine commence au moment où tu remplis ton panier.',
  },
  {
    week: 6,
    phase: 2,
    phaseTitle: 'Construire de nouvelles habitudes',
    title: 'Découvrir et pratiquer de nouvelles recettes',
    objective: 'Renouveler le plaisir de manger sainement avec des plats économiques et savoureux.',
    lessonSummary:
      'Varier les saveurs entre cuisine africaine revisitée avec légèreté, plats européens et bowls express pour ne jamais t’ennuyer.',
    pdfTitle: 'Carnet S6 — Mes 10 recettes fétiches',
    mission: 'Ajoute 5 nouvelles recettes à tes favoris (dont une nouvelle origine).',
    nutritionAction: 'Teste au moins une recette économique ou africaine du catalogue.',
    sportAction: '3 séances réparties sur la semaine (Circuits A, B ou C).',
    habit: 'Parfumer tes plats avec des herbes fraîches et épices douces.',
    tip: 'Le plaisir est le meilleur allié de la régularité sur la durée.',
  },
  {
    week: 7,
    phase: 2,
    phaseTitle: 'Construire de nouvelles habitudes',
    title: 'Développer progressivement sa condition physique',
    objective: 'Ressentir plus d’aisance, de souffle et de tonicité sans forcer.',
    lessonSummary:
      'Comment progresser en toute sécurité : augmenter légèrement l’amplitude, le rythme ou tester une variante intermédiaire seulement quand tu te sens à l’aise.',
    pdfTitle: 'Fiche S7 — Repères d’effort (échelle 1 à 10)',
    mission: 'Enregistre le ressenti d’effort après 3 séances dans le module sport.',
    nutritionAction: 'Soigne une source de protéines et une bonne hydratation après le mouvement.',
    sportAction: 'Essaie le Circuit C (ou prolonge ta marche guidée de 5 minutes).',
    habit: '2 minutes de respiration calme après ta séance ou le soir.',
    tip: 'L’objectif n’est pas de t’épuiser, mais de terminer avec envie de recommencer.',
  },
  {
    week: 8,
    phase: 2,
    phaseTitle: 'Construire de nouvelles habitudes',
    title: 'Comprendre les obstacles et les périodes de démotivation',
    objective: 'Transformer les semaines chargées ou les baisses d’envie en ajustements doux.',
    lessonSummary:
      'La règle du « minimum viable » : quand la motivation manque, réduire à 5 minutes de mouvement ou un repas simple évite l’effet tout-ou-rien.',
    pdfTitle: 'Guide S8 — Ma trousse anti tout-ou-rien',
    mission: 'Écris une entrée dans ton journal personnel sur un obstacle surmonté récemment.',
    nutritionAction: 'Prévois 2 idées de « repas secours » prêts en moins de 10 minutes.',
    sportAction: 'Adapte librement : 2 séances normales + 1 séance express ou douce.',
    habit: 'Utiliser ton jour de repos offert sans aucune culpabilité.',
    tip: 'Ralentir n’est pas abandonner. C’est durer.',
  },
  {
    week: 9,
    phase: 3,
    phaseTitle: 'Devenir autonome',
    title: 'Personnaliser ses routines',
    objective: 'Garder uniquement les habitudes qui s’intègrent naturellement à ta vraie vie.',
    lessonSummary:
      'Trier tes rituels : ceux qui te portent sans effort, ceux à alléger et ceux à laisser de côté selon la saison ou ton rythme familial.',
    pdfTitle: 'Template S9 — Mes 3 routines (matin, midi, soir)',
    mission: 'Ajuste tes préférences et horaires de rappel dans l’onglet Moi.',
    nutritionAction: 'Définis tes 3 petits-déjeuners et 3 dîners « pilotes automatiques ».',
    sportAction: 'Compose ton propre trio de séances préférées de la semaine.',
    habit: 'Couper les écrans 20 à 30 minutes avant de dormir.',
    tip: 'La meilleure routine est celle que tu peux tenir même un jeudi fatiguant.',
  },
  {
    week: 10,
    phase: 3,
    phaseTitle: 'Devenir autonome',
    title: 'Apprendre à gérer les imprévus',
    objective: 'Rester sereine face aux sorties, voyages, fêtes de famille ou semaines surchargées.',
    lessonSummary:
      'Savourer un repas convivial sans compenser par la privation, puis reprendre simplement tes repères au repas suivant.',
    pdfTitle: 'Fiche S10 — Guide sorties, fêtes & imprévus',
    mission: 'Partage un encouragement ou une astuce d’organisation dans la communauté.',
    nutritionAction: 'Applique le principe du repas suivant : zéro rattrapage punitif.',
    sportAction: 'Intègre du mouvement actif au quotidien (escaliers, marche, étirements).',
    habit: 'Prendre 3 grandes respirations avant de réagir au stress.',
    tip: 'Un repas exceptionnel ne défait pas dix semaines d’habitudes construites.',
  },
  {
    week: 11,
    phase: 3,
    phaseTitle: 'Devenir autonome',
    title: 'Construire son organisation personnelle',
    objective: 'Piloter ton mois complet en autonomie avec tes propres menus et créneaux.',
    lessonSummary:
      'Créer une rotation de 2 semaines de menus préférés et un rituel dominical de 20 minutes pour préparer sereinement la semaine.',
    pdfTitle: 'Template S11 — Rotation 2 semaines & rituel dimanche',
    mission: 'Exporte ou imprime ton menu de la semaine et ta liste de courses.',
    nutritionAction: 'Crée une semaine complète à partir de tes recettes favorites.',
    sportAction: '3 rendez-vous mouvement choisis par toi seule selon ton énergie.',
    habit: 'Consacrer 15 minutes le week-end à préparer la semaine.',
    tip: 'Tu n’appliques plus un modèle extérieur : tu as créé le tien.',
  },
  {
    week: 12,
    phase: 3,
    phaseTitle: 'Devenir autonome',
    title: 'Faire le bilan et préparer la suite',
    objective: 'Mesurer tout le chemin parcouru et choisir ta trajectoire pour les 3 prochains mois.',
    lessonSummary:
      'Relire tes bilans, célébrer tes victoires non chiffrées (énergie, sommeil, organisation, confiance) et décider de tes 3 piliers permanents.',
    pdfTitle: 'Carnet S12 — Mon bilan 12 semaines & cap suivant',
    mission: 'Réalise ton grand bilan final et note 3 fiertés dans ton journal.',
    nutritionAction: 'Cuisine ton repas préféré du programme pour célébrer ton parcours.',
    sportAction: 'Une séance plaisir libre de ton choix + étirements longs.',
    habit: 'Choisir tes 3 habitudes socles pour le trimestre à venir.',
    tip: '« SHAPELIFT — Chaque jour, un pas de plus vers une meilleure version de toi. »',
  },
];

export const LIBRARY_RESOURCES: LibraryResource[] = [
  {
    id: 'res-ebook-assiette',
    title: 'Guide d’alimentation équilibrée sans privation',
    category: 'Ebooks',
    requiredTier: 'essentiel',
    durationLabel: 'Lecture 15 min',
    summary: 'Comprendre les 4 familles d’aliments, adapter les portions visuellement et intégrer les cuisines africaines et européennes.',
    sections: [
      {
        heading: '1. Sortir de la logique tout-ou-rien',
        body: 'L’équilibre ne se joue pas sur une seule bouchée ni sur un seul repas, mais sur la semaine. Un repère visuel simple permet d’avancer sans peser ni calculer chaque aliment.',
      },
      {
        heading: '2. Les 4 familles de ton assiette',
        body: 'Vise régulièrement : une belle part de légumes (crus, cuits ou en sauce légère), une source de protéines (poisson, volaille, œufs, niébé, lentilles, tofu), un féculent rassasiant (riz, patate douce, attiéké, mil, pain complet, quinoa) et une petite touche de bonnes graisses (huile d’olive, arachide modérée, avocat, graines).',
      },
      {
        heading: '3. Écouter la faim et la satiété',
        body: 'Prendre 15 à 20 minutes pour manger assise aide le corps à envoyer naturellement le signal de confort. Ce guide est éducatif et ne remplace pas un suivi diététique ou médical.',
      },
    ],
  },
  {
    id: 'res-ebook-debutante',
    title: 'Carnet de démarrage — Objectif Forme 30 Jours',
    category: 'Guides PDF',
    requiredTier: 'essentiel',
    durationLabel: 'Lecture 10 min',
    summary: 'Les principes pour reprendre le mouvement à la maison sans matériel, écouter ses appuis et progresser en douceur.',
    sections: [
      {
        heading: 'Préparer son espace',
        body: 'Un tapis ou une serviette, une chaise stable, une bouteille d’eau et des vêtements confortables suffisent pour toutes les séances.',
      },
      {
        heading: 'Choisir sa variante',
        body: 'Chaque exercice propose une variante facile et une variante plus active. Arrête immédiatement en cas de douleur vive, vertige ou essoufflement inhabituel.',
      },
      {
        heading: 'Le rôle du repos',
        body: 'C’est pendant la récupération que le corps se renforce. Un jour de repos offert est intégré chaque semaine dans l’application.',
      },
    ],
  },
  {
    id: 'res-tpl-semainier',
    title: 'Template — Semainier repas & budget malin',
    category: 'Templates',
    requiredTier: 'essentiel',
    durationLabel: 'Imprimable',
    summary: 'Modèle clair pour planifier 7 jours de repas économiques et limiter le gaspillage alimentaire.',
    printableChecklist: [
      'Lundi : Matin ________ | Midi ________ | Soir ________',
      'Mardi : Matin ________ | Midi ________ | Soir ________',
      'Mercredi : Matin ________ | Midi ________ | Soir ________',
      'Jeudi : Matin ________ | Midi ________ | Soir ________',
      'Vendredi : Matin ________ | Midi ________ | Soir ________',
      'Samedi : Matin ________ | Midi ________ | Soir ________',
      'Dimanche (préparation douce 20 min) : ________________',
      'Placard à écouler en priorité : ______________________',
      '2 repas secours (≤ 10 min) : ________________________',
    ],
    sections: [
      {
        heading: 'Comment l’utiliser',
        body: 'Clique sur « Imprimer / Enregistrer en PDF » ci-dessous pour garder une fiche sur ton réfrigérateur, ou utilise directement le planificateur interactif de l’onglet Alimentation.',
      },
    ],
  },
  {
    id: 'res-tpl-habitudes',
    title: 'Template — Tracker d’habitudes 30 jours',
    category: 'Templates',
    requiredTier: 'essentiel',
    durationLabel: 'Imprimable',
    summary: 'Grille bienveillante pour suivre jusqu’à 5 habitudes socles sans pression de série parfaite.',
    printableChecklist: [
      'Habitude 1 : Un verre d’eau au réveil (☐☐☐☐☐☐☐ × 4 sem.)',
      'Habitude 2 : Une portion de légumes au repas (☐☐☐☐☐☐☐ × 4 sem.)',
      'Habitude 3 : 10–20 min de mouvement doux (☐☐☐☐☐☐☐ × 4 sem.)',
      'Habitude 4 : Pause respiration 2 minutes (☐☐☐☐☐☐☐ × 4 sem.)',
      'Habitude 5 : Routine coucher apaisée (☐☐☐☐☐☐☐ × 4 sem.)',
    ],
    sections: [
      {
        heading: 'Règle d’or',
        body: 'Une case vide n’est jamais un échec : c’est une information sur ton niveau d’énergie ce jour-là. Reprends simplement le lendemain.',
      },
    ],
  },
  {
    id: 'res-guide-placard-afrique-europe',
    title: 'Fiche pratique — Placard malin Afrique & Europe',
    category: 'Fiches pratiques',
    requiredTier: 'essentiel',
    durationLabel: 'Lecture 6 min',
    summary: 'Équivalences simples d’ingrédients abordables selon ton pays pour adapter facilement chaque recette.',
    sections: [
      {
        heading: 'Féculents & céréales interchangeables',
        body: 'Quinoa ↔ fonio, mil ou riz complet · Pomme de terre ↔ patate douce, igname ou manioc vapeur · Semoule ↔ attiéké bien égoutté · Flocons d’avoine ↔ bouillie de mil ou maïs.',
      },
      {
        heading: 'Protéines accessibles',
        body: 'Pois chiches ↔ niébé (haricots) ou lentilles · Saumon ↔ maquereau, sardine ou thon naturel · Poulet ↔ œufs frais ou poisson local grillé.',
      },
      {
        heading: 'Boissons & parfums sans sucre ajouté',
        body: 'Infusion d’hibiscus (bissap) nature ou peu sucrée, gingembre frais, citron vert, menthe, persil, ail, curcuma, kinkeliba.',
      },
    ],
  },
  {
    id: 'res-ebook-mindset',
    title: 'Ebook — Sortir de la culpabilité alimentaire',
    category: 'Ebooks',
    requiredTier: 'transformation',
    durationLabel: 'Lecture 18 min',
    summary: 'Comprendre le cycle restriction–craquage, accueillir les émotions et installer un dialogue intérieur apaisé.',
    sections: [
      {
        heading: 'Pourquoi les régimes stricts fatiguent',
        body: 'Plus une règle est rigide, plus le moindre imprévu est vécu comme une faute. Remplacer l’interdit par le choix conscient apaise durablement la relation à l’assiette.',
      },
      {
        heading: 'La pause de 60 secondes',
        body: 'Avant de manger en dehors des repas, demande-toi doucement : ai-je faim physiquement, suis-je fatiguée, stressée ou simplement en quête de réconfort ? Quelle que soit la réponse, choisis sans te juger.',
      },
      {
        heading: 'Quand demander de l’aide',
        body: 'Si ton rapport à l’alimentation te fait souffrir au quotidien, active le Mode doux dans l’application et rapproche-toi d’un médecin, psychologue ou diététicien spécialisé.',
      },
    ],
  },
  {
    id: 'res-audio-pause',
    title: 'Audio guidé — Relâcher la pression après le travail',
    category: 'Audios',
    requiredTier: 'transformation',
    durationLabel: '4 min · Voix douce',
    summary: 'Séance audio de transition (lecture vocale française intégrée) pour quitter le rythme de la journée.',
    audioScript: [
      'Installe-toi confortablement, les pieds bien posés au sol. Laisse tes épaules descendre doucement.',
      'Inspire lentement par le nez pendant quatre secondes. Un, deux, trois, quatre.',
      'Expire calmement par la bouche pendant six secondes, en relâchant la mâchoire et le front.',
      'Tu n’as rien d’autre à réussir pendant cet instant. Dépose les tâches de la journée à côté de toi.',
      'Prends encore trois respirations lentes. À chaque expiration, autorise ton corps à retrouver son calme.',
      'Remercie-toi d’avoir pris ces quelques minutes pour toi. Tu peux reprendre ta soirée avec légèreté.',
    ],
    sections: [],
  },
  {
    id: 'res-audio-sommeil',
    title: 'Audio guidé — Préparer un sommeil réparateur',
    category: 'Audios',
    requiredTier: 'transformation',
    durationLabel: '5 min · Soir',
    summary: 'Relaxation courte à écouter au lit pour allumer ta lanterne lunaire.',
    audioScript: [
      'La journée se termine. Pose ton téléphone à portée mais sans le regarder.',
      'Scanne doucement ton corps du front jusqu’aux pieds. Relâche les paupières, les joues, la nuque.',
      'Pense à une toute petite chose positive d’aujourd’hui, même un simple sourire ou un moment de calme.',
      'Inspire profondément par le nez, expire longuement. Laisse demain attendre tranquillement demain.',
      'Ton jardin continue de pousser en silence pendant que tu te reposes. Bonne nuit.',
    ],
    sections: [],
  },
  {
    id: 'res-fiche-premium',
    title: 'Guide Premium — Préparer mon bilan individuel',
    category: 'Fiches pratiques',
    requiredTier: 'premium',
    durationLabel: 'Lecture 5 min',
    summary: 'Checklist pour tirer le meilleur de ton premier rendez-vous avec ton intervenant assigné.',
    printableChecklist: [
      'Mes 3 priorités pour les 90 prochains jours',
      'Mon emploi du temps type (matin, midi, soir)',
      'Mes contraintes familiales, budget et matériel à domicile',
      'Mes préférences et aliments à éviter',
      'Les questions pratiques que je souhaite poser',
    ],
    sections: [
      {
        heading: 'Cadre de la séance',
        body: 'Les échanges portent sur l’organisation, les habitudes et l’éducation au bien-être dans la limite des qualifications de l’intervenant. Ils ne constituent pas un acte médical.',
      },
    ],
  },
];

export const COMMUNITY_GROUPS: {
  id: CommunityGroupId;
  name: string;
  description: string;
  premiumOnly?: boolean;
}[] = [
  { id: 'generale', name: 'Communauté générale', description: 'Présentations, encouragements et petites victoires.' },
  { id: 'debutantes', name: 'Débutantes', description: 'Faire ses premiers pas ensemble sans complexe.' },
  { id: 'alimentation', name: 'Alimentation', description: 'Idées d’assiettes, recettes adaptées et astuces budget.' },
  { id: 'activite', name: 'Activité physique', description: 'Partage de séances, marches et motivation douce.' },
  { id: 'organisation', name: 'Organisation', description: 'Menus, courses, routines et vie de famille.' },
  { id: 'defis', name: 'Défis mensuels', description: 'Objectifs collectifs bienveillants du mois en cours.' },
  {
    id: 'premium',
    name: 'Groupe Premium',
    description: 'Cercle privé réservé aux membres de l’accompagnement Premium.',
    premiumOnly: true,
  },
];

export const COMMUNITY_CHARTER: string[] = [
  'Respect et bienveillance dans chaque message et commentaire.',
  'Aucun harcèlement, jugement ou comparaison humiliante des corps.',
  'Aucune promesse médicale, prescription ou recommandation de régime extrême.',
  'Aucune promotion commerciale non autorisée.',
  'Tout contenu inadapté peut être signalé en un clic pour modération.',
];

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    id: 'organiser-repas-semaine',
    title: 'Comment organiser ses repas de la semaine sans y passer le dimanche',
    category: 'Organisation des repas',
    dateLabel: 'Décembre 2026',
    readTime: '5 min',
    author: 'Équipe éditoriale SHAPELIFT',
    image: '/src/assets/images/recipe_bowl_quinoa_1796330988936.jpg',
    excerpt:
      'Une méthode souple en 20 minutes pour réduire la charge mentale du soir tout en respectant ton budget et tes goûts.',
    paragraphs: [
      'Beaucoup de femmes abandonnent la planification des repas parce qu’elles pensent devoir cuisiner 21 plats différents dans des boîtes alignées. En réalité, planifier 4 à 5 repas principaux suffit largement à apaiser toute la semaine.',
      'Commence toujours par regarder ce que tu as déjà dans ton réfrigérateur et ton placard. Choisis ensuite deux recettes rapides que tu connais déjà, une recette à cuisiner en double portion (dahl, soupe, ragoût léger ou riz aux légumes) et une nouvelle idée pour le plaisir.',
      'Génère ta liste de courses regroupée par rayon : fruits et légumes, frais et protéines, épicerie, herbes et épices. Tu évites les allers-retours inutiles et les achats impulsifs liés à la fatigue.',
      'Enfin, garde toujours deux « repas secours » prêts en moins de dix minutes (omelette aux légumes, salade de niébé ou lentilles, tartine complète et œuf). L’imprévu fait partie de la vraie vie.',
    ],
  },
  {
    id: 'reprendre-sport-progressivement',
    title: 'Reprendre le sport progressivement : 4 repères pour durer',
    category: 'Activité physique',
    dateLabel: 'Décembre 2026',
    readTime: '4 min',
    author: 'Équipe éditoriale SHAPELIFT',
    image: '/src/assets/images/program_forme_30_1796327931193.jpg',
    excerpt:
      'Inutile de commencer par une heure intensive. Dix à quinze minutes régulières suffisent pour réveiller ton énergie.',
    paragraphs: [
      'Après une longue pause, le piège le plus courant est de vouloir rattraper le temps perdu dès la première semaine. Résultat : courbatures sévères, fatigue et découragement.',
      'Privilégie trois rendez-vous courts de 12 à 15 minutes dans la semaine : une marche guidée, un circuit doux avec appui et une séance de mobilité. Choisis la variante facile tant que le mouvement n’est pas parfaitement confortable.',
      'Utilise une échelle d’effort ressentie de 1 à 10 : viser 5 à 7 te permet de sentir ton corps travailler tout en restant capable de parler en phrases courtes.',
      'Rappel de sécurité : en cas de reprise post-partum, de douleur articulaire, de maladie ou de doute, demande l’avis d’un professionnel de santé avant de reprendre une activité physique.',
    ],
  },
  {
    id: 'assiette-equilibree-cuisine-africaine',
    title: 'L’assiette équilibrée avec nos plats du quotidien (Afrique & Europe)',
    category: 'Alimentation équilibrée',
    dateLabel: 'Décembre 2026',
    readTime: '6 min',
    author: 'Équipe éditoriale SHAPELIFT',
    image: '/src/assets/images/program_minceur_90_1796327932390.jpg',
    excerpt:
      'Tu n’as pas besoin de renoncer à ta culture alimentaire pour manger équilibré. Quelques ajustements visuels suffisent.',
    paragraphs: [
      'Thiéboudienne, yassa, attiéké, mafé, mil, patate douce, niébé : les cuisines d’Afrique francophone regorgent d’aliments nutritifs, de fibres et de protéines de qualité.',
      'L’erreur fréquente consiste à croire qu’il faut acheter des produits importés coûteux pour prendre soin de soi. En pratique, il suffit d’équilibrer les proportions : augmenter généreusement la part de légumes (chou, carotte, gombo, aubergine, tomate, épinards), garder une belle portion de poisson, volaille, œufs ou haricots, modérer l’huile de cuisson et ajuster le féculent à ta faim.',
      'Dans SHAPELIFT, nos recettes et fiches pratiques incluent des équivalences accessibles pour cuisiner avec ce que tu trouves au marché local, en Afrique comme en Europe.',
    ],
  },
  {
    id: 'construire-routine-sans-pression',
    title: 'Construire une routine qui tient même les jours de fatigue',
    category: 'Habitudes',
    dateLabel: 'Décembre 2026',
    readTime: '4 min',
    author: 'Équipe éditoriale SHAPELIFT',
    image: '/src/assets/images/recipe_smoothie_green_1796330987878.jpg',
    excerpt:
      'Découvre la version « minimum viable » de tes habitudes pour ne jamais rompre le fil quand l’agenda déborde.',
    paragraphs: [
      'Une habitude ne se brise pas parce que tu manques de volonté, mais parce qu’elle demande trop d’énergie les jours difficiles.',
      'Pour chaque rituel, prévois deux versions : une version confortable (ex. 15 min de séance) et une version minimale (ex. 2 min de respiration ou d’étirements). Les jours chargés, choisis la version minimale avec fierté.',
      'La continuité douce crée une identité durable : celle d’une femme qui prend soin d’elle, même au cœur d’un quotidien bien rempli.',
    ],
  },
  {
    id: 'sommeil-et-bien-etre-feminin',
    title: 'Pourquoi le sommeil est le pilier discret de ta régularité',
    category: 'Bien-être féminin',
    dateLabel: 'Décembre 2026',
    readTime: '4 min',
    author: 'Équipe éditoriale SHAPELIFT',
    image: '/src/assets/images/recipe_soup_veloute_1796330989879.jpg',
    excerpt:
      'Fatigue accumulée, envies sucrées et manque d’élan sont souvent liés. Trois gestes simples pour apaiser tes soirées.',
    paragraphs: [
      'Lorsque les nuits sont trop courtes, la concentration baisse et la motivation à cuisiner ou bouger s’effrite rapidement. Prendre soin de son repos n’est pas un luxe, c’est la base.',
      'Essaie un dîner digeste, une tisane ou un verre d’eau calme, puis 20 minutes loin des écrans lumineux avant de te coucher.',
      'Dans Mon Jardin, chaque soirée apaisée allume ta lanterne lunaire : un rappel visuel que le repos fait pleinement partie de ta progression.',
    ],
  },
];

export const FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'Est-ce que SHAPELIFT est un régime ou un suivi médical ?',
    answer:
      'Non. SHAPELIFT est une plateforme éducative d’accompagnement des habitudes de vie (alimentation apaisée, mouvement progressif, organisation et bien-être). Elle ne remplace pas un médecin, un diététicien ou une sage-femme, et ne propose ni diagnostic ni prescription.',
  },
  {
    question: 'Comment fonctionne le paiement en Afrique francophone et en Europe ?',
    answer:
      'L’architecture est conçue pour afficher les tarifs en Euros (€) et en Francs CFA (FCFA) et se connecter aux prestataires de paiement choisis par SHAPELIFT (carte bancaire, Mobile Money selon les pays via Stripe, FedaPay, CinetPay, Paystack ou plateforme externe). Après commande validée, ton accès est activé par code unique ou attribution par e-mail.',
  },
  {
    question: 'Je suis complètement débutante en sport, est-ce adapté ?',
    answer:
      'Oui. Toutes les séances se font à la maison, sans matériel obligatoire, avec une variante facile et une variante plus active à chaque exercice, ainsi qu’un arrêt libre à tout moment.',
  },
  {
    question: 'Qu’est-ce que le Mode doux ?',
    answer:
      'Le Mode doux est activable à l’inscription ou dans tes réglages. Il masque toutes les valeurs énergétiques (kcal), poids et mensurations, et désactive les séances les plus intenses. Il est particulièrement pensé pour les personnes souhaitant zéro chiffre, en reprise post-partum ou avec antécédents de troubles alimentaires (avec avis médical recommandé).',
  },
  {
    question: 'Mes notes de journal et mes repas sont-ils privés ?',
    answer:
      'Oui, strictement privés. Ton journal personnel, tes check-ins, ton journal alimentaire et tes bilans ne sont accessibles qu’à toi. Les administrateurs ne voient jamais tes notes privées ni tes données individuelles de santé. Tu peux tout exporter en JSON ou supprimer définitivement ton compte en un clic.',
  },
  {
    question: 'Puis-je utiliser l’application sur mon téléphone comme une vraie app ?',
    answer:
      'Oui. SHAPELIFT est une PWA (Progressive Web App) installable directement sur l’écran d’accueil Android et iPhone, avec accès hors ligne à tes recettes, ton menu et ta liste de courses, puis synchronisation automatique au retour du réseau.',
  },
  {
    question: 'Que se passe-t-il après les 90 jours de l’offre TRANSFORMATION ?',
    answer:
      'Tu conserves l’autonomie acquise et tu peux, si tu le souhaites, rejoindre librement le SHAPELIFT CLUB (abonnement mensuel facultatif et résiliable à tout moment) pour continuer à profiter des défis, de la communauté et des nouvelles recettes.',
  },
  {
    question: 'Comment fonctionne l’offre PREMIUM ?',
    answer:
      'En plus de tout le contenu Transformation, Premium donne accès à un espace dédié pour demander des rendez-vous individuels (bilan initial, suivi, bilan final) et consulter tes comptes rendus partagés. Les qualifications des intervenants et les disponibilités exactes sont précisées avant toute souscription.',
  },
];

export const LEGAL_DOCUMENTS: Record<
  LegalDocId,
  { title: string; updatedAt: string; sections: { heading: string; body: string }[] }
> = {
  mentions: {
    title: 'Mentions légales',
    updatedAt: 'Modèle à compléter avant lancement commercial',
    sections: [
      {
        heading: 'Éditeur de la plateforme',
        body: 'Nom de la marque : SHAPELIFT. Raison sociale / Forme juridique : [À COMPLÉTER]. Adresse du siège : [À COMPLÉTER]. Numéro d’immatriculation (RCCM / SIRET) : [À COMPLÉTER]. Responsable de publication : [À COMPLÉTER]. E-mail de contact : contact.shapelift@gmail.com.',
      },
      {
        heading: 'Hébergement',
        body: 'Application web hébergée sur [À COMPLÉTER : ex. Vercel Inc. / Render]. Base de données et authentification : [À COMPLÉTER : Firebase / Supabase, selon la configuration retenue].',
      },
      {
        heading: 'Propriété intellectuelle',
        body: 'L’ensemble des textes, programmes, recettes, visuels, logos et éléments de l’interface SHAPELIFT sont protégés par le droit d’auteur. Toute reproduction non autorisée est interdite.',
      },
    ],
  },
  cgv: {
    title: 'Conditions Générales de Vente (CGV)',
    updatedAt: 'Modèle initial à faire valider juridiquement',
    sections: [
      {
        heading: 'Objet et offres',
        body: 'Les présentes CGV encadrent la vente des offres numériques SHAPELIFT (Essentiel 30 jours, Transformation 90 jours, Premium 90 jours et abonnement Shapelift Club). Les prix affichés en euros ou en FCFA sont indicatifs jusqu’à confirmation sur la page du prestataire de paiement.',
      },
      {
        heading: 'Paiement et activation',
        body: 'Le règlement s’effectue via un prestataire de paiement externe sécurisé. Aucune donnée bancaire n’est stockée par SHAPELIFT. L’accès est activé uniquement après validation confirmée du paiement (via code d’accès unique, attribution par e-mail ou webhook vérifié côté serveur).',
      },
      {
        heading: 'Offre Premium',
        body: 'Les modalités de réservation, de report et les limites des interventions humaines de l’offre Premium sont précisées avant validation de la commande.',
      },
    ],
  },
  cgu: {
    title: 'Conditions Générales d’Utilisation (CGU)',
    updatedAt: 'Décembre 2026',
    sections: [
      {
        heading: 'Accès et âge minimum',
        body: 'La plateforme SHAPELIFT est strictement réservée aux personnes majeures (18 ans et plus). Le compte est personnel et ne doit pas être partagé.',
      },
      {
        heading: 'Utilisation loyale et communauté',
        body: 'Les membres s’engagent à respecter la charte communautaire (respect, bienveillance, absence de conseils médicaux dangereux ou de harcèlement). SHAPELIFT se réserve le droit de modérer ou suspendre tout contenu ou compte non conforme.',
      },
      {
        heading: 'Disponibilité',
        body: 'SHAPELIFT met tout en œuvre pour assurer la continuité du service, y compris un mode hors ligne limité pour les recettes et la liste de courses, sans obligation de résultat en cas de maintenance ou d’incident réseau.',
      },
    ],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    updatedAt: 'Décembre 2026',
    sections: [
      {
        heading: 'Données collectées',
        body: 'Compte : prénom, adresse e-mail, pays. Préférences : objectif, moment préféré, régime, allergies, rappels. Suivi privé : check-ins quotidiens, séances, journal alimentaire, menus, liste de courses, bilans hebdomadaires et journal personnel.',
      },
      {
        heading: 'Séparation stricte et sécurité',
        body: 'Les journaux personnels, check-ins, repas et bilans sont strictement réservés à leur propriétaire grâce aux règles de sécurité de la base de données. L’administrateur ne consulte jamais les notes personnelles, humeurs ou données de santé individuelles.',
      },
      {
        heading: 'Tes droits (RGPD & lois applicables)',
        body: 'Tu disposes d’un droit d’accès, de rectification, de portabilité (export JSON complet en un clic dans Moi > Réglages) et d’effacement définitif (suppression complète du compte et des données). Contact : contact.shapelift@gmail.com.',
      },
    ],
  },
  cookies: {
    title: 'Politique de cookies',
    updatedAt: 'Décembre 2026',
    sections: [
      {
        heading: 'Stockage technique uniquement',
        body: 'SHAPELIFT utilise uniquement des cookies et espaces de stockage local (localStorage / cache PWA) strictement nécessaires à la connexion, au thème clair/sombre, au fonctionnement hors ligne et à la synchronisation des actions.',
      },
      {
        heading: 'Absence de publicité tierce',
        body: 'Aucun cookie publicitaire ni traceur de revente de données n’est déposé sur la plateforme. Si un outil d’audience soumis à consentement est ajouté ultérieurement, un bandeau de choix sera affiché au préalable.',
      },
    ],
  },
  remboursement: {
    title: 'Politique de remboursement',
    updatedAt: 'Modèle initial à valider avant lancement',
    sections: [
      {
        heading: 'Contenus numériques',
        body: 'Conformément à la réglementation applicable (notamment en Europe), le délai de rétractation de 14 jours peut ne pas s’appliquer aux contenus numériques immédiatement fournis avec ton accord exprès avant la fin du délai. Précise ici ta politique commerciale exacte : [À COMPLÉTER].',
      },
      {
        heading: 'Demande de remboursement',
        body: 'En cas de double facturation, d’erreur technique ou de demande couverte par ta garantie commerciale, écris à contact.shapelift@gmail.com avec la référence de commande.',
      },
    ],
  },
  abonnements: {
    title: 'Informations sur les abonnements',
    updatedAt: 'Décembre 2026',
    sections: [
      {
        heading: 'Formules uniques vs. Shapelift Club',
        body: 'Les offres Essentiel (30 jours), Transformation (90 jours) et Premium (90 jours) sont des accès à durée déterminée sans prélèvement automatique surprise. L’offre Shapelift Club est un abonnement mensuel facultatif.',
      },
      {
        heading: 'Résiliation',
        body: 'L’abonnement mensuel Shapelift Club peut être arrêté à tout moment avant la date de renouvellement depuis le lien de gestion du prestataire de paiement ou par simple demande à contact.shapelift@gmail.com.',
      },
    ],
  },
  sante: {
    title: 'Avertissement santé & sport',
    updatedAt: 'Décembre 2026',
    sections: [
      {
        heading: 'Contenu éducatif uniquement',
        body: 'Les programmes, recettes, séances guidées, ressources et réponses du Coach IA SHAPELIFT ont une vocation exclusivement éducative et de bien-être. Ils ne constituent ni un avis médical, ni un diagnostic, ni un traitement, ni une prescription diététique.',
      },
      {
        heading: 'Précautions particulières',
        body: 'Consulte impérativement un médecin, une sage-femme ou un professionnel de santé qualifié avant de débuter en cas de grossesse, post-partum récent, maladie chronique, traitement médical, blessure, douleur inhabituelle ou antécédents de troubles alimentaires.',
      },
      {
        heading: 'Sécurité pendant l’effort',
        body: 'Écoute toujours ton corps. En cas de douleur vive, gêne respiratoire, vertige ou malaise, interromps immédiatement la séance et consulte un professionnel de santé.',
      },
    ],
  },
};

export const AFRICAN_EUROPEAN_COUNTRIES: string[] = [
  'Bénin',
  'Belgique',
  'Burkina Faso',
  'Cameroun',
  'Canada',
  'Congo (Brazzaville)',
  'Congo (RDC)',
  'Côte d’Ivoire',
  'France',
  'Gabon',
  'Guinée',
  'Luxembourg',
  'Madagascar',
  'Mali',
  'Maroc',
  'Niger',
  'Sénégal',
  'Suisse',
  'Togo',
  'Tunisie',
  'Autre pays',
];
