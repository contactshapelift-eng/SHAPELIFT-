import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface CookieConsentBarProps {
  onAccept: () => void;
  onDecline: () => void;
  onOpenPolicy: () => void;
}

export const CookieConsentBar: React.FC<CookieConsentBarProps> = ({
  onAccept,
  onDecline,
  onOpenPolicy,
}) => {
  return (
    <div
      role="region"
      aria-label="Préférences cookies et mesure d’audience"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 rounded-2xl bg-[#071A12] text-[#F4F7F2] border border-white/15 p-4 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#5ECE98] shrink-0 mt-0.5" />
        <div className="space-y-2.5 text-xs leading-relaxed">
          <p className="text-[#DCEAE2]">
            Nous utilisons des cookies de mesure d’audience uniquement avec ton accord pour améliorer nos pages et nos offres.{' '}
            <button
              type="button"
              onClick={onOpenPolicy}
              className="underline underline-offset-2 text-[#5ECE98] hover:text-white"
            >
              En savoir plus
            </button>
            .
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAccept}
              className="min-h-[36px] rounded-full bg-[#5ECE98] text-[#071A12] px-4 text-xs font-semibold hover:bg-[#70D9A6] transition-colors whitespace-nowrap"
            >
              Accepter
            </button>
            <button
              type="button"
              onClick={onDecline}
              className="min-h-[36px] rounded-full border border-white/20 text-white px-4 text-xs font-medium hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Refuser
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
