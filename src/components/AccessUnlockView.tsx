import React, { useState } from 'react';
import { User, signOut } from 'firebase/auth';
import { Check, KeyRound, Leaf, LogOut, RefreshCw, Shield, Sparkles } from 'lucide-react';
import { auth } from '../lib/firebase';
import { claimPendingEmailGrants, redeemAccessCode } from '../lib/firestoreService';
import { PROGRAM_META } from '../data/demoPrograms';
import { ProgramId } from '../types/app';
import { triggerHaptic } from '../lib/haptics';

interface AccessUnlockViewProps {
  user: User;
  isAdmin: boolean;
  onUnlocked: (program: ProgramId) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenPrivacy: () => void;
}

export const AccessUnlockView: React.FC<AccessUnlockViewProps> = ({
  user,
  isAdmin,
  onUnlocked,
  onOpenAdmin,
  onOpenPrivacy,
}) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setLoading(true);
    try {
      const res = await redeemAccessCode(user.uid, code);
      if (res.success && res.program) {
        triggerHaptic('success');
        setStatusMsg('Ton programme est débloqué ! Préparation de ton jardin…');
        await onUnlocked(res.program);
      } else {
        setError(res.error || 'Code non valide.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la vérification du code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckEmailGrant = async () => {
    setError(null);
    setStatusMsg(null);
    setCheckingEmail(true);
    try {
      const count = await claimPendingEmailGrants(user);
      if (count > 0) {
        triggerHaptic('success');
        setStatusMsg('Accès trouvé et activé pour ton adresse e-mail !');
        await onUnlocked('objectif-forme-30');
      } else {
        setStatusMsg('Aucun accès en attente trouvé pour cet e-mail pour le moment.');
      }
    } finally {
      setCheckingEmail(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] px-4 py-6 sm:px-8 sm:py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#07452C] text-[#FBFCF6] flex items-center justify-center">
              <Leaf className="w-4 h-4" />
            </span>
            <span className="font-display font-semibold tracking-tight whitespace-nowrap">
              SHAPELIFT — Mon Jardin
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8774E] text-[#FBFCF6] px-3.5 py-2 text-xs font-semibold min-h-[40px] whitespace-nowrap hover:opacity-95"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Console Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3.5 py-2 text-xs font-medium min-h-[40px] whitespace-nowrap hover:bg-[#E4F0E4]/50 dark:hover:bg-[#0C291C]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </header>

        {/* Main Unlock Card */}
        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 sm:p-8 shadow-sm">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
              Bienvenue {user.displayName || user.email}
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight">
              Débloque ton programme Shapelift
            </h1>
            <p className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
              Le contenu est réservé aux personnes ayant acquis l’un de nos guides numériques. Saisis le code d’accès reçu après ta commande, ou vérifie si un accès a déjà été attribué à ton adresse e-mail.
            </p>
          </div>

          <form onSubmit={handleSubmitCode} className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#07452C]/45 dark:text-[#E4F0E4]/45" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ex : SL30-A8K9M2"
                aria-label="Code d’accès après achat"
                maxLength={40}
                className="w-full min-h-[48px] rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/20 dark:border-[#E4F0E4]/20 pl-11 pr-4 text-sm font-mono tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 py-3 text-sm font-medium whitespace-nowrap hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              {loading ? 'Vérification…' : 'Activer mon accès'}
            </button>
          </form>

          {error && (
            <p role="alert" className="mt-3 text-sm text-[#B3431D] dark:text-[#FFB79D]">
              {error}
            </p>
          )}
          {statusMsg && (
            <p role="status" className="mt-3 text-sm text-[#1B6849] dark:text-[#E4F0E4] font-medium">
              {statusMsg}
            </p>
          )}

          <div className="mt-5 pt-5 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCheckEmailGrant}
              disabled={checkingEmail}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#1B6849] dark:text-[#E4F0E4] hover:underline min-h-[40px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingEmail ? 'animate-spin' : ''}`} />
              <span>Vérifier un accès attribué à {user.email}</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8774E] hover:underline min-h-[40px]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Générer un code ou m’accorder l’accès (Admin)</span>
              </button>
            )}
          </div>
        </section>

        {/* Preview of the 2 guides */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(['objectif-forme-30', 'minceur-maison-90'] as ProgramId[]).map((pid) => {
            const meta = PROGRAM_META[pid];
            return (
              <article
                key={pid}
                className="rounded-3xl overflow-hidden bg-white/85 dark:bg-[#0C291C]/85 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 flex flex-col"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#E4F0E4] dark:bg-[#1B6849]/20">
                  <img
                    src={meta.image}
                    alt={meta.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <p className="text-xs text-[#1B6849] dark:text-[#E8774E] font-medium">
                      {meta.durationLabel}
                    </p>
                    <h2 className="mt-1 text-xl font-semibold">{meta.title}</h2>
                    <p className="mt-2 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/80 leading-relaxed">
                      {meta.tagline}
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs text-[#07452C]/85 dark:text-[#E4F0E4]/85">
                    {meta.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </section>

        <footer className="text-center pb-4">
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 underline underline-offset-2 hover:opacity-80"
          >
            Confidentialité & gestion de mes données
          </button>
        </footer>
      </div>
    </div>
  );
};
