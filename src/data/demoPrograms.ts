import { ProgramBundle, ProgramId } from '../types/app';

export const HEALTH_NOTICE_TEXT =
  'Ce programme s’adresse aux adultes et ne remplace pas l’avis d’un médecin ou d’un diététicien. Demande conseil en cas de grossesse, de maladie, de traitement ou d’antécédents de troubles alimentaires.';

export const PROGRAM_META: Record<
  ProgramId,
  {
    id: ProgramId;
    title: string;
    shortTitle: string;
    durationLabel: string;
    tagline: string;
    image: string;
    highlights: string[];
  }
> = {
  'objectif-forme-30': {
    id: 'objectif-forme-30',
    title: 'Objectif Forme — 30 jours',
    shortTitle: 'Objectif Forme 30 J',
    durationLabel: '30 jours · Missions quotidiennes',
    tagline: 'Retrouver énergie, mobilité douce et régularité jour après jour.',
    image: '/src/assets/images/program_forme_30_1796327931193.jpg',
    highlights: [
      'Une mission claire par jour (10 à 20 minutes)',
      'Circuits doux et variantes adaptées à ton énergie',
      'Rituels d’hydratation, de respiration et de sommeil',
    ],
  },
  'minceur-maison-90': {
    id: 'minceur-maison-90',
    title: 'Minceur Maison — 3 mois',
    shortTitle: 'Minceur Maison 3 M',
    durationLabel: '12 semaines · Habitudes durables',
    tagline: 'Apaiser le rapport à l’assiette et ancrer des habitudes sereines sans chiffres.',
    image: '/src/assets/images/program_minceur_90_1796327932390.jpg',
    highlights: [
      'Une intention par semaine pour avancer sans pression',
      'Repères d’assiette équilibrée et cuisine maison simple',
      'Mouvement progressif respectueux de ton rythme',
    ],
  },
};

export const DEMO_PROGRAMS: Record<ProgramId, ProgramBundle> = {
  'objectif-forme-30': {
    programId: 'objectif-forme-30',
    title: 'Objectif Forme — 30 jours',
    subtitle: 'À ton rythme, pas à pas',
    version: 1,
    dailyMessages: [
      'Aujourd’hui, célèbre le simple fait de prendre dix minutes rien que pour toi.',
      'Ton corps n’est pas une machine : écoute sa météo du jour avec douceur.',
      'Boire un grand verre d’eau fraîche dès le réveil réveille tout ton jardin intérieur.',
      'Un pas calme vaut mille élans forcés. Tu construis ta régularité.',
      'Respire profondément avant ton repas : la sérénité aide aussi à bien digérer.',
      'Si ton énergie est basse aujourd’hui, choisis la variante douce : elle compte tout autant.',
      'Accorde-toi ton jour de repos offert cette semaine : le jardin pousse aussi quand il se repose.',
    ],
    days: [
      {
        day: 1,
        title: 'Premier éveil en douceur',
        sessionTitle: 'Réveil articulaire & mobilité du matin',
        durationMin: 12,
        intensity: 'douce',
        gentleAlternativeTitle: 'Étirements assis & respiration lente',
        gentleDurationMin: 10,
        nutritionFocus: 'Ajoute une portion de légumes colorés ou un fruit frais à ton repas du midi.',
        hydrationTip: 'Un verre d’eau tiède ou citronnée au réveil, puis garde une carafe près de toi.',
        mindfulnessTip: 'Prends 2 minutes de respiration guidée avant d’ouvrir tes notifications.',
      },
      {
        day: 2,
        title: 'Ancrage & posture',
        sessionTitle: 'Circuit A — Douceur tonique (assis-debout, pompes au mur)',
        durationMin: 15,
        intensity: 'moderee',
        gentleAlternativeTitle: 'Marche douce à la maison & mobilité d’épaules',
        gentleDurationMin: 12,
        nutritionFocus: 'Prends le temps de mastiquer lentement lors de ton dîner.',
        hydrationTip: 'Une tisane réconfortante en milieu d’après-midi.',
        mindfulnessTip: 'Note une petite chose dont tu es fière aujourd’hui.',
      },
      {
        day: 3,
        title: 'Souffle et fluidité',
        sessionTitle: 'Marche guidée rythmée en intérieur ou extérieur',
        durationMin: 18,
        intensity: 'douce',
        gentleAlternativeTitle: 'Balade tranquille à ton allure naturelle',
        gentleDurationMin: 12,
        nutritionFocus: 'Compose une assiette simple avec des protéines de qualité et des fibres.',
        hydrationTip: 'Bois selon ta soif tout au long de la journée.',
        mindfulnessTip: 'Éteins les écrans 30 minutes avant de dormir ce soir.',
      },
      {
        day: 4,
        title: 'Stabilité du centre',
        sessionTitle: 'Circuit B — Gainage incliné & ponts fessiers',
        durationMin: 16,
        intensity: 'moderee',
        gentleAlternativeTitle: 'Mobilité du bassin & respiration abdominale',
        gentleDurationMin: 10,
        nutritionFocus: 'Prépare une collation saine à base de fruits frais ou d’amandes.',
        hydrationTip: 'Ajoute une feuille de menthe fraîche dans ton eau.',
        mindfulnessTip: 'Offre-toi trois grandes inspirations par le nez entre deux tâches.',
      },
      {
        day: 5,
        title: 'Élan lumineux',
        sessionTitle: 'Circuit C — Élévations de talons & oiseau-chien',
        durationMin: 15,
        intensity: 'moderee',
        gentleAlternativeTitle: 'Ouverture thoracique & étirements du dos',
        gentleDurationMin: 10,
        nutritionFocus: 'Privilégie des herbes aromatiques pour parfumer ton plat du soir.',
        hydrationTip: 'Une grande tasse d’infusion après le dîner.',
        mindfulnessTip: 'Observe comment ton énergie évolue sans te juger.',
      },
      {
        day: 6,
        title: 'Mouvement joyeux',
        sessionTitle: 'Marche active & déverrouillage des hanches',
        durationMin: 20,
        intensity: 'douce',
        gentleAlternativeTitle: 'Étirements libres sur ta musique préférée',
        gentleDurationMin: 10,
        nutritionFocus: 'Découvre un légume de saison cuisiné simplement.',
        hydrationTip: 'Garde un verre d’eau près de ton espace de détente.',
        mindfulnessTip: 'Savoure un moment sans montre ni chronomètre.',
      },
      {
        day: 7,
        title: 'Jardin au repos',
        sessionTitle: 'Journée de récupération & respiration profonde',
        durationMin: 8,
        intensity: 'douce',
        gentleAlternativeTitle: 'Respiration cohérente 2 minutes',
        gentleDurationMin: 5,
        nutritionFocus: 'Écoute ta faim réelle et fais-toi un repas chaud réconfortant.',
        hydrationTip: 'Tisane du soir à la camomille ou verveine.',
        mindfulnessTip: 'Célèbre ta première semaine complète avec bienveillance.',
      },
    ],
  },
  'minceur-maison-90': {
    programId: 'minceur-maison-90',
    title: 'Minceur Maison — 3 mois',
    subtitle: 'Apaiser, nourrir et durer sans pression',
    version: 1,
    dailyMessages: [
      'Prendre soin de soi est un jardin que l’on arrose un peu chaque jour, sans jamais le brusquer.',
      'Oublie les calculs : écoute la sensation agréable d’être rassasiée avec légèreté.',
      'Le mouvement qui fait du bien est celui que tu as envie de retrouver demain.',
      'Un dîner plus léger et un coucher apaisé préparent un matin plein d’élan.',
      'Même si hier n’était pas parfait, aujourd’hui est une terre neuve.',
    ],
    weeks: [
      {
        week: 1,
        title: 'Semaine 1 — Poser des fondations apaisées',
        intention: 'Observer tes rythmes de faim, boire selon ta soif et marcher 10 minutes par jour.',
        focusPillars: [
          'Un repas pris assise et sans écran par jour',
          'Marche douce ou étirements 3 fois cette semaine',
          'Routine de coucher régulière à ton heure',
        ],
      },
      {
        week: 2,
        title: 'Semaine 2 — Mettre de la couleur dans l’assiette',
        intention: 'Ajouter une touche de végétal frais à chaque repas sans restriction.',
        focusPillars: [
          'Demi-assiette de légumes ou crudités au déjeuner',
          'Circuit doux du matin 2 fois cette semaine',
          '2 minutes de respiration lors des envies de grignotage émotionnel',
        ],
      },
      {
        week: 3,
        title: 'Semaine 3 — Retrouver l’élan corporel',
        intention: 'Installer deux rendez-vous mouvement plaisir dans ton agenda.',
        focusPillars: [
          'Séance de mobilité douce ou circuit avec appui',
          'Collation préparée à l’avance avec des aliments bruts',
          'Hydratation régulière tout au long de l’après-midi',
        ],
      },
      {
        week: 4,
        title: 'Semaine 4 — Ancrer et célébrer le premier mois',
        intention: 'Faire le bilan de ton énergie et choisir tes rituels préférés pour le mois suivant.',
        focusPillars: [
          'Bilan doux d’énergie et de sommeil',
          'Un jour de repos assumé et savouré',
          'Recette maison plaisir partagée ou savourée lentement',
        ],
      },
    ],
    days: [
      {
        day: 1,
        title: 'Semaine 1 · Jour 1 — Commencer en paix',
        sessionTitle: 'Marche d’éveil & respiration de transition',
        durationMin: 12,
        intensity: 'douce',
        gentleAlternativeTitle: 'Respiration guidée & étirements cervicaux',
        gentleDurationMin: 8,
        nutritionFocus: 'Prends le temps de regarder et sentir ton repas avant la première bouchée.',
        hydrationTip: 'Un verre d’eau à température ambiante entre les repas.',
        mindfulnessTip: 'Aucune perfection attendue aujourd’hui : observe simplement ce qui te fait du bien.',
      },
      {
        day: 2,
        title: 'Semaine 1 · Jour 2 — Bouger avec légèreté',
        sessionTitle: 'Circuit A doux — Assise-debout & mobilité des bras',
        durationMin: 14,
        intensity: 'douce',
        gentleAlternativeTitle: 'Mobilisation douce sur chaise',
        gentleDurationMin: 10,
        nutritionFocus: 'Intègre une belle source de protéines et des légumes cuits à la vapeur douce.',
        hydrationTip: 'Prépare une carafe d’eau infusée aux rondelles de citron ou concombre.',
        mindfulnessTip: 'Relâche tes épaules et desserre ta mâchoire pendant 30 secondes.',
      },
    ],
  },
};

export function getMissionForDay(bundle: ProgramBundle, dayNumber: number) {
  const index = (Math.max(1, dayNumber) - 1) % bundle.days.length;
  const base = bundle.days[index];
  return {
    ...base,
    day: dayNumber,
  };
}

export function getWeekForDay(bundle: ProgramBundle, dayNumber: number) {
  if (!bundle.weeks || bundle.weeks.length === 0) return null;
  const weekIdx = Math.floor((Math.max(1, dayNumber) - 1) / 7) % bundle.weeks.length;
  return bundle.weeks[weekIdx];
}
