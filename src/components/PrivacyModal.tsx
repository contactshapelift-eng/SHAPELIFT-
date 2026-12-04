import React, { useEffect } from 'react';
import { Database, Download, Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import { HEALTH_NOTICE_TEXT } from '../data/demoPrograms';

export const PrivacyModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[#FBFCF6] dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-6 sm:p-8 shadow-2xl text-[#07452C] dark:text-[#F4F7F2] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 flex items-center justify-center text-[#07452C] dark:text-[#E4F0E4]">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 id="privacy-modal-title" className="text-xl font-semibold">
                Vie privée & Protection des données
              </h2>
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Politique de confidentialité claire de SHAPELIFT — Mon Jardin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl hover:bg-[#E4F0E4]/60 dark:hover:bg-[#1B6849]/30"
            aria-label="Fermer la page de confidentialité"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-[#07452C]/85 dark:text-[#E4F0E4]/85 leading-relaxed">
          <section className="rounded-2xl bg-white/85 dark:bg-[#061810]/70 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2">
            <h3 className="font-semibold flex items-center gap-2 text-[#07452C] dark:text-[#FBFCF6]">
              <Database className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
              <span>1. Données collectées et utilité</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <strong>Compte et accès :</strong> identifiant Firebase, adresse e-mail et programme débloqué (par code ou autorisation e-mail).
              </li>
              <li>
                <strong>Préférences d’accompagnement :</strong> prénom/surnom affiché, objectif, moment préféré, préférences alimentaires, mode doux et réglages de rappels.
              </li>
              <li>
                <strong>Jardin & suivi personnel :</strong> check-ins quotidiens, séances enregistrées, recettes favorites, menus, bilans hebdomadaires et journal privé.
              </li>
              <li>
                <strong>Statistiques anonymisées :</strong> comptage global sans identifiant ni donnée de santé (vues de recettes, habitudes cochées) pour améliorer nos guides.
              </li>
            </ul>
          </section>

          <section className="rounded-2xl bg-white/85 dark:bg-[#061810]/70 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2">
            <h3 className="font-semibold flex items-center gap-2 text-[#07452C] dark:text-[#FBFCF6]">
              <Lock className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
              <span>2. Isolation stricte & journaux sans données de santé</span>
            </h3>
            <p className="text-xs sm:text-sm">
              Chaque utilisatrice lit et écrit uniquement ses propres données grâce aux règles de sécurité Firestore. Même l’administrateur n’a jamais accès à ton journal personnel, ton humeur, ton niveau d’énergie ni tes mesures facultatives. Aucune donnée de santé détaillée n’est écrite dans les journaux techniques serveur.
            </p>
            <p className="text-xs sm:text-sm">
              Les échanges avec le Coach Shapelift transitent uniquement par notre serveur sécurisé (clé IA jamais exposée côté navigateur), sans transmettre ton journal ni tes données de suivi chiffrées.
            </p>
          </section>

          <section className="rounded-2xl bg-white/85 dark:bg-[#061810]/70 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2">
            <h3 className="font-semibold flex items-center gap-2 text-[#07452C] dark:text-[#FBFCF6]">
              <Download className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
              <span>3. Hors ligne, rappels, export et suppression</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <strong>Mode hors ligne :</strong> tes recettes, ta liste de courses et ton plan du jour sont conservés localement sur ton appareil puis synchronisés au retour du réseau.
              </li>
              <li>
                <strong>Consentement aux rappels :</strong> tu peux activer, modifier l’heure, passer de notification appareil à e-mail/agenda ou couper tes rappels à tout moment dans <em>Moi &gt; Réglages &amp; Confidentialité</em>.
              </li>
              <li>
                <strong>Export en un clic :</strong> télécharge l’intégralité de tes données personnelles au format JSON depuis l’onglet <em>Moi</em>.
              </li>
            </ul>
          </section>

          <div className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/30 p-4 text-xs sm:text-sm flex items-start gap-2.5">
            <Trash2 className="w-4 h-4 text-[#B3431D] dark:text-[#FFB79D] shrink-0 mt-0.5" />
            <span>
              <strong>Suppression définitive :</strong> tu peux supprimer ton compte et toutes tes données associées (profil, check-ins, journal, bilans, menus, cache local) en un clic depuis <em>Moi &gt; Réglages &amp; Confidentialité</em>.
            </span>
          </div>

          <div className="rounded-2xl bg-[#E4F0E4]/70 dark:bg-[#061810] p-4 text-xs">
            <strong>Rappel santé :</strong> {HEALTH_NOTICE_TEXT}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] text-sm font-semibold"
        >
          Fermer
        </button>
      </div>
    </div>
  );
};
