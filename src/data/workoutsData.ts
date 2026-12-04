import { WorkoutCircuit } from '../types/app';

export const WORKOUT_CIRCUITS: WorkoutCircuit[] = [
  {
    id: 'circuit-a',
    title: 'Circuit A — Douceur tonique',
    subtitle: 'Jambes, haut du corps et posture avec appui sécurisé',
    category: 'circuit',
    durationMin: 15,
    intensity: 'moderee',
    gentleFriendly: true,
    exercises: [
      {
        id: 'a-assis-debout',
        name: 'Assis-debout sur chaise',
        durationSec: 40,
        restSec: 20,
        instructions:
          'Assise au bord d’une chaise stable, pieds ancrés au sol. Pousse dans tes talons pour te lever doucement, puis reviens t’asseoir sans te laisser tomber.',
        easyVariant: 'Utilise un coussin sur la chaise ou pose légèrement les mains sur les cuisses.',
        hardVariant: 'Effleure à peine l’assise sans t’asseoir complètement et garde les bras tendus devant toi.',
      },
      {
        id: 'a-pompes-mur',
        name: 'Pompes contre le mur',
        durationSec: 40,
        restSec: 20,
        instructions:
          'Mains à plat contre le mur à hauteur d’épaules, corps gainé sans creuser le bas du dos. Fléchis les coudes vers le bas puis repousse calmement.',
        easyVariant: 'Rapproche tes pieds du mur pour diminuer l’inclinaison.',
        hardVariant: 'Réalise le mouvement mains posées sur le rebord solide d’un comptoir ou d’une table basse.',
        intense: true,
      },
      {
        id: 'a-talons',
        name: 'Élévations de talons avec appui',
        durationSec: 35,
        restSec: 20,
        instructions:
          'Main posée sur le dossier d’une chaise ou le mur. Monte doucement sur la pointe des pieds en grandissant ta colonne, puis redescends en freinant.',
        easyVariant: 'Monte à mi-hauteur avec les deux mains en appui confortable.',
        hardVariant: 'Marque une pause de 2 secondes tout en haut avant de redescendre lentement.',
      },
      {
        id: 'a-pont-fessier',
        name: 'Ponts fessiers au sol',
        durationSec: 45,
        restSec: 20,
        instructions:
          'Allongée sur le dos, genoux pliés, pieds près du bassin. Expire en soulevant doucement les hanches sans cambrer, puis déroule le dos vertèbre par vertèbre.',
        easyVariant: 'Soulève le bassin de quelques centimètres seulement en gardant une respiration ample.',
        hardVariant: 'Maintiens 3 secondes en haut ou fais de petits battements contrôlés.',
        intense: true,
      },
    ],
  },
  {
    id: 'circuit-b',
    title: 'Circuit B — Centre & Stabilité',
    subtitle: 'Gainage respectueux du dos, fessiers et ancrage profond',
    category: 'circuit',
    durationMin: 14,
    intensity: 'moderee',
    gentleFriendly: true,
    exercises: [
      {
        id: 'b-gainage-incline',
        name: 'Gainage incliné sur appui',
        durationSec: 35,
        restSec: 20,
        instructions:
          'Mains ou avant-bras contre le mur ou une table stable. Aligne tête, épaules et talons en rentrant doucement le nombril à l’expiration.',
        easyVariant: 'Reste debout face au mur à faible angle et concentre-toi sur l’expiration lente.',
        hardVariant: 'Place tes mains sur une marche basse ou au sol sur les genoux.',
        intense: true,
      },
      {
        id: 'b-oiseau-chien',
        name: 'Oiseau-chien (Bird-Dog)',
        durationSec: 45,
        restSec: 20,
        instructions:
          'À quatre pattes sur un tapis, dos neutre. Allonge une jambe vers l’arrière et éventuellement le bras opposé devant toi en gardant le bassin stable.',
        easyVariant: 'Fais glisser uniquement le bout d’un pied au sol puis alterne sans lever le bras.',
        hardVariant: 'Maintiens l’extension 3 secondes de chaque côté sans laisser les hanches tourner.',
      },
      {
        id: 'b-fentes-appui',
        name: 'Fentes arrière avec chaise',
        durationSec: 40,
        restSec: 20,
        instructions:
          'Debout près d’une chaise pour garder l’équilibre. Recule un pied loin derrière, fléchis doucement les deux genoux, puis reviens au centre.',
        easyVariant: 'Recule simplement le pied sans descendre profondément.',
        hardVariant: 'Enchaîne les répétitions fluides sans reposer le pied au milieu.',
        intense: true,
      },
      {
        id: 'b-chat-vache',
        name: 'Mobilité dos creux / dos rond',
        durationSec: 45,
        restSec: 15,
        instructions:
          'À quatre pattes ou assise mains sur les genoux : arrondis le dos à l’expiration, puis ouvre doucement la poitrine à l’inspiration.',
        easyVariant: 'Amplitude très douce, assise sur une chaise confortable.',
        hardVariant: 'Ajoute des cercles lents du bassin pour libérer les lombaires.',
      },
    ],
  },
  {
    id: 'circuit-c',
    title: 'Circuit C — Élan & Équilibre',
    subtitle: 'Enchaînement fluide jambes, dos et respiration active',
    category: 'circuit',
    durationMin: 16,
    intensity: 'moderee',
    gentleFriendly: false,
    exercises: [
      {
        id: 'c-assis-debout-rythme',
        name: 'Assis-debout fluide',
        durationSec: 45,
        restSec: 20,
        instructions:
          'Enchaîne les montées et descentes avec contrôle, en gardant les genoux alignés avec les orteils et le souffle régulier.',
        easyVariant: 'Ralentis le tempo et prends 1 seconde de pause assise à chaque répétition.',
        hardVariant: 'Ajoute une montée sur pointes de pieds en arrivant debout.',
        intense: true,
      },
      {
        id: 'c-tirage-serviette',
        name: 'Ouverture du dos avec serviette',
        durationSec: 40,
        restSec: 15,
        instructions:
          'Debout, tiens une serviette ou un foulard tendu devant toi, puis ramène-le vers la poitrine en serrant doucement les omoplates.',
        easyVariant: 'Garde les bras plus bas et sans tension excessive dans la nuque.',
        hardVariant: 'Incline légèrement le buste vers l’avant dos droit pour engager davantage le haut du dos.',
      },
      {
        id: 'c-pont-maintien',
        name: 'Pont fessier maintenu',
        durationSec: 40,
        restSec: 20,
        instructions:
          'Monte le bassin en douceur et garde la posture quelques respirations complètes en relâchant la nuque au sol.',
        easyVariant: 'Redescends le bassin entre chaque respiration profonde.',
        hardVariant: 'Soulève alternativement un talon du sol tout en gardant les hanches stables.',
        intense: true,
      },
      {
        id: 'c-equilibre',
        name: 'Équilibre & marche sur place lente',
        durationSec: 45,
        restSec: 15,
        instructions:
          'Lève un genou doucement devant toi en fixant un point calme, puis change de jambe avec légèreté.',
        easyVariant: 'Garde les deux doigts posés sur le dossier d’une chaise.',
        hardVariant: 'Maintiens 5 secondes par jambe en déroulant les bras vers le ciel.',
      },
    ],
  },
  {
    id: 'base-eveil',
    title: 'Exercices de base — Réveil doux',
    subtitle: 'Mobilité articulaire accessible à tout moment de la journée',
    category: 'base',
    durationMin: 10,
    intensity: 'douce',
    gentleFriendly: true,
    exercises: [
      {
        id: 'base-nuque',
        name: 'Détente nuque & épaules',
        durationSec: 45,
        restSec: 10,
        instructions:
          'Dessine de grands cercles lents avec tes épaules vers l’arrière, puis incline doucement l’oreille vers chaque épaule.',
        easyVariant: 'Reste assise, dos calé contre le dossier, en respirant calmement.',
        hardVariant: 'Ajoute de grands cercles complets avec les bras tendus sur les côtés.',
      },
      {
        id: 'base-thorax',
        name: 'Ouverture thoracique debout',
        durationSec: 45,
        restSec: 10,
        instructions:
          'Ouvre les bras en grand à l’inspiration comme pour embrasser l’air, puis enroule les épaules devant toi à l’expiration.',
        easyVariant: 'Garde les coudes fléchis près du corps si tes épaules sont sensibles.',
        hardVariant: 'Associe le mouvement à une flexion légère des genoux.',
      },
      {
        id: 'base-hanches',
        name: 'Déverrouillage des hanches',
        durationSec: 45,
        restSec: 10,
        instructions:
          'Mains sur les hanches, dessine de grands cercles souples et lents dans un sens puis dans l’autre.',
        easyVariant: 'Cercles plus petits et très lents sans forcer.',
        hardVariant: 'Enchaîne avec de grands pas chassés souples de droite à gauche.',
      },
      {
        id: 'base-respiration',
        name: 'Ancrage respiratoire debout',
        durationSec: 45,
        restSec: 10,
        instructions:
          'Pieds parallèles, genoux déverrouillés. Inspire 4 secondes en levant les bras, expire 6 secondes en les laissant redescendre.',
        easyVariant: 'Laisse tes mains posées sur le ventre pour sentir le souffle.',
        hardVariant: 'Prolonge l’expiration jusqu’à 7 secondes en relâchant toute tension.',
      },
    ],
  },
  {
    id: 'marche-douce',
    title: 'Marche guidée — Douceur active',
    subtitle: 'En intérieur sur place ou dehors à ton propre tempo',
    category: 'marche',
    durationMin: 12,
    intensity: 'douce',
    gentleFriendly: true,
    exercises: [
      {
        id: 'm1-mise-en-route',
        name: 'Mise en route tranquille',
        durationSec: 60,
        restSec: 10,
        instructions:
          'Marche à ton pas naturel en déroulant bien le pied du talon jusqu’aux orteils. Laisse tes bras se balancer librement.',
        easyVariant: 'Pas très calmes et courts dans ton salon.',
        hardVariant: 'Allonge légèrement la foulée tout en gardant le buste droit.',
      },
      {
        id: 'm1-cadence',
        name: 'Pas cadencés & bras souples',
        durationSec: 90,
        restSec: 15,
        instructions:
          'Accélère légèrement l’allure tout en restant capable de parler confortablement sans être essoufflée.',
        easyVariant: 'Garde ton rythme initial confortable, sans accélérer.',
        hardVariant: 'Plie les coudes à 90° et dynamise le balancier des bras.',
      },
      {
        id: 'm1-retour-calme',
        name: 'Retour au calme & souffle long',
        durationSec: 60,
        restSec: 10,
        instructions:
          'Ralentis progressivement jusqu’à une marche très douce et ralentis ton souffle sur de longues expirations.',
        easyVariant: 'Arrête-toi et piétine doucement sur place en respirant.',
        hardVariant: 'Termine par deux grands étirements vers le ciel.',
      },
    ],
  },
  {
    id: 'marche-rythmee',
    title: 'Marche guidée — Élan vitalité',
    subtitle: 'Alternance d’allures confortables et toniques pour réveiller l’énergie',
    category: 'marche',
    durationMin: 18,
    intensity: 'moderee',
    gentleFriendly: false,
    exercises: [
      {
        id: 'm2-echauffement',
        name: 'Échauffement fluide',
        durationSec: 60,
        restSec: 10,
        instructions:
          'Démarre à un pas agréable en ouvrant la cage thoracique et en relâchant la mâchoire.',
        easyVariant: 'Marche lente de promenade.',
        hardVariant: 'Ajoute des montées de genoux douces toutes les dix secondes.',
      },
      {
        id: 'm2-tonique',
        name: 'Phase tonique joyeuse',
        durationSec: 90,
        restSec: 20,
        instructions:
          'Adopte un pas vif et affirmé pendant 90 secondes, épaules basses et regard loin devant.',
        easyVariant: 'Maintiens simplement un pas régulier sans te presser.',
        hardVariant: 'Maintiens une cadence soutenue en gardant le souffle fluide.',
        intense: true,
      },
      {
        id: 'm2-recup',
        name: 'Marche d’apaisement',
        durationSec: 60,
        restSec: 10,
        instructions:
          'Reviens à un pas très calme, bois une gorgée d’eau si besoin et félicite-toi d’avoir bougé.',
        easyVariant: 'Pause assise avec respiration lente.',
        hardVariant: 'Étirement doux des mollets contre un mur.',
      },
    ],
  },
];
