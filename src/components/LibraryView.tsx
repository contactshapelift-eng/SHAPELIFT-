import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Lock, Printer, Search, Volume2, VolumeX, X } from 'lucide-react';
import { LIBRARY_RESOURCES } from '../data/saasCatalog';
import { PLAN_TIER_LABELS, UserPermissions, canAccessTier } from '../lib/permissions';
import { LibraryCategory, LibraryResource } from '../types/app';
import { BonusLibraryView } from './BonusLibraryView';

interface LibraryViewProps {
  permissions: UserPermissions;
  presenceDays: number;
  onNavigateToOffers?: () => void;
}

const CATEGORIES: ('Toutes' | LibraryCategory)[] = [
  'Toutes',
  'Ebooks',
  'Guides PDF',
  'Templates',
  'Audios',
  'Fiches pratiques',
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  permissions,
  presenceDays,
  onNavigateToOffers,
}) => {
  const [section, setSection] = useState<'resources' | 'bonus'>('resources');
  const [category, setCategory] = useState<'Toutes' | LibraryCategory>('Toutes');
  const [query, setQuery] = useState('');
  const [activeResource, setActiveResource] = useState<LibraryResource | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const closeModal = useCallback(() => {
    stopSpeech();
    setActiveResource(null);
  }, [stopSpeech]);

  useEffect(() => {
    if (!activeResource) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeResource, closeModal]);

  useEffect(() => () => stopSpeech(), [stopSpeech]);

  const toggleAudio = (res: LibraryResource) => {
    if (!res.audioScript || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      stopSpeech();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(res.audioScript.join(' '));
    utter.lang = 'fr-FR';
    utter.rate = 0.94;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LIBRARY_RESOURCES.filter((r) => {
      if (category !== 'Toutes' && r.category !== category) return false;
      if (q && !r.title.toLowerCase().includes(q) && !r.summary.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Ebooks, guides, templates, audios & bonus
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">Bibliothèque</h1>
        </div>

        <div className="inline-flex rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSection('resources')}
            className={`min-h-[40px] rounded-xl px-4 text-xs sm:text-sm font-medium transition-colors ${
              section === 'resources'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            Ressources ({LIBRARY_RESOURCES.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('bonus')}
            className={`min-h-[40px] rounded-xl px-4 text-xs sm:text-sm font-medium transition-colors ${
              section === 'bonus'
                ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75'
            }`}
          >
            Bonus & Série Laure
          </button>
        </div>
      </div>

      {section === 'resources' ? (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un guide, un template imprimable ou un audio…"
                className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    category === cat
                      ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                      : 'bg-[#E4F0E4]/65 dark:bg-[#061810] text-[#07452C]/80 dark:text-[#E4F0E4]/80'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((res) => {
              const unlocked = canAccessTier(permissions.highestTier, res.requiredTier, permissions.isAdmin);
              const requiredLabel =
                res.requiredTier === 'free' ? 'Inclus' : PLAN_TIER_LABELS[res.requiredTier];
              return (
                <article
                  key={res.id}
                  className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 ${
                    unlocked
                      ? 'bg-white/90 dark:bg-[#0C291C]/90 border-[#07452C]/12 dark:border-[#E4F0E4]/12'
                      : 'bg-white/50 dark:bg-[#0C291C]/45 border-[#07452C]/10 dark:border-[#E4F0E4]/10 opacity-85'
                  }`}
                >
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
                      {res.category} · {res.durationLabel}
                      {!unlocked ? ` · Offre ${requiredLabel}` : ''}
                    </p>
                    <h2 className="text-base font-semibold leading-snug">{res.title}</h2>
                    <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                      {res.summary}
                    </p>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => setActiveResource(res)}
                      className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{res.audioScript ? 'Écouter / Lire' : 'Ouvrir'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onNavigateToOffers}
                      className="min-h-[42px] rounded-xl bg-[#E4F0E4]/70 dark:bg-[#061810] px-4 text-xs font-medium inline-flex items-center justify-center gap-1.5 text-[#07452C]/80 dark:text-[#E4F0E4]/80"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#E8774E]" />
                      <span>Disponible avec {requiredLabel}</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <BonusLibraryView presenceDays={presenceDays} />
      )}

      {/* Resource Reader Modal */}
      {activeResource && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resource-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  {activeResource.category} · {activeResource.durationLabel}
                </p>
                <h3 id="resource-modal-title" className="mt-1 text-xl font-semibold">
                  {activeResource.title}
                </h3>
                <p className="mt-1 text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75">
                  {activeResource.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Fermer la ressource"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#E4F0E4]/75 dark:bg-[#061810] flex items-center justify-center shrink-0 no-print"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeResource.audioScript && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => toggleAudio(activeResource)}
                  className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-sm font-medium inline-flex items-center gap-2 no-print"
                >
                  {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  <span>{speaking ? 'Arrêter la lecture vocale' : 'Lancer la lecture vocale (FR)'}</span>
                </button>
                <div className="rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-5 space-y-2.5 text-sm leading-relaxed">
                  {activeResource.audioScript.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              </div>
            )}

            {activeResource.sections.map((sec) => (
              <section
                key={sec.heading}
                className="rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-1.5 print-break-avoid"
              >
                <h4 className="text-sm font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  {sec.heading}
                </h4>
                <p className="text-sm leading-relaxed text-[#07452C]/88 dark:text-[#E4F0E4]/88">
                  {sec.body}
                </p>
              </section>
            ))}

            {activeResource.printableChecklist && (
              <div className="rounded-2xl bg-white dark:bg-[#061810] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-5 space-y-2.5 print-break-avoid">
                <h4 className="text-sm font-semibold">Fiche imprimable</h4>
                <ul className="space-y-2 text-xs sm:text-sm font-mono">
                  {activeResource.printableChecklist.map((line, i) => (
                    <li key={i} className="pb-1.5 border-b border-dashed border-[#07452C]/15 dark:border-[#E4F0E4]/15 last:border-0">
                      {line}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="mt-2 min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-2 no-print"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimer / Enregistrer en PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
