import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, Flag, Plus, Save, Tag, Trash2, Users } from 'lucide-react';
import { DEFAULT_OFFERS } from '../data/saasCatalog';
import {
  adminDeleteCoupon,
  adminListAppointments,
  adminListCoupons,
  adminListReports,
  adminResolveReport,
  adminSaveCoupon,
  adminSaveOffer,
  deleteCommunityPost,
  fetchPublicOffers,
  updateAppointment,
} from '../lib/firestoreService';
import {
  AppointmentRecord,
  AppointmentStatus,
  CommunityReport,
  CouponRecord,
  OfferPlan,
} from '../types/app';

const ROLES_MATRIX = [
  { role: 'super_admin', label: 'Super Admin', scope: 'Accès complet configuration, rôles, offres, sécurité et audit.' },
  { role: 'admin', label: 'Administratrice', scope: 'Gestion des membres, codes, contenus, offres et statistiques agrégées.' },
  { role: 'content_manager', label: 'Responsable contenu', scope: 'Édition des recettes, programmes, semaines, articles et ressources.' },
  { role: 'dietitian', label: 'Diététicien(ne)', scope: 'Suivi nutritionnel Premium assigné uniquement (hors notes intimes non partagées).' },
  { role: 'coach', label: 'Coach sportif', scope: 'Suivi mouvement Premium assigné et comptes rendus de séance.' },
  { role: 'moderator', label: 'Modérateur(trice)', scope: 'Gestion des signalements et suppression de messages communautaires non conformes.' },
  { role: 'support', label: 'Support client', scope: 'Assistance accès, codes et demandes techniques sans accès aux données de santé.' },
  { role: 'client', label: 'Cliente', scope: 'Accès privé à son jardin et aux modules inclus dans son offre active.' },
];

export const AdminOffersTab: React.FC<{ onOffersChanged?: () => Promise<void> }> = ({
  onOffersChanged,
}) => {
  const [offers, setOffers] = useState<OfferPlan[]>(DEFAULT_OFFERS);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [newCode, setNewCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed_eur'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [oList, cList] = await Promise.all([fetchPublicOffers(), adminListCoupons()]);
    setOffers(oList.length > 0 ? oList : DEFAULT_OFFERS);
    setCoupons(cList);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const updateOfferField = <K extends keyof OfferPlan>(idx: number, key: K, val: OfferPlan[K]) => {
    setOffers((prev) => prev.map((o, i) => (i === idx ? { ...o, [key]: val } : o)));
  };

  const handleSaveOffer = async (offer: OfferPlan) => {
    setBusy(true);
    setMsg(null);
    try {
      await adminSaveOffer(offer);
      await onOffersChanged?.();
      setMsg(`Offre ${offer.name} enregistrée.`);
    } catch {
      setMsg('Erreur lors de la sauvegarde de l’offre.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean || discountValue <= 0) return;
    setBusy(true);
    try {
      await adminSaveCoupon({
        code: clean,
        discountType,
        discountValue,
        active: true,
        note: note.trim().slice(0, 120) || undefined,
      });
      setNewCode('');
      setNote('');
      setMsg(`Code promo ${clean} créé.`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-2xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-4 py-2.5 text-xs font-medium">
          {msg}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#E8774E]" />
          <span>Tarifs & durée des 4 offres</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {offers.map((offer, idx) => (
            <div
              key={offer.id}
              className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{offer.name}</h3>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offer.active}
                    onChange={(e) => updateOfferField(idx, 'active', e.target.checked)}
                    className="accent-[#07452C] dark:accent-[#E8774E]"
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="opacity-70">Prix EUR (€)</span>
                  <input
                    type="number"
                    min={0}
                    value={offer.priceEur}
                    onChange={(e) => updateOfferField(idx, 'priceEur', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Prix FCFA</span>
                  <input
                    type="number"
                    min={0}
                    value={offer.priceXof}
                    onChange={(e) => updateOfferField(idx, 'priceXof', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="opacity-70">Durée (jours)</span>
                  <input
                    type="number"
                    min={1}
                    value={offer.durationDays}
                    onChange={(e) => updateOfferField(idx, 'durationDays', Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveOffer(offer)}
                className="min-h-[40px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Enregistrer</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
        <h2 className="text-base font-semibold">Codes promotionnels (référence prestataire)</h2>
        <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            type="text"
            required
            maxLength={24}
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            placeholder="BIENVENUE15"
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs font-mono uppercase"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed_eur')}
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-2.5 text-xs"
          >
            <option value="percent">% réduction</option>
            <option value="fixed_eur">€ fixe</option>
          </select>
          <input
            type="number"
            min={1}
            max={1000}
            value={discountValue}
            onChange={(e) => setDiscountValue(Number(e.target.value))}
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
          />
          <input
            type="text"
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note interne…"
            className="min-h-[42px] rounded-xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 px-3 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] rounded-xl bg-[#07452C] dark:bg-[#E8774E] text-[#FBFCF6] px-4 text-xs font-medium inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </form>

        <div className="divide-y divide-[#07452C]/10 dark:divide-[#E4F0E4]/10 rounded-2xl border border-[#07452C]/10 dark:border-[#E4F0E4]/10 bg-[#FBFCF6] dark:bg-[#061810]">
          {coupons.length === 0 ? (
            <p className="p-4 text-xs text-center opacity-70">Aucun code promo enregistré.</p>
          ) : (
            coupons.map((c) => (
              <div key={c.code} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold">{c.code}</span> ·{' '}
                  {c.discountType === 'percent' ? `-${c.discountValue}%` : `-${c.discountValue} €`}{' '}
                  {c.note ? `· ${c.note}` : ''}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSaveCoupon({ ...c, active: !c.active });
                      await load();
                    }}
                    className="min-h-[32px] rounded-lg px-2.5 bg-[#E4F0E4] dark:bg-[#1B6849]/40 font-medium"
                  >
                    {c.active ? 'Actif' : 'Inactif'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteCoupon(c.code);
                      await load();
                    }}
                    className="text-[#B3431D] p-1"
                    aria-label="Supprimer le code promo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-3">
        <h2 className="text-base font-semibold inline-flex items-center gap-2">
          <Users className="w-4 h-4 text-[#1B6849] dark:text-[#E8774E]" />
          <span>Matrice des 8 rôles prévus (RBAC)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {ROLES_MATRIX.map((r) => (
            <div key={r.role} className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] p-3 border border-[#07452C]/10 dark:border-[#E4F0E4]/10">
              <div className="font-semibold">
                {r.label} <span className="font-mono font-normal opacity-60">({r.role})</span>
              </div>
              <p className="mt-0.5 opacity-80">{r.scope}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export const AdminModerationTab: React.FC = () => {
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReports(await adminListReports());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
      <h2 className="text-base font-semibold inline-flex items-center gap-2">
        <Flag className="w-4 h-4 text-[#E8774E]" />
        <span>Signalements communauté ({reports.filter((r) => r.status === 'open').length} ouvert(s))</span>
      </h2>
      {loading ? (
        <p className="text-xs opacity-70">Chargement…</p>
      ) : reports.length === 0 ? (
        <p className="text-xs opacity-70 py-4 text-center">Aucun signalement communautaire.</p>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#E8774E]">{rep.reason}</span>
                <span className="opacity-70 uppercase text-[11px]">{rep.status}</span>
              </div>
              <p className="italic opacity-85">« {rep.postExcerpt} »</p>
              {rep.status === 'open' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCommunityPost(rep.postId);
                      await adminResolveReport(rep.id, 'resolved');
                      await load();
                    }}
                    className="min-h-[34px] rounded-xl bg-[#B3431D] text-white px-3 font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Supprimer le message & clore</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminResolveReport(rep.id, 'dismissed');
                      await load();
                    }}
                    className="min-h-[34px] rounded-xl bg-[#E4F0E4] dark:bg-[#1B6849]/40 px-3 font-medium inline-flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>Classer sans suite</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const AdminAppointmentsTab: React.FC = () => {
  const [items, setItems] = useState<AppointmentRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminListAppointments();
      setItems(list);
      setNotes(Object.fromEntries(list.map((a) => [a.id, a.specialistNote || ''])));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpdate = async (id: string, status: AppointmentStatus) => {
    await updateAppointment(id, { status, specialistNote: (notes[id] || '').trim() });
    await load();
  };

  return (
    <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 space-y-4">
      <h2 className="text-base font-semibold inline-flex items-center gap-2">
        <Calendar className="w-4 h-4 text-[#E8774E]" />
        <span>Rendez-vous Premium ({items.length})</span>
      </h2>
      {loading ? (
        <p className="text-xs opacity-70">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="text-xs opacity-70 py-4 text-center">Aucune demande de rendez-vous Premium.</p>
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl bg-[#FBFCF6] dark:bg-[#061810] border border-[#07452C]/10 dark:border-[#E4F0E4]/10 p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-sm">{a.clientName}</span> ({a.clientEmail})
                  <div className="opacity-75">
                    {a.specialty} · {a.preferredDate} · {a.preferredSlot}
                  </div>
                </div>
                <span className="font-semibold uppercase text-[#1B6849] dark:text-[#E8774E]">
                  {a.status}
                </span>
              </div>
              {a.clientNote && <p className="opacity-85">Note cliente : {a.clientNote}</p>}
              <textarea
                rows={2}
                value={notes[a.id] || ''}
                onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                placeholder="Compte rendu partagé avec la cliente…"
                className="w-full rounded-xl bg-white dark:bg-[#0C291C] border border-[#07452C]/15 dark:border-[#E4F0E4]/15 p-2.5 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {(['confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void handleUpdate(a.id, st)}
                    className={`min-h-[34px] rounded-xl px-3 font-medium ${
                      st === 'confirmed'
                        ? 'bg-[#07452C] text-[#FBFCF6]'
                        : st === 'completed'
                          ? 'bg-[#1B6849] text-[#FBFCF6]'
                          : 'bg-[#E8774E]/15 text-[#B3431D] dark:text-[#FFB79D]'
                    }`}
                  >
                    {st === 'confirmed' ? 'Confirmer + sauvegarder note' : st === 'completed' ? 'Marquer terminé' : 'Annuler'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
