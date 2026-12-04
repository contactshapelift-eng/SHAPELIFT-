import React, { useState } from 'react';
import { BookHeart, Download, Lock, Plus, Trash2 } from 'lucide-react';
import { JournalEntry } from '../types/app';
import { getTodayDateKey } from '../lib/firestoreService';
import { triggerHaptic } from '../lib/haptics';

interface JournalViewProps {
  entries: JournalEntry[];
  onSaveEntry: (entry: Omit<JournalEntry, 'uid' | 'createdAt' | 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

const MOODS = ['Sereine', 'Reconnaissante', 'Énergique', 'Fatiguée', 'Apaisée', 'Émue'];

export const JournalView: React.FC<JournalViewProps> = ({
  entries,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [mood, setMood] = useState('Sereine');
  const [gratitude, setGratitude] = useState('');
  const [thoughtOfDay, setThoughtOfDay] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gratitude.trim() && !thoughtOfDay.trim() && !note.trim()) return;
    setSaving(true);
    try {
      const id = `jr_${Date.now()}`;
      await onSaveEntry(
        {
          id,
          dateKey: getTodayDateKey(),
          mood,
          gratitude: gratitude.trim(),
          thoughtOfDay: thoughtOfDay.trim(),
          note: note.trim(),
        },
        false
      );
      setGratitude('');
      setThoughtOfDay('');
      setNote('');
      triggerHaptic('success');
    } finally {
      setSaving(false);
    }
  };

  const handleExportTxt = () => {
    const lines = entries.map(
      (e) =>
        `=== ${e.dateKey} (${e.mood}) ===\nGratitude : ${e.gratitude || '-'}\nPensée du jour : ${e.thoughtOfDay || '-'}\nNote libre :\n${e.note || '-'}\n`
    );
    const blob = new Blob(
      [`SHAPELIFT — Mon Journal Personnel\nExporté le ${new Date().toLocaleDateString('fr-FR')}\n\n${lines.join('\n')}`],
      { type: 'text/plain;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shapelift-journal-${getTodayDateKey()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E] inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>Espace strictement privé · Lisible uniquement par toi</span>
          </p>
          <h2 className="text-xl font-semibold mt-0.5">Journal personnel</h2>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={handleExportTxt}
            className="min-h-[42px] rounded-2xl border border-[#07452C]/15 dark:border-[#E4F0E4]/20 px-4 text-xs font-medium inline-flex items-center gap-2 self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter mon journal (.txt)</span>
          </button>
        )}
      </div>

      {/* New Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4 shadow-sm"
      >
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#07452C]/80 dark:text-[#E4F0E4]/80">
            Humeur du moment
          </div>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-medium transition-colors ${
                  mood === m
                    ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                    : 'bg-[#E4F0E4]/65 dark:bg-[#061810]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1.5 text-xs font-semibold">
          <span>Gratitude du jour</span>
          <input
            type="text"
            value={gratitude}
            onChange={(e) => setGratitude(e.target.value)}
            placeholder="Un petit rayon de soleil, un sourire, une pause calme…"
            className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm font-normal"
          />
        </label>

        <label className="block space-y-1.5 text-xs font-semibold">
          <span>Pensée du jour</span>
          <input
            type="text"
            value={thoughtOfDay}
            onChange={(e) => setThoughtOfDay(e.target.value)}
            placeholder="Ce que j’ai envie de me rappeler aujourd’hui…"
            className="w-full min-h-[44px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 text-sm font-normal"
          />
        </label>

        <label className="block space-y-1.5 text-xs font-semibold">
          <span>Note libre</span>
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Dépose ici tes pensées librement, sans filtre et sans jugement…"
            className="w-full rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3.5 text-sm font-normal"
          />
        </label>

        <button
          type="submit"
          disabled={saving || (!gratitude.trim() && !thoughtOfDay.trim() && !note.trim())}
          className="min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'Enregistrement…' : 'Enregistrer cette page'}</span>
        </button>
      </form>

      {/* Past Entries */}
      <div className="space-y-3">
        {entries.length === 0 ? (
          <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-6 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
            <BookHeart className="w-6 h-6 mx-auto mb-2 text-[#1B6849] dark:text-[#E8774E]" />
            Ton journal est prêt à accueillir tes premières lignes.
          </div>
        ) : (
          entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  {entry.dateKey} · {entry.mood}
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteEntry(entry.id)}
                  className="min-h-[36px] min-w-[36px] rounded-xl text-[#07452C]/45 dark:text-[#E4F0E4]/45 hover:text-[#E8774E] flex items-center justify-center"
                  aria-label="Supprimer cette page du journal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {entry.gratitude && (
                <p className="text-xs sm:text-sm">
                  <strong>Gratitude :</strong> {entry.gratitude}
                </p>
              )}
              {entry.thoughtOfDay && (
                <p className="text-xs sm:text-sm">
                  <strong>Pensée :</strong> {entry.thoughtOfDay}
                </p>
              )}
              {entry.note && (
                <p className="text-sm text-[#07452C]/85 dark:text-[#E4F0E4]/85 whitespace-pre-wrap pt-1 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                  {entry.note}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
};
