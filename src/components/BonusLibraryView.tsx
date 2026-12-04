import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Lock, Play, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { BONUS_LIBRARY } from '../data/bonusData';
import { BonusItem } from '../types/app';

interface BonusLibraryViewProps {
  presenceDays: number;
}

export const BonusLibraryView: React.FC<BonusLibraryViewProps> = ({ presenceDays }) => {
  const [activeBonus, setActiveBonus] = useState<BonusItem | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const effectiveDay = Math.max(1, presenceDays);

  const toggleReadAloud = (item: BonusItem) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const fullText = item.chapters
      .map((c) => `${c.title}. ${c.audioScript.join(' ')}`)
      .join(' ');
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.lang = 'fr-FR';
    utter.rate = 0.95;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const closeModal = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setActiveBonus(null);
  }, []);

  useEffect(() => {
    if (!activeBonus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeBonus, closeModal]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
          Débloqués au fil de tes jours de présence · Jour actuel : {effectiveDay}
        </p>
        <h2 className="text-xl font-semibold mt-0.5">Bonus vidéos & récits guidés</h2>
      </div>

      {/* Explicit Banner for Fictional Series Laure */}
      <div className="rounded-3xl bg-[#E4F0E4]/75 dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">
              Série « Laure — Reprendre le contrôle »
            </span>
            <span className="text-xs font-medium text-[#8C3618] dark:text-[#FFC0AA] bg-[#E8774E]/15 px-2.5 py-0.5 rounded-lg">
              Personnage fictif créé avec l’IA
            </span>
          </div>
          <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">
            Des épisodes courts pour t’inspirer avec douceur, débloqués progressivement tout au long du programme.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {BONUS_LIBRARY.map((item) => {
          const unlocked = effectiveDay >= item.unlockDay;
          return (
            <article
              key={item.id}
              className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                unlocked
                  ? 'bg-white/90 dark:bg-[#0C291C]/90 border-[#07452C]/12 dark:border-[#E4F0E4]/12 shadow-sm'
                  : 'bg-white/45 dark:bg-[#0C291C]/40 border-[#07452C]/10 dark:border-[#E4F0E4]/10 opacity-75'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1.5">
                    {unlocked ? (
                      <Sparkles className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {unlocked
                        ? `Débloqué · ${item.durationLabel}`
                        : `Se débloque au jour ${item.unlockDay}`}
                    </span>
                  </span>
                  {item.aiNotice && (
                    <span className="text-[11px] font-medium text-[#8C3618] dark:text-[#FFC0AA]">
                      {item.aiNotice}
                    </span>
                  )}
                </div>

                <h3 className="text-base font-semibold leading-snug">{item.title}</h3>
                <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 leading-relaxed">
                  {item.subtitle}
                </p>
              </div>

              <button
                type="button"
                disabled={!unlocked}
                onClick={() => setActiveBonus(item)}
                className={`min-h-[44px] rounded-2xl px-4 text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                  unlocked
                    ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                    : 'bg-[#E4F0E4]/60 dark:bg-[#061810] text-[#07452C]/50 dark:text-[#E4F0E4]/50 cursor-not-allowed'
                }`}
              >
                {unlocked ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Découvrir cet épisode</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Disponible au jour {item.unlockDay}</span>
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>

      {/* Interactive Story / Guided Video-Style Reader Modal */}
      {activeBonus && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bonus-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {activeBonus.aiNotice && (
                  <div className="inline-block mb-1.5 text-xs font-semibold text-[#8C3618] dark:text-[#FFC0AA] bg-[#E8774E]/15 px-3 py-1 rounded-lg">
                    {activeBonus.aiNotice}
                  </div>
                )}
                <h3 id="bonus-modal-title" className="text-xl font-semibold">
                  {activeBonus.title}
                </h3>
                <p className="text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70 mt-1">
                  {activeBonus.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E4F0E4]/80 dark:bg-[#061810] flex items-center justify-center shrink-0"
                aria-label="Fermer le bonus"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Visual Story Player Header + Voice Narration Toggle */}
            <div className="rounded-3xl bg-[#07452C] text-[#FBFCF6] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="h-11 w-11 rounded-2xl bg-[#E8774E] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div>
                  <div className="text-xs text-[#E4F0E4]/75">
                    Lecture guidée · {activeBonus.durationLabel}
                  </div>
                  <div className="text-sm font-semibold">
                    {activeBonus.isFictionalSeries
                      ? 'Récit immersif de Laure'
                      : 'Atelier compagnon Shapelift'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleReadAloud(activeBonus)}
                className="min-h-[44px] rounded-2xl bg-white/15 hover:bg-white/25 px-4 text-xs font-semibold inline-flex items-center gap-2"
              >
                {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span>{speaking ? 'Arrêter la lecture audio' : 'Écouter en audio'}</span>
              </button>
            </div>

            <div className="space-y-4">
              {activeBonus.chapters.map((ch, idx) => (
                <section
                  key={idx}
                  className="rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2"
                >
                  <div className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                    Chapitre {idx + 1} · {ch.title} ({ch.durationLabel})
                  </div>
                  <div className="space-y-2 text-sm leading-relaxed text-[#07452C]/90 dark:text-[#E4F0E4]/90">
                    {ch.audioScript.map((p, pIdx) => (
                      <p key={pIdx}>{p}</p>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
