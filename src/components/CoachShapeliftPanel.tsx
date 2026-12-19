import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoachMessage, FoodLogEntry, ProgramBundle, Recipe, UserProfile } from '../types/app';
import {
  COACH_DAILY_LIMIT,
  fetchCoachUsageToday,
  syncCoachUsageToday,
} from '../lib/firestoreService';
import { summarizeRecentMealsForCoach } from '../lib/mealAnalysis';
import {
  CHALLENGE_LABELS,
  CUISINE_STYLE_LABELS,
  buildCoachProfilePayload,
  formatProfileSummaryCue,
} from '../lib/recommendations';
import { triggerHaptic } from '../lib/haptics';

interface CoachShapeliftPanelProps {
  user: User;
  profile: UserProfile;
  programBundle: ProgramBundle;
  recipes: Recipe[];
  foodLogs?: FoodLogEntry[];
  onReplayOnboarding?: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function buildPersonalizedPrompts(profile: UserProfile, hasFoodLogs: boolean): string[] {
  const prompts: string[] = [];
  if (hasFoodLogs) {
    prompts.push('Que penses-tu de mes derniers repas notés ?');
  }
  const cookMin = profile.cookingTimeMin;
  if (profile.cuisineStyle === 'africaine') {
    prompts.push(
      cookMin
        ? `Une idée de recette africaine en moins de ${cookMin} min pour ce soir ?`
        : 'Quelle recette d’inspiration africaine de l’appli me conseilles-tu ?'
    );
  } else if (profile.cuisineStyle === 'economique') {
    prompts.push('Propose-moi un repas simple et économique avec les recettes de l’appli.');
  } else if (cookMin) {
    prompts.push(`Quelle recette de l’appli en ${cookMin} min max me conseilles-tu ce soir ?`);
  } else {
    prompts.push('Quelle recette rapide de l’appli me conseilles-tu ce soir ?');
  }

  if (profile.mainChallenge === 'grignotage') {
    prompts.push('Comment gérer mes envies de grignoter en fin de journée avec douceur ?');
  } else if (profile.mainChallenge === 'temps') {
    prompts.push('Comment garder ma routine les jours où je manque vraiment de temps ?');
  } else if (profile.mainChallenge === 'organisation') {
    prompts.push('Comment organiser mes repas de la semaine sans stress ?');
  } else if (profile.mainChallenge === 'energie') {
    prompts.push('Quels petits gestes simples pour retrouver un peu d’énergie aujourd’hui ?');
  } else if (profile.mainChallenge === 'reprise') {
    prompts.push('Par quoi commencer tout doucement pour reprendre confiance ?');
  } else {
    prompts.push('Comment rester régulière sans me mettre la pression ?');
  }

  if (profile.equipment && profile.equipment !== 'aucun') {
    prompts.push('Quelle séance adaptée à mon matériel et mon niveau me conseilles-tu ?');
  } else {
    prompts.push('Une séance courte sans matériel adaptée à mon rythme aujourd’hui ?');
  }

  return prompts.slice(0, 4);
}

function buildWelcomeText(profile: UserProfile): string {
  const details: string[] = [];
  if (profile.mainChallenge && CHALLENGE_LABELS[profile.mainChallenge]) {
    details.push(`ton défi (${CHALLENGE_LABELS[profile.mainChallenge].toLowerCase()})`);
  }
  if (profile.cuisineStyle && CUISINE_STYLE_LABELS[profile.cuisineStyle]) {
    details.push(`ta cuisine (${CUISINE_STYLE_LABELS[profile.cuisineStyle].toLowerCase()})`);
  }
  if (typeof profile.cookingTimeMin === 'number') {
    details.push(`tes ~${profile.cookingTimeMin} min en cuisine`);
  }
  if (details.length > 0) {
    return `Bonjour ${profile.displayName} ! Je suis ton Coach Shapelift IA. J’ai bien pris en compte ton profil — ${details.join(', ')} — pour t’aider avec tes repas, tes habitudes et ton rythme.`;
  }
  return `Bonjour ${profile.displayName} ! Je suis ton Coach Shapelift IA. Je suis là pour t’aider avec tes habitudes, les recettes de l’application, l’organisation de tes repas et ta motivation, toujours à ton rythme.`;
}

export const CoachShapeliftPanel: React.FC<CoachShapeliftPanelProps> = ({
  user,
  profile,
  programBundle,
  recipes,
  foodLogs = [],
  onReplayOnboarding,
}) => {
  const [messages, setMessages] = useState<CoachMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: buildWelcomeText(profile),
      createdAt: new Date().toISOString(),
    },
  ]);
  const profileCue = useMemo(() => formatProfileSummaryCue(profile), [profile]);
  const suggestedPrompts = useMemo(
    () => buildPersonalizedPrompts(profile, foodLogs.length > 0),
    [profile, foodLogs.length]
  );
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number>(COACH_DAILY_LIMIT);

  // Voice conversation option: strictly OFF by default
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  useEffect(() => {
    const initQuota = async () => {
      const localCount = await fetchCoachUsageToday(user.uid);
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/coach/quota', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { used: number; limit: number; remaining: number };
          const maxUsed = Math.max(localCount, data.used);
          setRemaining(Math.max(0, data.limit - maxUsed));
          return;
        }
      } catch {
        // Fallback cleanly to Firestore count
      }
      setRemaining(Math.max(0, COACH_DAILY_LIMIT - localCount));
    };
    void initQuota();
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Clean up mic and speech on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const immediatelyCutMic = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    triggerHaptic('soft');
  };

  const speakCoachReply = (text: string) => {
    if (!voiceModeEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'fr-FR';
      utter.rate = 0.98;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors
    }
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    if (remaining <= 0) {
      setErrorMsg(
        `Tu as utilisé tes ${COACH_DAILY_LIMIT} messages du jour. Ton coach te retrouve demain avec plaisir.`
      );
      return;
    }

    setErrorMsg(null);
    const userMsg: CoachMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const priorHistory = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory,
          context: {
            programTitle: programBundle.title,
            diet: profile.diet || 'tout',
            gentleMode: profile.gentleMode,
            recipeTitles: recipes.slice(0, 40).map((r) => r.title),
            recentMealsSummary: summarizeRecentMealsForCoach(foodLogs) || undefined,
            profile: buildCoachProfilePayload(profile, programBundle.title),
          },
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        remaining?: number;
        limit?: number;
        guarded?: boolean;
        error?: string;
      };

      if (typeof data.remaining === 'number') {
        setRemaining(data.remaining);
        void syncCoachUsageToday(user.uid, (data.limit || COACH_DAILY_LIMIT) - data.remaining);
      }

      if (!res.ok || !data.reply) {
        setErrorMsg(
          data.error || 'Le Coach Shapelift est momentanément indisponible. Réessaie dans un instant.'
        );
        return;
      }

      const botMsg: CoachMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        createdAt: new Date().toISOString(),
        guarded: Boolean(data.guarded),
      };
      setMessages((prev) => [...prev, botMsg]);
      triggerHaptic('soft');
      speakCoachReply(data.reply);
    } catch {
      setErrorMsg('Impossible de joindre le Coach Shapelift pour le moment.');
    } finally {
      setSending(false);
    }
  };

  const startVoiceInput = () => {
    if (!speechSupported || isListening || sending) return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = 'fr-FR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        if (transcript.trim()) {
          void sendMessage(transcript);
        }
      };
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
      triggerHaptic('soft');
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Guardrail Notice */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">Coach Shapelift</h2>
              <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                Habitudes, recettes de l’app, repas, organisation & motivation douce
              </p>
            </div>
          </div>

          <div className="text-xs font-semibold tabular-nums text-[#1B6849] dark:text-[#E8774E]">
            {remaining}/{COACH_DAILY_LIMIT} messages restants aujourd’hui
          </div>
        </div>

        <div className="rounded-2xl bg-[#E4F0E4]/60 dark:bg-[#061810]/70 p-3 text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80 flex items-start gap-2 leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0 mt-0.5" />
          <span>
            IA intégrée · Le Coach ne donne aucun avis médical, ne calcule pas de calories et ne prescrit aucun régime. Pour toute question de santé, grossesse ou trouble alimentaire, consulte un professionnel de santé.
          </span>
        </div>

        {(profileCue || onReplayOnboarding) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#07452C]/70 dark:text-[#D6E8DE]/80">
            <span className="line-clamp-1">
              {profileCue ? `Personnalisé selon ton profil : ${profileCue}` : 'Personnalisé selon ton profil d’onboarding'}
            </span>
            {onReplayOnboarding && (
              <button
                type="button"
                onClick={onReplayOnboarding}
                className="font-semibold text-[#1B6849] dark:text-[#5ECE98] hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Modifier mon profil</span>
              </button>
            )}
          </div>
        )}

        {/* Optional Voice Conversation Toggle (OFF by default) + Immediate Mic Mute */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={voiceModeEnabled}
              onClick={() => {
                const next = !voiceModeEnabled;
                setVoiceModeEnabled(next);
                if (!next) {
                  immediatelyCutMic();
                }
              }}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium inline-flex items-center gap-2 border transition-colors ${
                voiceModeEnabled
                  ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] border-transparent'
                  : 'bg-[#FBFCF6] dark:bg-[#061810] border-[#07452C]/15 dark:border-[#E4F0E4]/15'
              }`}
            >
              {voiceModeEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>
                {voiceModeEnabled ? 'Conversation vocale activée' : 'Conversation vocale (désactivée)'}
              </span>
            </button>
          </div>

          {(voiceModeEnabled || isListening) && (
            <button
              type="button"
              onClick={immediatelyCutMic}
              className="min-h-[42px] rounded-xl bg-[#B3431D] text-white px-4 text-xs font-semibold inline-flex items-center gap-2 shadow-sm hover:opacity-95"
            >
              <MicOff className="w-4 h-4" />
              <span>Couper le micro immédiatement</span>
            </button>
          )}
        </div>
      </section>

      {/* Conversation Area */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-4 sm:p-5 space-y-4">
        <div className="max-h-[380px] overflow-y-auto space-y-3 pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                    : m.guarded
                      ? 'bg-[#E8774E]/15 border border-[#E8774E]/35 text-[#07452C] dark:text-[#F4F7F2]'
                      : 'bg-[#E4F0E4]/75 dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2]'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#061810] px-4 py-2.5 text-xs opacity-75">
                Le Coach prépare sa réponse…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Topic Prompts */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {suggestedPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending || remaining <= 0}
              onClick={() => void sendMessage(prompt)}
              className="min-h-[36px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 px-3 text-xs whitespace-nowrap hover:border-[#1B6849] disabled:opacity-45"
            >
              {prompt}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-[#E8774E]/15 border border-[#E8774E]/35 px-4 py-2.5 text-xs text-[#8C3618] dark:text-[#FFC0AA]">
            {errorMsg}
          </div>
        )}

        {/* Input Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          {voiceModeEnabled && speechSupported && (
            <button
              type="button"
              onClick={isListening ? immediatelyCutMic : startVoiceInput}
              disabled={sending || remaining <= 0}
              className={`min-h-[46px] min-w-[46px] rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
                isListening
                  ? 'bg-[#B3431D] text-white animate-pulse'
                  : 'bg-[#E4F0E4] dark:bg-[#1B6849]/40 text-[#07452C] dark:text-[#E4F0E4]'
              }`}
              aria-label={isListening ? 'Arrêter la dictée' : 'Dicter un message'}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending || remaining <= 0}
            placeholder={
              remaining > 0
                ? 'Pose ta question sur une recette, tes habitudes ou le programme…'
                : 'Limite quotidienne atteinte pour aujourd’hui'
            }
            className="flex-1 min-h-[46px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-4 text-sm disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={sending || !input.trim() || remaining <= 0}
            className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Envoyer</span>
          </button>
        </form>
      </section>
    </div>
  );
};
