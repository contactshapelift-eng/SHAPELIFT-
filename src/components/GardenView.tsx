import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bird,
  Check,
  CloudRain,
  Droplets,
  Flower2,
  MoonStar,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AmbientSoundType,
  DailyCheckin,
  FoodLogEntry,
  ProgramBundle,
  Recipe,
  TabId,
  UserProfile,
  WorkoutLog,
} from '../types/app';
import { ambientAudio } from '../lib/ambientAudio';
import { triggerHaptic } from '../lib/haptics';
import { ClientProgressDashboard } from './ClientProgressDashboard';
import { PersonalizedRecommendationsCard } from './PersonalizedRecommendationsCard';

interface GardenViewProps {
  user?: User;
  profile: UserProfile;
  todayCheckin: DailyCheckin;
  recentCheckins: DailyCheckin[];
  foodLogs?: FoodLogEntry[];
  workoutLogs?: WorkoutLog[];
  recipes?: Recipe[];
  programBundle: ProgramBundle;
  onNavigate: (tab: TabId) => void;
  onOpenRecipe?: (recipe: Recipe) => void;
  onReplayOnboarding?: () => void;
  onOpenCoach?: () => void;
  onOpenReminderSettings?: () => void;
  onOpenMealScanner?: () => void;
  onToggleSound: (enabled: boolean, type: AmbientSoundType) => void;
  onUpdateCheckin: (next: DailyCheckin) => Promise<void>;
}

type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
type PillarKey = 'mealsDone' | 'movementDone' | 'waterDone' | 'sleepDone';

function getSkyPhase(): SkyPhase {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

const SKY_THEMES: Record<SkyPhase, { bg: string; label: string; isDarkSky: boolean }> = {
  dawn: {
    bg: 'from-[#FCE2CE] via-[#F7F1E2] to-[#E4F0E4] dark:from-[#1D2D26] dark:via-[#143B2A] dark:to-[#07452C]',
    label: 'Aube douce',
    isDarkSky: false,
  },
  day: {
    bg: 'from-[#D7EFE3] via-[#EEF7ED] to-[#FBFCF6] dark:from-[#0C2E20] dark:via-[#113D2B] dark:to-[#07452C]',
    label: 'Lumière du jour',
    isDarkSky: false,
  },
  dusk: {
    bg: 'from-[#F6D0BB] via-[#EFE5DC] to-[#D9E9D5] dark:from-[#261E27] dark:via-[#163126] dark:to-[#07452C]',
    label: 'Crépuscule',
    isDarkSky: false,
  },
  night: {
    bg: 'from-[#061810] via-[#0B2A1D] to-[#13422E]',
    label: 'Nuit étoilée',
    isDarkSky: true,
  },
};

const STAGE_NAMES = ['Graine posée', 'Jeune pousse', 'En croissance', 'Épanouie', 'Rayonnante'];

const PILLAR_META: Record<
  PillarKey,
  {
    label: string;
    elementName: string;
    description: string;
    actionLabel: string;
    doneLabel: string;
    Icon: React.ElementType;
  }
> = {
  mealsDone: {
    label: 'Nourriture',
    elementName: 'L’arbre fruitier',
    description: 'Chaque repas pris dans le calme fait pousser le feuillage et mûrir ses fruits.',
    actionLabel: 'Valider mes repas du jour',
    doneLabel: 'Repas validés aujourd’hui',
    Icon: Trees,
  },
  movementDone: {
    label: 'Mouvement',
    elementName: 'La fleur du jardin',
    description: 'Chaque séance ou marche douce ouvre doucement ses pétales vers le ciel.',
    actionLabel: 'Valider mon mouvement',
    doneLabel: 'Mouvement accompli aujourd’hui',
    Icon: Flower2,
  },
  waterDone: {
    label: 'Hydratation',
    elementName: 'Le petit ruisseau',
    description: 'Boire selon ta soif garde l’eau du ruisseau limpide et chantante.',
    actionLabel: 'Valider mon hydratation',
    doneLabel: 'Hydratation validée aujourd’hui',
    Icon: Droplets,
  },
  sleepDone: {
    label: 'Sommeil',
    elementName: 'La lanterne et la lune',
    description: 'Ton rituel du soir allume une lueur apaisante sur tout le jardin.',
    actionLabel: 'Valider mon rituel sommeil',
    doneLabel: 'Sommeil validé aujourd’hui',
    Icon: MoonStar,
  },
};

export const GardenView: React.FC<GardenViewProps> = ({
  user,
  profile,
  todayCheckin,
  recentCheckins,
  foodLogs = [],
  workoutLogs = [],
  recipes = [],
  programBundle,
  onNavigate,
  onOpenRecipe,
  onReplayOnboarding,
  onOpenCoach,
  onOpenReminderSettings,
  onOpenMealScanner,
  onToggleSound,
  onUpdateCheckin,
}) => {
  const [skyPhase] = useState<SkyPhase>(() => getSkyPhase());
  const [selectedPillar, setSelectedPillar] = useState<PillarKey | null>(null);
  const [burstPillar, setBurstPillar] = useState<PillarKey | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [dailyMotto, setDailyMotto] = useState<string>(() => {
    const msgs = programBundle.dailyMessages;
    return msgs[new Date().getDate() % msgs.length] || 'À ton rythme, pas à pas.';
  });

  const soundEnabled = Boolean(profile.soundAmbientEnabled);
  const soundType: AmbientSoundType = profile.soundAmbientType || 'birds';

  useEffect(() => {
    if (soundEnabled) {
      ambientAudio.start(soundType);
    } else {
      ambientAudio.stop();
    }
    return () => {
      ambientAudio.stop();
    };
  }, [soundEnabled, soundType]);

  useEffect(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `shapelift_motto_${todayKey}_${profile.goal || 'habits'}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setDailyMotto(cached);
        return;
      }
    } catch {
      // Ignore
    }

    let cancelled = false;
    fetch('/api/daily-inspiration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goal: profile.goal || 'habits', gentleMode: profile.gentleMode }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { message?: string } | null) => {
        if (!cancelled && data?.message) {
          setDailyMotto(data.message);
          try {
            sessionStorage.setItem(cacheKey, data.message);
          } catch {
            // Ignore
          }
        }
      })
      .catch(() => {
        // Keep curated motto
      });

    return () => {
      cancelled = true;
    };
  }, [profile.goal, profile.gentleMode]);

  // Detect warm return after absence (>= 2 days since last active checkin, excluding today)
  const absenceInfo = useMemo(() => {
    const past = recentCheckins.filter((c) => c.dateKey !== todayCheckin.dateKey);
    if (past.length === 0) return { returningAfterAbsence: false, daysAway: 0 };
    const latest = past[0]?.dateKey;
    if (!latest) return { returningAfterAbsence: false, daysAway: 0 };
    const diffDays = Math.floor((Date.now() - new Date(latest).getTime()) / 86400000);
    return { returningAfterAbsence: diffDays >= 2, daysAway: diffDays };
  }, [recentCheckins, todayCheckin.dateKey]);

  const isGardenResting = todayCheckin.restingDay || absenceInfo.returningAfterAbsence;

  const growth = useMemo(() => {
    const countPillar = (key: PillarKey) => {
      const recentCount = recentCheckins
        .slice(0, 6)
        .filter((c) => c[key] && c.dateKey !== todayCheckin.dateKey).length;
      const todayBonus = todayCheckin[key] ? 1 : 0;
      return Math.min(4, recentCount + todayBonus);
    };
    return {
      mealsDone: countPillar('mealsDone'),
      movementDone: countPillar('movementDone'),
      waterDone: countPillar('waterDone'),
      sleepDone: countPillar('sleepDone'),
    };
  }, [recentCheckins, todayCheckin]);

  const completedToday = [
    todayCheckin.mealsDone,
    todayCheckin.movementDone,
    todayCheckin.waterDone,
    todayCheckin.sleepDone,
  ].filter(Boolean).length;

  const sky = SKY_THEMES[skyPhase];
  const isNight = sky.isDarkSky;

  const handleSoundSelect = (nextType: AmbientSoundType) => {
    triggerHaptic('soft');
    if (soundEnabled && soundType === nextType) {
      onToggleSound(false, nextType);
    } else {
      onToggleSound(true, nextType);
    }
  };

  const handleToggleFromGarden = async (key: PillarKey) => {
    const nextVal = !todayCheckin[key];
    triggerHaptic(nextVal ? 'success' : 'soft');
    if (nextVal) {
      setBurstPillar(key);
      window.setTimeout(() => setBurstPillar(null), 1200);
    }
    await onUpdateCheckin({
      ...todayCheckin,
      [key]: nextVal,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 5;
    setParallax({ x: nx, y: ny });
  };

  return (
    <div className="space-y-6">
      {/* Interactive Living Garden Sanctuary */}
      <section
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setParallax({ x: 0, y: 0 })}
        className={`relative rounded-3xl overflow-hidden bg-gradient-to-b ${sky.bg} border border-[#07452C]/10 dark:border-[#E4F0E4]/12 shadow-sm`}
      >
        {/* Top Garden HUD */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <div className={isNight ? 'text-[#FBFCF6]' : 'text-[#07452C] dark:text-[#F4F7F2]'}>
            <p className="text-xs opacity-80 font-medium">
              {sky.label} ·{' '}
              {todayCheckin.restingDay
                ? 'Le jardin se repose avec toi'
                : `${completedToday}/4 habitudes nourries aujourd’hui`}
            </p>
            <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">
              Bonjour, {profile.displayName}
            </h1>
          </div>

          {/* Optional Web Audio Soundscapes (OFF by default) */}
          <div className="flex items-center gap-1 rounded-2xl bg-white/75 dark:bg-[#061810]/75 backdrop-blur-md p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
            {(
              [
                ['birds', 'Oiseaux', Bird],
                ['rain', 'Pluie', CloudRain],
                ['wind', 'Vent', Wind],
              ] as [AmbientSoundType, string, React.ElementType][]
            ).map(([id, label, Icon]) => {
              const active = soundEnabled && soundType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSoundSelect(id)}
                  aria-pressed={active}
                  title={`Ambiance ${label}`}
                  className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                      : 'text-[#07452C]/75 dark:text-[#E4F0E4]/80 hover:bg-white/60 dark:hover:bg-[#0C291C]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('soft');
                onToggleSound(!soundEnabled, soundType);
              }}
              aria-label={soundEnabled ? 'Couper le son ambiant' : 'Activer ambiance sonore'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[#07452C]/75 dark:text-[#E4F0E4]/80 hover:bg-white/60 dark:hover:bg-[#0C291C]"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mot du jour & Warm Return Welcome Bubble */}
        <div className="relative z-10 px-5 sm:px-7 mt-4 flex flex-col sm:flex-row items-start gap-3">
          <div className="max-w-lg rounded-2xl bg-white/78 dark:bg-[#061810]/75 backdrop-blur-md border border-white/60 dark:border-[#E4F0E4]/14 px-4 py-3 text-sm text-[#07452C] dark:text-[#F4F7F2] shadow-sm">
            <span className="text-xs font-semibold text-[#E8774E] block mb-0.5">Mot du jour</span>
            <p className="leading-relaxed">{dailyMotto}</p>
          </div>

          {absenceInfo.returningAfterAbsence && (
            <div className="max-w-sm rounded-2xl bg-[#E4F0E4]/90 dark:bg-[#1B6849]/50 backdrop-blur-md border border-[#1B6849]/20 px-4 py-3 text-xs text-[#07452C] dark:text-[#FBFCF6] leading-relaxed">
              <strong className="block mb-0.5">Heureuse de te revoir</strong>
              Ton jardin s’est simplement reposé pendant ton absence. Aucune plante n’est fanée : tout est prêt pour reprendre en douceur.
            </div>
          )}
        </div>

        {/* Interactive Garden Hint */}
        <p
          className={`relative z-10 px-5 sm:px-7 mt-3 text-xs ${
            isNight ? 'text-[#E4F0E4]/75' : 'text-[#07452C]/65 dark:text-[#E4F0E4]/70'
          }`}
        >
          Touche un élément du jardin (arbre, fleur, ruisseau ou lanterne) pour interagir avec lui.
        </p>

        {/* Interactive Animated SVG Scene */}
        <div className="relative mt-1 w-full">
          <svg
            viewBox="0 0 800 360"
            className="w-full h-[270px] sm:h-[330px] lg:h-[360px] block select-none"
            role="img"
            aria-label="Jardin interactif avec quatre éléments vivants"
          >
            <defs>
              <linearGradient id="hillBack" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isNight ? '#134530' : '#A9D3B8'} />
                <stop offset="100%" stopColor={isNight ? '#0B2D1F' : '#6FA886'} />
              </linearGradient>
              <linearGradient id="hillFront" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isNight ? '#1B5A3E' : '#4E946C'} />
                <stop offset="100%" stopColor={isNight ? '#072418' : '#1B6849'} />
              </linearGradient>
              <linearGradient id="streamWater" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={todayCheckin.waterDone ? '#7ED6DF' : '#96C9BE'} />
                <stop offset="100%" stopColor={todayCheckin.waterDone ? '#3A9A98' : '#588E84'} />
              </linearGradient>
            </defs>

            {/* Sky Celestial Layer (with gentle parallax) */}
            <g style={{ transform: `translate(${parallax.x * 0.4}px, ${parallax.y * 0.4}px)` }}>
              {isNight ? (
                <g>
                  <circle cx="655" cy="64" r="24" fill="#FDE8C8" opacity="0.94" />
                  <circle cx="666" cy="58" r="20" fill="#0B2A1D" />
                  {[
                    [130, 48, 2.2],
                    [270, 34, 1.8],
                    [440, 52, 2.5],
                    [560, 32, 1.8],
                    [730, 74, 2.1],
                  ].map(([cx, cy, r], i) => (
                    <motion.circle
                      key={i}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="#FBFCF6"
                      animate={{ opacity: [0.35, 0.9, 0.35] }}
                      transition={{ duration: 2.5 + i * 0.5, repeat: Infinity }}
                    />
                  ))}
                </g>
              ) : (
                <motion.circle
                  cx="655"
                  cy="68"
                  r="31"
                  fill={skyPhase === 'dusk' ? '#E8774E' : '#F8C471'}
                  opacity="0.78"
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ transformOrigin: '655px 68px' }}
                />
              )}
            </g>

            {/* Distant Hills (mid parallax) */}
            <g style={{ transform: `translate(${parallax.x * 0.7}px, ${parallax.y * 0.5}px)` }}>
              <path d="M-20 250 Q220 190 450 230 T820 220 L820 370 L-20 370 Z" fill="url(#hillBack)" />
            </g>
            <path d="M-20 272 Q240 236 480 266 T820 250 L820 370 L-20 370 Z" fill="url(#hillFront)" />

            {/* 4. HYDRATATION : PETIT RUISSEAU (interactive) */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Le petit ruisseau (Hydratation)"
              onClick={() => setSelectedPillar('waterDone')}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedPillar('waterDone')}
              className="cursor-pointer focus:outline-none"
            >
              <path
                d="M500 266 C485 288 552 314 522 360 L642 360 C658 315 578 290 572 266 Z"
                fill="url(#streamWater)"
                opacity={todayCheckin.waterDone ? 0.96 : 0.65}
              />
              {/* Stepping pebbles */}
              <ellipse cx="496" cy="296" rx="12" ry="6" fill="#DCE4DF" opacity="0.8" />
              <ellipse cx="620" cy="326" rx="14" ry="7" fill="#DCE4DF" opacity="0.8" />
              <motion.path
                d="M532 292 Q554 287 576 293"
                stroke="#FBFCF6"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
                opacity={todayCheckin.waterDone ? 0.9 : 0.4}
                animate={{ x: [0, 7, 0] }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              />
              <motion.path
                d="M542 326 Q572 321 598 327"
                stroke="#FBFCF6"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
                opacity={todayCheckin.waterDone ? 0.9 : 0.4}
                animate={{ x: [0, -7, 0] }}
                transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
              />
              {burstPillar === 'waterDone' && (
                <motion.circle
                  cx="562"
                  cy="308"
                  r="12"
                  stroke="#FBFCF6"
                  strokeWidth="2.5"
                  fill="none"
                  initial={{ scale: 0.4, opacity: 1 }}
                  animate={{ scale: 2.4, opacity: 0 }}
                  transition={{ duration: 0.9 }}
                  style={{ transformOrigin: '562px 308px' }}
                />
              )}
            </g>

            {/* 1. NOURRITURE : ARBRE FRUITIER (interactive) */}
            <motion.g
              role="button"
              tabIndex={0}
              aria-label="L'arbre fruitier (Nourriture)"
              onClick={() => setSelectedPillar('mealsDone')}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedPillar('mealsDone')}
              className="cursor-pointer focus:outline-none"
              animate={{ rotate: [-0.8, 0.8, -0.8] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '175px 282px' }}
            >
              <path d="M163 282 L168 182 L185 182 L191 282 Z" fill="#5C4033" />
              <path d="M174 208 L144 176" stroke="#5C4033" strokeWidth="7" strokeLinecap="round" />
              <path d="M180 202 L206 174" stroke="#5C4033" strokeWidth="6" strokeLinecap="round" />
              <circle cx="176" cy="145" r={42 + growth.mealsDone * 5} fill="#1B6849" />
              <circle cx="141" cy="164" r={28 + growth.mealsDone * 3.5} fill="#07452C" opacity="0.92" />
              <circle cx="210" cy="165" r={30 + growth.mealsDone * 3.5} fill="#2A7E5A" />
              {/* Fruits appear gradually with growth */}
              {growth.mealsDone >= 1 && <circle cx="150" cy="154" r="7" fill="#E8774E" />}
              {growth.mealsDone >= 2 && <circle cx="198" cy="146" r="7.5" fill="#E8774E" />}
              {growth.mealsDone >= 3 && <circle cx="175" cy="122" r="7" fill="#F5A47D" />}
              {(growth.mealsDone >= 4 || todayCheckin.mealsDone) && (
                <>
                  <circle cx="214" cy="168" r="6.5" fill="#E8774E" />
                  <circle cx="136" cy="170" r="6" fill="#F5A47D" />
                </>
              )}
              {burstPillar === 'mealsDone' && (
                <motion.circle
                  cx="176"
                  cy="150"
                  r="48"
                  stroke="#E8774E"
                  strokeWidth="3"
                  fill="none"
                  initial={{ scale: 0.7, opacity: 0.9 }}
                  animate={{ scale: 1.4, opacity: 0 }}
                  transition={{ duration: 0.9 }}
                  style={{ transformOrigin: '176px 150px' }}
                />
              )}
            </motion.g>

            {/* 2. MOUVEMENT : FLEUR (interactive) */}
            <motion.g
              role="button"
              tabIndex={0}
              aria-label="La fleur du jardin (Mouvement)"
              onClick={() => setSelectedPillar('movementDone')}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedPillar('movementDone')}
              className="cursor-pointer focus:outline-none"
              animate={{ rotate: [-2.2, 2.2, -2.2] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '375px 282px' }}
            >
              <path d="M375 282 Q371 230 375 182" stroke="#07452C" strokeWidth="6" strokeLinecap="round" fill="none" />
              <path d="M374 242 C346 237 338 216 350 206 C365 210 373 224 374 242 Z" fill="#1B6849" />
              <path d="M376 230 C404 225 412 204 400 194 C385 198 377 212 376 230 Z" fill="#07452C" />
              <motion.g
                animate={{
                  scale: todayCheckin.movementDone ? 1.18 : 0.85 + growth.movementDone * 0.06,
                  rotate: todayCheckin.movementDone ? 12 : 0,
                }}
                transition={{ duration: 0.5 }}
                style={{ transformOrigin: '375px 175px' }}
              >
                <circle cx="375" cy="154" r="14" fill="#E8774E" />
                <circle cx="395" cy="170" r="14" fill="#E8774E" />
                <circle cx="388" cy="192" r="14" fill="#F29572" />
                <circle cx="362" cy="192" r="14" fill="#F29572" />
                <circle cx="355" cy="170" r="14" fill="#E8774E" />
                <circle cx="375" cy="175" r="10.5" fill="#FBFCF6" />
              </motion.g>
              {burstPillar === 'movementDone' && (
                <motion.circle
                  cx="375"
                  cy="175"
                  r="26"
                  stroke="#FBFCF6"
                  strokeWidth="3"
                  fill="none"
                  initial={{ scale: 0.6, opacity: 1 }}
                  animate={{ scale: 1.8, opacity: 0 }}
                  transition={{ duration: 0.85 }}
                  style={{ transformOrigin: '375px 175px' }}
                />
              )}
            </motion.g>

            {/* 3. SOMMEIL : LANTERNE & LUNE (interactive) */}
            <g
              role="button"
              tabIndex={0}
              aria-label="La lanterne et la lune (Sommeil)"
              onClick={() => setSelectedPillar('sleepDone')}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedPillar('sleepDone')}
              className="cursor-pointer focus:outline-none"
            >
              <path d="M680 278 L680 166 L716 166" stroke="#3E322C" strokeWidth="5.5" strokeLinecap="round" fill="none" />
              <rect
                x="703"
                y="175"
                width="26"
                height="35"
                rx="9"
                fill={todayCheckin.sleepDone ? '#FFE79E' : '#DCE4DF'}
                stroke="#3E322C"
                strokeWidth="3"
              />
              {(todayCheckin.sleepDone || growth.sleepDone >= 2) && (
                <motion.circle
                  cx="716"
                  cy="192"
                  r={todayCheckin.sleepDone ? 30 : 20}
                  fill="#F8C471"
                  opacity="0.32"
                  animate={{ opacity: [0.18, 0.42, 0.18] }}
                  transition={{ duration: 3, repeat: Infinity }}
                />
              )}
              {burstPillar === 'sleepDone' && (
                <motion.circle
                  cx="716"
                  cy="192"
                  r="24"
                  stroke="#FFE79E"
                  strokeWidth="3"
                  fill="none"
                  initial={{ scale: 0.6, opacity: 1 }}
                  animate={{ scale: 1.9, opacity: 0 }}
                  transition={{ duration: 0.9 }}
                  style={{ transformOrigin: '716px 192px' }}
                />
              )}
            </g>

            {isGardenResting && <rect x="0" y="0" width="800" height="360" fill="#FBFCF6" opacity="0.1" />}
          </svg>

          {/* Interactive Inspection Popover over Garden */}
          <AnimatePresence>
            {selectedPillar && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.2 }}
                className="mx-4 mb-4 sm:mx-7 sm:mb-6 rounded-2xl bg-white/92 dark:bg-[#061810]/92 backdrop-blur-md border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-4 shadow-lg text-[#07452C] dark:text-[#F4F7F2]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-9 w-9 rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 flex items-center justify-center text-[#07452C] dark:text-[#E8774E]">
                      {React.createElement(PILLAR_META[selectedPillar].Icon, { className: 'w-4 h-4' })}
                    </span>
                    <div>
                      <div className="text-sm font-semibold">
                        {PILLAR_META[selectedPillar].elementName} · {PILLAR_META[selectedPillar].label}
                      </div>
                      <div className="text-xs text-[#1B6849] dark:text-[#E8774E]">
                        Stade : {STAGE_NAMES[growth[selectedPillar]]} ({growth[selectedPillar]}/4)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPillar(null)}
                    className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
                    aria-label="Fermer les détails"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="mt-2.5 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
                  {PILLAR_META[selectedPillar].description}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleFromGarden(selectedPillar)}
                    className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      todayCheckin[selectedPillar]
                        ? 'bg-[#E4F0E4] dark:bg-[#1B6849] text-[#07452C] dark:text-[#FBFCF6]'
                        : 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {todayCheckin[selectedPillar]
                        ? PILLAR_META[selectedPillar].doneLabel
                        : PILLAR_META[selectedPillar].actionLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('aujourdhui')}
                    className="min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium text-[#1B6849] dark:text-[#E4F0E4] hover:underline"
                  >
                    Voir toute ma journée
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 4 Interactive Pillar Summary Tiles */}
      <section aria-label="Les quatre piliers du jardin" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {(['mealsDone', 'movementDone', 'waterDone', 'sleepDone'] as PillarKey[]).map((key) => {
          const meta = PILLAR_META[key];
          const done = todayCheckin[key];
          const lvl = growth[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                triggerHaptic('soft');
                setSelectedPillar(key);
              }}
              className={`text-left rounded-2xl p-4 border transition-all min-h-[98px] flex flex-col justify-between ${
                done
                  ? 'bg-[#E4F0E4]/85 dark:bg-[#1B6849]/35 border-[#1B6849]/30 dark:border-[#E4F0E4]/20'
                  : 'bg-white/85 dark:bg-[#0C291C]/85 border-[#07452C]/10 dark:border-[#E4F0E4]/10 hover:bg-[#E4F0E4]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="h-9 w-9 rounded-xl bg-[#FBFCF6] dark:bg-[#061810] flex items-center justify-center text-[#07452C] dark:text-[#E8774E]">
                  <meta.Icon className="w-4 h-4" />
                </span>
                <span className="text-xs font-medium tabular-nums text-[#07452C]/70 dark:text-[#E4F0E4]/75">
                  {done ? 'Accompli' : 'À nourrir'}
                </span>
              </div>
              <div className="mt-3">
                <div className="text-sm font-semibold">{meta.label}</div>
                <div className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                  {STAGE_NAMES[lvl]} · {lvl}/4
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* AI Personalized Recommendations based on Onboarding Profile */}
      {user && (
        <PersonalizedRecommendationsCard
          user={user}
          profile={profile}
          programBundle={programBundle}
          recipes={recipes}
          foodLogs={foodLogs}
          onNavigate={onNavigate}
          onOpenRecipe={onOpenRecipe}
          onReplayOnboarding={onReplayOnboarding}
          onOpenCoach={onOpenCoach}
        />
      )}

      {/* Client Progress Dashboard (Visual summary & counters for habits & meals) */}
      <ClientProgressDashboard
        profile={profile}
        todayCheckin={todayCheckin}
        recentCheckins={recentCheckins}
        foodLogs={foodLogs}
        workoutLogs={workoutLogs}
        programBundle={programBundle}
        onNavigate={onNavigate}
        onOpenReminderSettings={onOpenReminderSettings}
        onOpenMealScanner={onOpenMealScanner}
      />

      {/* Primary Action Card toward Aujourd'hui */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{programBundle.title}</span>
          </div>
          <h2 className="mt-0.5 text-lg sm:text-xl font-semibold">
            {todayCheckin.restingDay
              ? 'Journée de repos savourée'
              : 'Prête pour ta mission du jour ?'}
          </h2>
          <p className="mt-1 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
            Retrouve ta mission, ta checklist animée et ta pause respiration guidée.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('soft');
            onNavigate('aujourdhui');
          }}
          className="min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
        >
          <span>Ouvrir Aujourd’hui</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
