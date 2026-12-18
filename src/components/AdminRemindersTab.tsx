import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Bell, Check, Copy, Play, RefreshCw, Save, Send } from 'lucide-react';
import {
  AdminDispatchSummary,
  AdminSchedulerStatus,
  fetchAdminReminderStatus,
  saveAdminReminderCampaign,
  triggerAdminReminderDispatch,
} from '../lib/reminders';

interface AdminRemindersTabProps {
  user: User;
}

export const AdminRemindersTab: React.FC<AdminRemindersTabProps> = ({ user }) => {
  const [status, setStatus] = useState<AdminSchedulerStatus | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [defaultTime, setDefaultTime] = useState('08:30');
  const [subject, setSubject] = useState('SHAPELIFT — Ton petit rappel quotidien');
  const [messageBody, setMessageBody] = useState(
    'Bonjour {prenom}, prends un instant pour toi aujourd’hui : valide tes habitudes et note tes repas dans ton jardin SHAPELIFT, à ton rythme.'
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmForceAll, setConfirmForceAll] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AdminDispatchSummary | null>(null);
  const [copiedCron, setCopiedCron] = useState(false);

  const cronUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/cron/reminders`
      : '/api/cron/reminders';

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchAdminReminderStatus(user);
      if (s) {
        setStatus(s);
        setEnabled(s.campaign.enabled);
        setDefaultTime(s.campaign.defaultTime);
        setSubject(s.campaign.subject);
        setMessageBody(s.campaign.messageBody);
        setLastResult(s.lastDispatch);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await saveAdminReminderCampaign(user, {
        enabled,
        defaultTime,
        subject,
        messageBody,
      });
      if (res.ok) {
        setFeedback('Modèle et heure fixe par défaut enregistrés.');
        await loadStatus();
      } else {
        setFeedback(res.error || 'Impossible d’enregistrer la configuration.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDispatch = async (dryRun: boolean, forceAll: boolean) => {
    setBusy(true);
    setFeedback(null);
    setConfirmForceAll(false);
    try {
      const res = await triggerAdminReminderDispatch(user, { dryRun, forceAll });
      if (res.ok && res.summary) {
        setLastResult(res.summary);
        setFeedback(
          dryRun
            ? `Simulation terminée : ${res.summary.due} rappel(s) prêt(s) sur ${res.summary.checked} profil(s) vérifié(s).`
            : res.summary.emailTransportConfigured
              ? `Envoi terminé : ${res.summary.sent} e-mail(s) envoyé(s), ${res.summary.skippedAlreadySent} déjà envoyé(s) aujourd’hui, ${res.summary.failed} échec(s).`
              : `Aucun e-mail réel envoyé : ajoute la variable RESEND_API_KEY côté serveur (${res.summary.due} cliente(s) éligible(s)).`
        );
        await loadStatus();
      } else {
        setFeedback(res.error || 'Erreur lors du lancement.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCron = async () => {
    try {
      await navigator.clipboard.writeText(cronUrl);
      setCopiedCron(true);
      window.setTimeout(() => setCopiedCron(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 py-3 text-xs font-medium text-[#07452C] dark:text-[#FBFCF6]"
        >
          {feedback}
        </div>
      )}

      {/* Summary counters */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#E8774E]" />
              <span>Planificateur automatique de rappels</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#07452C]/70 dark:text-[#E4F0E4]/70">
              Seules les clientes ayant activé leur consentement e-mail reçoivent un rappel à leur heure fixe. Aucune note privée n’est lue.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="min-h-[38px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-xs">
          <div>
            <div className="opacity-65">Relais e-mail (Resend)</div>
            <div className="mt-0.5 text-sm font-semibold">
              {status?.emailTransportConfigured ? 'Configuré' : 'À configurer'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Clé planificateur (Cron)</div>
            <div className="mt-0.5 text-sm font-semibold">
              {status?.cronSecretConfigured ? 'Configurée' : 'À configurer'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Planificateur serveur</div>
            <div className="mt-0.5 text-sm font-semibold">
              {status?.inProcessSchedulerRunning ? 'Actif (chaque min)' : 'Via Cron externe'}
            </div>
          </div>
          <div>
            <div className="opacity-65">Abonnées en mémoire</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums">
              {status?.activeInMemorySubscribers ?? 0}
            </div>
          </div>
        </div>
      </section>

      {/* Campaign configuration */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Message quotidien & heure fixe par défaut</h3>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-[#07452C] dark:accent-[#E8774E]"
            />
            <span>Envoi automatique activé</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="space-y-1 text-xs">
            <span className="opacity-70">Heure fixe par défaut</span>
            <input
              type="time"
              value={defaultTime}
              onChange={(e) => setDefaultTime(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 tabular-nums"
            />
          </label>
          <label className="sm:col-span-3 space-y-1 text-xs">
            <span className="opacity-70">Objet de l’e-mail</span>
            <input
              type="text"
              maxLength={140}
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="opacity-70">
            Message bienveillant (utilise <code className="font-mono">{'{prenom}'}</code> pour personnaliser)
          </span>
          <textarea
            rows={3}
            maxLength={800}
            required
            value={messageBody}
            onChange={(e) => setMessageBody(e.target.value)}
            className="w-full rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 py-2.5 text-xs leading-relaxed"
          />
        </label>

        <div className="rounded-2xl bg-[#E4F0E4]/50 dark:bg-[#061810]/70 p-3.5 text-xs">
          <span className="font-semibold block mb-1">Aperçu :</span>
          <p className="opacity-85 leading-relaxed">
            {messageBody.replace(/\{prenom\}/gi, 'Amina')}
          </p>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-5 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Enregistrer le modèle</span>
        </button>
      </form>

      {/* Manual dispatch & cron endpoint */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold">Synchroniser & déclencher un envoi</h3>
          <p className="mt-0.5 text-xs opacity-70">
            Charge les clientes inscrites depuis la base, vérifie leur heure fixe locale (fenêtre de 30 min) et évite les doublons du jour.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDispatch(true, false)}
            className="min-h-[42px] rounded-xl border border-[#07452C]/20 dark:border-[#E4F0E4]/20 px-4 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#E4F0E4]/45 disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Simuler (sans envoyer)</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDispatch(false, false)}
            className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Envoyer aux créneaux en cours</span>
          </button>

          {!confirmForceAll ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmForceAll(true)}
              className="min-h-[42px] rounded-xl border border-[#E8774E]/40 text-[#8C3618] dark:text-[#FFB79D] px-4 text-xs font-medium hover:bg-[#E8774E]/10 disabled:opacity-60"
            >
              Envoyer à toutes les inscrites
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDispatch(false, true)}
                className="min-h-[42px] rounded-xl bg-[#B3431D] text-white px-4 text-xs font-medium"
              >
                Confirmer l’envoi global
              </button>
              <button
                type="button"
                onClick={() => setConfirmForceAll(false)}
                className="min-h-[42px] rounded-xl border border-[#07452C]/15 px-3 text-xs"
              >
                Annuler
              </button>
            </div>
          )}
        </div>

        {lastResult && (
          <div className="pt-3 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 text-xs flex flex-wrap gap-x-5 gap-y-1 opacity-80 tabular-nums">
            <span>Dernier passage : {new Date(lastResult.executedAt).toLocaleString('fr-FR')}</span>
            <span>Vérifiées : {lastResult.checked}</span>
            <span>Éligibles : {lastResult.due}</span>
            <span>Envoyées : {lastResult.sent}</span>
            <span>Déjà envoyées : {lastResult.skippedAlreadySent}</span>
            <span>Échecs : {lastResult.failed}</span>
          </div>
        )}

        <div className="pt-4 border-t border-[#07452C]/10 dark:border-[#E4F0E4]/10 space-y-2">
          <div className="text-xs font-semibold">Automatisation à heure fixe (Vercel Cron / cron-job.org)</div>
          <p className="text-xs opacity-75 leading-relaxed">
            Vercel déclenche déjà un passage quotidien à 08:00 UTC (plan gratuit). Pour respecter l’heure exacte de chaque cliente toutes les 15 minutes, appelle cette URL depuis un planificateur gratuit (ex. cron-job.org) avec l’en-tête{' '}
            <code className="font-mono">Authorization: Bearer CRON_SECRET</code> :
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={cronUrl}
              aria-label="URL du planificateur Cron"
              className="flex-1 min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => void handleCopyCron()}
              className="min-h-[40px] rounded-xl border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-medium inline-flex items-center gap-1.5"
            >
              {copiedCron ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCron ? 'Copié' : 'Copier'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
