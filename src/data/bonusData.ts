import { BonusItem } from '../types/app';

export const BONUS_LIBRARY: BonusItem[] = [
  {
    id: 'laure-ep-1',
    unlockDay: 1,
    category: 'serie-laure',
    title: 'Laure — Reprendre le contrôle · Épisode 1 : Le matin sans pression',
    subtitle: 'Premier épisode de notre série audio-récit sur le lâcher-prise et la régularité.',
    durationLabel: '4 min',
    isFictionalSeries: true,
    aiNotice: 'Personnage fictif créé avec l’IA',
    chapters: [
      {
        title: 'Poser le réveil autrement',
        durationLabel: '2 min',
        summary: 'Laure raconte comment elle a arrêté les listes impossibles pour choisir un seul petit geste du matin.',
        audioScript: [
          'Pendant longtemps, Laure croyait qu’une bonne journée devait commencer par une heure de sport parfaite et un petit-déjeuner millimétré.',
          'À la moindre fatigue, elle abandonnait toute la semaine en se disant qu’elle recommencerait lundi.',
          'Ce matin-là, elle a simplement bu un grand verre d’eau près de la fenêtre et étiré ses épaules pendant trois minutes. Et c’était déjà suffisant pour changer la couleur de sa journée.',
        ],
      },
      {
        title: 'Le déclic de la constance douce',
        durationLabel: '2 min',
        summary: 'Pourquoi faire un tout petit pas les jours gris protège ton élan.',
        audioScript: [
          'En sortant marcher dix minutes après le déjeuner, Laure a compris une règle essentielle : la douceur n’est pas l’ennemie de la constance, c’est son secret.',
          'Tu n’as pas besoin de tout réussir aujourd’hui. Juste de rester présente à toi-même avec tendresse.',
        ],
      },
    ],
  },
  {
    id: 'bonus-batch-doux',
    unlockDay: 2,
    category: 'atelier-cuisine',
    title: 'Atelier cuisine — Préparer 3 bases simples en 25 minutes',
    subtitle: 'Organiser tes repas de semaine sans passer ton dimanche en cuisine.',
    durationLabel: '5 min',
    chapters: [
      {
        title: 'La méthode des 3 bocaux du jardin',
        durationLabel: '5 min',
        summary: 'Une céréale cuite, deux légumes rôtis et une sauce tahini-citron pour composer cinq assiettes variées.',
        audioScript: [
          'Pendant que le quinoa cuit doucement 12 minutes, coupe deux courgettes et une patate douce avec un filet d’huile d’olive.',
          'Dans un petit pot, mélange deux cuillères de tahini, du jus de citron et un peu d’eau tiède. Tu viens de gagner de la sérénité pour trois repas.',
        ],
      },
    ],
  },
  {
    id: 'laure-ep-2',
    unlockDay: 4,
    category: 'serie-laure',
    title: 'Laure — Reprendre le contrôle · Épisode 2 : Apaiser la faim émotionnelle',
    subtitle: 'Quand la fatigue de 17 heures appelle le réconfort, comment s’écouter sans culpabiliser.',
    durationLabel: '5 min',
    isFictionalSeries: true,
    aiNotice: 'Personnage fictif créé avec l’IA',
    chapters: [
      {
        title: 'La pause des deux minutes avant le placard',
        durationLabel: '5 min',
        summary: 'Laure teste la respiration 4-6 avant de choisir si elle a faim ou besoin de calme.',
        audioScript: [
          '17h15, fin d’une réunion tendue. Comme d’habitude, Laure ouvre le placard presque par réflexe.',
          'Au lieu de se gronder, elle pose sa main sur sa poitrine, inspire quatre secondes et expire six secondes pendant trois cycles.',
          'Parfois elle prend une poignée d’amandes et une pomme avec plaisir. Parfois elle réalise qu’elle avait surtout besoin de s’asseoir cinq minutes au calme.',
        ],
      },
    ],
  },
  {
    id: 'bonus-sommeil-lanterne',
    unlockDay: 7,
    category: 'respiration',
    title: 'Rituel audio du soir — Déposer la journée',
    subtitle: 'Détente musculaire progressive de 4 minutes pour préparer le sommeil.',
    durationLabel: '4 min',
    chapters: [
      {
        title: 'Relâcher les épaules et la mâchoire',
        durationLabel: '4 min',
        summary: 'Un scan corporel court avant d’allumer ta lanterne lunaire.',
        audioScript: [
          'Installe-toi confortablement, téléphone posé à côté de toi.',
          'Laisse tes épaules s’éloigner doucement de tes oreilles. Desserre les dents et laisse ta langue reposer au fond du palais.',
          'À chaque longue expiration, imagine que tu déposes tout ce qui n’a plus besoin d’être porté ce soir.',
        ],
      },
    ],
  },
  {
    id: 'laure-ep-3',
    unlockDay: 10,
    category: 'serie-laure',
    title: 'Laure — Reprendre le contrôle · Épisode 3 : Revenir après une pause',
    subtitle: 'Après quatre jours chargés sans séance, Laure retrouve son jardin intact.',
    durationLabel: '5 min',
    isFictionalSeries: true,
    aiNotice: 'Personnage fictif créé avec l’IA',
    chapters: [
      {
        title: 'Zéro culpabilité au retour',
        durationLabel: '5 min',
        summary: 'Pourquoi aucune plante ne meurt jamais dans ton parcours.',
        audioScript: [
          'Entre un déplacement et un gros rhume, Laure n’a rien coché pendant quatre jours.',
          'En rouvrant son jardin, elle s’attendait presque à une punition. À la place, ses fleurs étaient toujours là, prêtes à boire une goutte d’eau.',
          'Reprendre le contrôle, ce n’est jamais repartir à zéro : c’est continuer exactement là où tu es aujourd’hui.',
        ],
      },
    ],
  },
];
