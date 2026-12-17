import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, ArrowRight, Leaf, Lock, Mail, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { HEALTH_NOTICE_TEXT } from '../data/demoPrograms';
import { AFRICAN_EUROPEAN_COUNTRIES } from '../data/saasCatalog';
import { LegalDocId } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';
import { useTheme } from './ThemeProvider';

interface AuthGateProps {
  onOpenPrivacy: () => void;
  onOpenLegal?: (doc: LegalDocId) => void;
  onBackToSite?: () => void;
  initialAction?: 'signin' | 'signup';
  selectedOfferName?: string;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  onOpenPrivacy,
  onOpenLegal,
  onBackToSite,
  initialAction = 'signin',
  selectedOfferName,
}) => {
  const { resolved, setPreference } = useTheme();
  const [mode, setMode] = useState<'google' | 'email'>(initialAction === 'signup' ? 'email' : 'google');
  const [emailAction, setEmailAction] = useState<'signin' | 'signup'>(initialAction);
  const [firstName, setFirstName] = useState('');
  const [country, setCountry] = useState('France');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setEmailAction(initialAction);
    if (initialAction === 'signup') {
      setMode('email');
    }
  }, [initialAction]);

  const openLegal = (doc: LegalDocId) => {
    if (onOpenLegal) {
      onOpenLegal(doc);
    } else {
      onOpenPrivacy();
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('La fenêtre de connexion a été fermée avant la fin.');
      } else if (msg.includes('unauthorized-domain')) {
        setError('Ce domaine doit être autorisé dans Firebase Authentication.');
      } else {
        setError('Impossible de finaliser la connexion Google pour le moment.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfoMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Saisis d’abord ton adresse e-mail ci-dessus pour recevoir le lien de réinitialisation.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setInfoMessage('Si un compte correspond à cet e-mail, un lien de réinitialisation vient d’être envoyé.');
    } catch {
      setError('Impossible d’envoyer l’e-mail de réinitialisation pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!email.trim() || password.length < 6) {
      setError('Merci de saisir un e-mail valide et un mot de passe d’au moins 6 caractères.');
      return;
    }
    if (emailAction === 'signup') {
      if (!firstName.trim()) {
        setError('Merci d’indiquer ton prénom.');
        return;
      }
      if (!termsAccepted) {
        setError('Merci d’accepter les CGU et CGV pour créer ton compte.');
        return;
      }
    }

    setLoading(true);
    try {
      if (emailAction === 'signup') {
        const cleanName = firstName.trim().slice(0, 80);
        try {
          sessionStorage.setItem(
            'sl_signup_draft',
            JSON.stringify({
              displayName: cleanName,
              country,
              marketingConsent,
              termsAccepted: true,
            })
          );
        } catch {
          // Ignore storage unavailability
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        await sendEmailVerification(cred.user);
        setInfoMessage(
          'Compte créé. Un e-mail de confirmation vient de t’être envoyé : valide-le puis reconnecte-toi.'
        );
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user);
          setInfoMessage(
            'Ton e-mail n’est pas encore vérifié. Nous venons de te renvoyer le lien de confirmation.'
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
        setError(
          'La connexion par e-mail n’est pas encore activée dans la console Firebase. Utilise la connexion Google ou active le fournisseur E-mail/Mot de passe dans Firebase Console.'
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
        setError('Identifiants incorrects. Vérifie ton e-mail et ton mot de passe.');
      } else if (msg.includes('email-already-in-use')) {
        setError('Un compte existe déjà avec cet e-mail. Essaie de te connecter.');
      } else {
        setError('Connexion par e-mail impossible pour le moment.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBFCF6] dark:bg-[#061810] text-[#07452C] dark:text-[#F4F7F2] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left / Hero botanical sanctuary */}
      <div className="relative lg:col-span-7 min-h-[260px] sm:min-h-[320px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-6 sm:p-10">
        <img
          src="/src/assets/images/sanctuary_botanical_hero_1796327931367.jpg"
          alt="Jardin botanique paisible baigné de lumière matinale"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#07452C]/92 via-[#07452C]/50 to-[#07452C]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-[#FBFCF6]">
            {onBackToSite && (
              <button
                type="button"
                onClick={onBackToSite}
                className="min-h-[40px] rounded-xl bg-[#FBFCF6]/15 backdrop-blur-md border border-[#FBFCF6]/20 px-3 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#FBFCF6]/25 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Retour au site</span>
              </button>
            )}
            <div className="flex items-center gap-2">
              <span className="h-9 w-9 rounded-xl bg-[#FBFCF6]/15 backdrop-blur-md flex items-center justify-center border border-[#FBFCF6]/20">
                <Leaf className="w-4 h-4" />
              </span>
              <span className="font-display font-semibold tracking-tight text-base whitespace-nowrap">
                SHAPELIFT
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#FBFCF6]/15 backdrop-blur-md border border-[#FBFCF6]/20 text-[#FBFCF6] hover:bg-[#FBFCF6]/25 transition-colors"
              aria-label={resolved === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
            >
              {resolved === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="relative z-10 max-w-xl pt-12 lg:pt-0 text-[#FBFCF6]">
          <p className="text-xs sm:text-sm text-[#E4F0E4]/90 font-medium">
            Compagnon quotidien · Objectif Forme 30 Jours & Programme 12 semaines
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl lg:text-5xl font-semibold leading-tight tracking-tight">
            Mon Jardin. À ton rythme, pas à pas.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#FBFCF6]/88 leading-relaxed max-w-lg">
            Un espace apaisant pour ancrer tes habitudes de mouvement, de repas, d’hydratation et de sommeil, sans pression ni culpabilité.
          </p>
        </div>
      </div>

      {/* Right / Auth Card */}
      <div className="lg:col-span-5 flex items-center justify-center px-5 py-8 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-5">
          {onBackToSite && (
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B6849] dark:text-[#E8774E] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour au site</span>
            </button>
          )}

          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Entrer dans ton jardin</h2>
            <p className="mt-1.5 text-sm text-[#07452C]/75 dark:text-[#E4F0E4]/75">
              Connecte-toi pour retrouver ta progression ou débloquer ton offre Shapelift.
            </p>
          </div>

          {selectedOfferName && (
            <div className="rounded-2xl bg-[#E4F0E4]/80 dark:bg-[#0C291C] border border-[#1B6849]/20 px-4 py-3 text-xs text-[#07452C] dark:text-[#E4F0E4]">
              Offre sélectionnée : <strong>{selectedOfferName}</strong>. Crée ton compte ou connecte-toi pour activer ton accès après commande.
            </div>
          )}

          {/* Mode tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#E4F0E4]/70 dark:bg-[#0C291C]">
            <button
              type="button"
              onClick={() => {
                setMode('google');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'google'
                  ? 'bg-white dark:bg-[#1B6849] text-[#07452C] dark:text-[#FBFCF6] shadow-sm'
                  : 'text-[#07452C]/70 dark:text-[#E4F0E4]/70 hover:text-[#07452C]'
              }`}
            >
              Avec Google
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'email'
                  ? 'bg-white dark:bg-[#1B6849] text-[#07452C] dark:text-[#FBFCF6] shadow-sm'
                  : 'text-[#07452C]/70 dark:text-[#E4F0E4]/70 hover:text-[#07452C]'
              }`}
            >
              Par e-mail
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-[#E8774E]/12 border border-[#E8774E]/35 px-4 py-3 text-sm text-[#9C3E1D] dark:text-[#FFB79D]"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 border border-[#1B6849]/25 px-4 py-3 text-sm text-[#07452C] dark:text-[#E4F0E4]"
            >
              {infoMessage}
            </div>
          )}

          {mode === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[52px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] font-medium text-base px-6 py-3.5 flex items-center justify-center gap-3 shadow-sm hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60"
              >
                <span>{loading ? 'Connexion en cours…' : 'Continuer avec Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-xs text-center text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Connexion rapide et sécurisée en un clic.
              </p>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEmailAction('signin');
                    setError(null);
                  }}
                  className={`font-medium pb-1 border-b-2 transition-colors ${
                    emailAction === 'signin'
                      ? 'border-[#E8774E] text-[#07452C] dark:text-[#FBFCF6]'
                      : 'border-transparent text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                  }`}
                >
                  J’ai déjà un compte
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailAction('signup');
                    setError(null);
                  }}
                  className={`font-medium pb-1 border-b-2 transition-colors ${
                    emailAction === 'signup'
                      ? 'border-[#E8774E] text-[#07452C] dark:text-[#FBFCF6]'
                      : 'border-transparent text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                  }`}
                >
                  Créer un compte
                </button>
              </div>

              {emailAction === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="auth-firstname" className="block text-xs font-medium mb-1">
                      Prénom
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#07452C]/50 dark:text-[#E4F0E4]/50" />
                      <input
                        id="auth-firstname"
                        type="text"
                        required
                        maxLength={80}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Ex : Awa"
                        className="w-full min-h-[44px] rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-country" className="block text-xs font-medium mb-1">
                      Pays
                    </label>
                    <select
                      id="auth-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                    >
                      {AFRICAN_EUROPEAN_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium mb-1">
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#07452C]/50 dark:text-[#E4F0E4]/50" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="prenom@exemple.fr"
                    className="w-full min-h-[44px] rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-xs font-medium">
                    Mot de passe
                  </label>
                  {emailAction === 'signin' && (
                    <button
                      type="button"
                      onClick={() => void handlePasswordReset()}
                      className="text-xs text-[#1B6849] dark:text-[#E8774E] hover:underline"
                    >
                      Mot de passe oublié ?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#07452C]/50 dark:text-[#E4F0E4]/50" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="6 caractères minimum"
                    className="w-full min-h-[44px] rounded-2xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#1B6849]"
                  />
                </div>
              </div>

              {emailAction === 'signup' && (
                <div className="space-y-2 pt-1 text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-[#07452C] dark:accent-[#E8774E]"
                    />
                    <span className="leading-snug text-[#07452C]/85 dark:text-[#E4F0E4]/85">
                      J’accepte les{' '}
                      <button
                        type="button"
                        onClick={() => openLegal('cgu')}
                        className="underline text-[#1B6849] dark:text-[#E8774E]"
                      >
                        CGU
                      </button>{' '}
                      et les{' '}
                      <button
                        type="button"
                        onClick={() => openLegal('cgv')}
                        className="underline text-[#1B6849] dark:text-[#E8774E]"
                      >
                        CGV
                      </button>{' '}
                      SHAPELIFT (obligatoire).
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={marketingConsent}
                      onChange={(e) => setMarketingConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-[#07452C] dark:accent-[#E8774E]"
                    />
                    <span className="leading-snug text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                      Je souhaite recevoir occasionnellement les conseils et nouveautés par e-mail (facultatif).
                    </span>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] font-medium text-sm px-6 py-3 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-60"
              >
                <span>
                  {loading
                    ? 'Patiente un instant…'
                    : emailAction === 'signup'
                      ? 'Créer mon compte'
                      : 'Me connecter'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Health & Adult Notice */}
          <div className="rounded-2xl bg-[#E4F0E4]/55 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#07452C] dark:text-[#E4F0E4]">
              <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0" />
              <span>Réservé aux adultes (18+) · Repère bien-être</span>
            </div>
            <p className="text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed">
              {HEALTH_NOTICE_TEXT}
            </p>
            <button
              type="button"
              onClick={() => openLegal('confidentialite')}
              className="text-xs font-medium underline underline-offset-2 text-[#1B6849] dark:text-[#E8774E] hover:opacity-80"
            >
              Confidentialité & protection de tes données
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
