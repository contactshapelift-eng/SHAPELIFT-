import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { LEGAL_DOCUMENTS } from '../data/saasCatalog';
import { LegalDocId } from '../types/app';

interface LegalModalProps {
  open: boolean;
  initialDoc?: LegalDocId;
  onClose: () => void;
}

const DOC_ORDER: { id: LegalDocId; shortLabel: string }[] = [
  { id: 'mentions', shortLabel: 'Mentions légales' },
  { id: 'cgv', shortLabel: 'CGV' },
  { id: 'cgu', shortLabel: 'CGU' },
  { id: 'confidentialite', shortLabel: 'Confidentialité' },
  { id: 'cookies', shortLabel: 'Cookies' },
  { id: 'remboursement', shortLabel: 'Remboursement' },
  { id: 'abonnements', shortLabel: 'Abonnements' },
  { id: 'sante', shortLabel: 'Santé & sport' },
];

export const LegalModal: React.FC<LegalModalProps> = ({
  open,
  initialDoc = 'mentions',
  onClose,
}) => {
  const [activeDoc, setActiveDoc] = useState<LegalDocId>(initialDoc);

  useEffect(() => {
    if (open) {
      setActiveDoc(initialDoc);
    }
  }, [open, initialDoc]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const doc = LEGAL_DOCUMENTS[activeDoc];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] text-[#07452C] dark:text-[#F4F7F2] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 flex flex-col overflow-hidden shadow-2xl">
        <header className="p-5 sm:p-6 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 flex items-center justify-center text-[#07452C] dark:text-[#E8774E]">
              <FileText className="w-4 h-4" />
            </span>
            <div>
              <h2 id="legal-modal-title" className="text-lg font-semibold leading-tight">
                Informations légales SHAPELIFT
              </h2>
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">{doc.updatedAt}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#E4F0E4]/70 dark:bg-[#061810] flex items-center justify-center hover:opacity-85"
            aria-label="Fermer les informations légales"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <nav
          aria-label="Documents légaux"
          className="px-5 py-3 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex gap-1.5 overflow-x-auto bg-white/50 dark:bg-[#061810]/40"
        >
          {DOC_ORDER.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveDoc(item.id)}
              className={`min-h-[36px] rounded-xl px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                activeDoc === item.id
                  ? 'bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6]'
                  : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:bg-[#E4F0E4]/70 dark:hover:bg-[#1B6849]/30'
              }`}
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <h3 className="text-xl font-semibold">{doc.title}</h3>
          <div className="space-y-4">
            {doc.sections.map((sec) => (
              <section
                key={sec.heading}
                className="rounded-2xl bg-white/85 dark:bg-[#061810]/70 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-1.5"
              >
                <h4 className="text-sm font-semibold text-[#1B6849] dark:text-[#E8774E]">
                  {sec.heading}
                </h4>
                <p className="text-sm leading-relaxed text-[#07452C]/85 dark:text-[#E4F0E4]/85">
                  {sec.body}
                </p>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
