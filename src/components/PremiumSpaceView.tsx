import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Calendar, Check, Clock, Lock, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import {
  createAppointment,
  fetchUserAppointments,
  updateAppointment,
} from '../lib/firestoreService';
import { UserPermissions } from '../lib/permissions';
import {
  AppointmentRecord,
  AppointmentSpecialty,
  AppointmentStatus,
  UserProfile,
} from '../types/app';

interface PremiumSpaceViewProps {
  user: User;
  profile: UserProfile;
  permissions: UserPermissions;
  onOpenOffers?: () => void;
}

const SPECIALTIES: AppointmentSpecialty[] = [
  'Bilan initial',
  'Nutrition & habitudes',
  'Activité physique',
  'Bilan final & continuité',
];

const SLOTS = ['09:00 – 09:45', '11:00 – 11:45', '14:30 – 15:15', '17:00 – 17:45', '19:00 – 19:45'];

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  requested: 'Demandé',
  confirmed: 'Confirmé',
  completed: 'Terminé',
  cancelled: 'Annulé',
};

export const PremiumSpaceView: React.FC<PremiumSpaceViewProps> = ({
  user,
  profile,
  permissions,
  onOpenOffers,
}) => {
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [specialty, setSpecialty] = useState<AppointmentSpecialty>('Bilan initial');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSlot, setPreferredSlot] = useState(SLOTS[0]);
  const [clientNote, setClientNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    if (!permissions.canAccessPremiumSpace) return;
    setLoading(true);
    try {
      const list = await fetchUserAppointments(user.uid);
      setAppointments(list);
    } finally {
      setLoading(false);
    }
  }, [permissions.canAccessPremiumSpace, user.uid]);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferredDate) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await createAppointment({
        clientUid: user.uid,
        clientName: profile.displayName || 'Membre',
        clientEmail: user.email || '',
        specialty,
        preferredDate,
        preferredSlot,
        clientNote: clientNote.trim().slice(0, 600) || undefined,
      });
      setPreferredDate('');
      setClientNote('');
      setFeedback('Ta demande de rendez-vous a bien été enregistrée. Un intervenant te confirmera le créneau.');
      await loadAppointments();
    } catch {
      setFeedback('Impossible d’envoyer la demande pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    await updateAppointment(id, { status: 'cancelled' });
    await loadAppointments();
  };

  if (!permissions.canAccessPremiumSpace) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
            Accompagnement humain renforcé
          </p>
          <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">Espace Premium</h1>
        </div>

        <section className="rounded-3xl bg-white dark:bg-[#0C291C] border border-[#07452C]/12 dark:border-[#E4F0E4]/12 p-7 sm:p-9 space-y-5">
          <div className="h-11 w-11 rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 text-[#E8774E] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-semibold">Un suivi individuel en plus de ton programme 12 semaines</h2>
          <p className="text-sm text-[#07452C]/80 dark:text-[#E4F0E4]/80 leading-relaxed max-w-2xl">
            L’espace Premium est réservé aux membres de la formule PREMIUM (90 jours). Il permet de planifier des rendez-vous individuels et de retrouver les comptes rendus partagés par ton intervenant.
          </p>
          <ul className="space-y-2 text-sm">
            {[
              'Bilan initial personnalisé et plan d’organisation adapté à ta réalité',
              'Demande de rendez-vous individuels (nutrition/habitudes, activité physique)',
              'Comptes rendus partagés directement dans cet espace',
              'Bilan final et plan de continuité après les 90 jours',
              'Accès au groupe privé Premium dans la communauté',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0 mt-1" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#061810] p-4 text-xs leading-relaxed">
            <strong>Transparence & cadre :</strong> les qualifications exactes des intervenants et les disponibilités sont communiquées avant toute confirmation. L’accompagnement reste strictement éducatif et non médical.
          </div>
          {onOpenOffers && (
            <button
              type="button"
              onClick={onOpenOffers}
              className="min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-6 text-sm font-medium"
            >
              Découvrir l’offre Premium
            </button>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#1B6849] dark:text-[#E8774E]">
          Suivi individuel · Comptes rendus
        </p>
        <h1 className="mt-0.5 text-2xl sm:text-3xl font-semibold tracking-tight">Espace Premium</h1>
      </div>

      <div className="rounded-2xl bg-[#E4F0E4]/70 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 text-xs leading-relaxed flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E] shrink-0 mt-0.5" />
        <span>
          <strong>Cadre d’intervention :</strong> tes rendez-vous portent sur l’organisation, les habitudes et l’accompagnement éducatif selon les qualifications de l’intervenant assigné. Ils ne remplacent pas un médecin.
        </span>
      </div>

      {feedback && (
        <div role="status" className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/35 px-4 py-3 text-xs font-medium">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Request form */}
        <form
          onSubmit={handleRequest}
          className="lg:col-span-5 rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4 self-start"
        >
          <h2 className="text-base font-semibold inline-flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#E8774E]" />
            <span>Demander un rendez-vous</span>
          </h2>

          <div>
            <label htmlFor="rdv-spec" className="block text-xs font-medium mb-1">
              Type de séance
            </label>
            <select
              id="rdv-spec"
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value as AppointmentSpecialty)}
              className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-sm"
            >
              {SPECIALTIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rdv-date" className="block text-xs font-medium mb-1">
                Date souhaitée
              </label>
              <input
                id="rdv-date"
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="rdv-slot" className="block text-xs font-medium mb-1">
                Créneau préféré
              </label>
              <select
                id="rdv-slot"
                value={preferredSlot}
                onChange={(e) => setPreferredSlot(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-sm"
              >
                {SLOTS.map((sl) => (
                  <option key={sl} value={sl}>
                    {sl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rdv-note" className="block text-xs font-medium mb-1">
              Sujet ou objectif de l’échange (facultatif)
            </label>
            <textarea
              id="rdv-note"
              rows={3}
              maxLength={600}
              value={clientNote}
              onChange={(e) => setClientNote(e.target.value)}
              placeholder="Ex : Adapter mes dîners aux horaires de travail, questions sur la semaine 3…"
              className="w-full rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-2xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] text-sm font-medium hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? 'Envoi…' : 'Envoyer ma demande'}
          </button>
        </form>

        {/* Appointments list */}
        <section className="lg:col-span-7 space-y-3">
          <h2 className="text-base font-semibold">Mes rendez-vous & comptes rendus</h2>
          {loading ? (
            <p className="text-sm opacity-70">Chargement…</p>
          ) : appointments.length === 0 ? (
            <div className="rounded-3xl bg-white/80 dark:bg-[#0C291C]/80 border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-8 text-center text-sm text-[#07452C]/70 dark:text-[#E4F0E4]/70">
              Aucun rendez-vous programmé pour l’instant. Utilise le formulaire pour proposer un créneau.
            </div>
          ) : (
            appointments.map((appt) => (
              <article
                key={appt.id}
                className="rounded-3xl bg-white/90 dark:bg-[#0C291C]/90 border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#1B6849] dark:text-[#E8774E]">
                      {STATUS_LABEL[appt.status]}
                    </p>
                    <h3 className="text-base font-semibold">{appt.specialty}</h3>
                    <p className="text-xs text-[#07452C]/75 dark:text-[#E4F0E4]/75 inline-flex items-center gap-1.5 mt-0.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {appt.preferredDate} · {appt.preferredSlot}
                      </span>
                    </p>
                  </div>
                  {(appt.status === 'requested' || appt.status === 'confirmed') && (
                    <button
                      type="button"
                      onClick={() => void handleCancel(appt.id)}
                      className="min-h-[36px] rounded-xl border border-[#E8774E]/35 px-3 text-xs font-medium text-[#B3431D] dark:text-[#FFB79D] inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Annuler</span>
                    </button>
                  )}
                </div>

                {appt.clientNote && (
                  <p className="text-xs text-[#07452C]/80 dark:text-[#E4F0E4]/80">
                    <strong>Ta note :</strong> {appt.clientNote}
                  </p>
                )}

                {appt.specialistNote && (
                  <div className="rounded-2xl bg-[#E4F0E4]/65 dark:bg-[#061810] p-4 space-y-1">
                    <p className="text-xs font-semibold inline-flex items-center gap-1.5 text-[#1B6849] dark:text-[#E8774E]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Compte rendu partagé</span>
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                      {appt.specialistNote}
                    </p>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
