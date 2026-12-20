import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Download,
  ExternalLink,
  Lightbulb,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import {
  buildAnalyticsCsv,
  buildTrafficSummary,
  DailySeriesPoint,
  PageEventRecord,
  RankedPageRow,
} from '../lib/analytics';
import { adminFetchPageEvents } from '../lib/firestoreService';

type PeriodDays = 7 | 14 | 30;

function DeltaBadge({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span className="text-[11px] text-[#07452C]/55 dark:text-[#E4F0E4]/55">
        Nouvelle période
      </span>
    );
  }
  const positive = value >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
        positive
          ? 'text-[#1B6849] dark:text-[#5ECE98]'
          : 'text-[#C24D27] dark:text-[#F49A78]'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>
        {positive ? '+' : ''}
        {value}% vs période préc.
      </span>
    </span>
  );
}

function RankedBarList({
  rows,
  emptyText,
  barColorClass,
}: {
  rows: RankedPageRow[];
  emptyText: string;
  barColorClass: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 py-4">{emptyText}</p>
    );
  }
  const maxVisits = Math.max(1, ...rows.map((r) => r.visits));

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.page} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium truncate">{row.label}</span>
            <span className="tabular-nums shrink-0 text-[#07452C]/75 dark:text-[#E4F0E4]/75">
              <strong className="text-[#07452C] dark:text-[#FBFCF6]">{row.visits}</strong>{' '}
              vues · {row.uniqueSessions} sess. · {row.sharePct}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#E4F0E4] dark:bg-[#061810] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
              style={{ width: `${Math.max(4, Math.round((row.visits / maxVisits) * 100))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminAnalyticsTab() {
  const [periodDays, setPeriodDays] = useState<PeriodDays>(7);
  const [events, setEvents] = useState<PageEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<DailySeriesPoint | null>(null);

  const loadEvents = useCallback(async (days: PeriodDays) => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetchPageEvents(days * 2);
      setEvents(data);
    } catch {
      setError('Impossible de charger les statistiques de visite pour le moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents(periodDays);
  }, [periodDays, loadEvents]);

  const summary = useMemo(
    () => buildTrafficSummary(events, periodDays),
    [events, periodDays]
  );

  useEffect(() => {
    if (summary.dailySeries.length > 0) {
      setSelectedDay(summary.dailySeries[summary.dailySeries.length - 1]);
    } else {
      setSelectedDay(null);
    }
  }, [summary.dailySeries]);

  const handleExportCsv = () => {
    const csv = buildAnalyticsCsv(summary);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shapelift-visites-${periodDays}j.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDailyVisits = Math.max(
    1,
    ...summary.dailySeries.map((d) => Math.max(d.visits, d.conversions))
  );

  const totalDevices = summary.devices.mobile + summary.devices.desktop;
  const desktopPct = totalDevices > 0 ? Math.round((100 - summary.devices.mobilePct) * 10) / 10 : 0;

  return (
    <div className="space-y-6">
      {/* Section Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#1B6849] dark:text-[#5ECE98]" />
            <span>Trafic, pages & conversions</span>
          </h2>
          <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
            Suivi direct anonyme sur toutes les pages du site et modules de l’application (sans cookie ni IP).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Période d’analyse"
            className="inline-flex rounded-2xl bg-[#E4F0E4]/75 dark:bg-[#061810] p-1 border border-[#07452C]/10 dark:border-[#E4F0E4]/10"
          >
            {([7, 14, 30] as PeriodDays[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodDays(d)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  periodDays === d
                    ? 'bg-[#07452C] dark:bg-[#5ECE98] text-[#FBFCF6] dark:text-[#041A11]'
                    : 'text-[#07452C]/75 dark:text-[#E4F0E4]/75 hover:text-[#07452C] dark:hover:text-[#FBFCF6]'
                }`}
              >
                {d} jours
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadEvents(periodDays)}
            disabled={loading}
            className="min-h-[44px] rounded-2xl border border-[#07452C]/12 dark:border-[#E4F0E4]/15 bg-white/85 dark:bg-[#0C291C] px-3.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#E4F0E4]/50 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!summary.hasData}
            className="min-h-[44px] rounded-2xl border border-[#07452C]/12 dark:border-[#E4F0E4]/15 bg-white/85 dark:bg-[#0C291C] px-3.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap hover:bg-[#E4F0E4]/50 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-[#E8774E]/15 border border-[#E8774E]/35 px-4 py-3 text-xs text-[#9C3818] dark:text-[#FFB79D]">
          {error}
        </div>
      )}

      {/* 4 Primary Decision KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">Visites totales</div>
          <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
            {summary.totalVisits}
          </div>
          <div className="mt-1.5 flex flex-col gap-0.5">
            <span className="text-[11px] opacity-75 tabular-nums">
              Site : {summary.publicVisits} · App : {summary.appVisits}
            </span>
            <DeltaBadge value={summary.visitsDeltaPct} />
          </div>
        </div>

        <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">Sessions uniques</div>
          <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
            {summary.uniqueSessions}
          </div>
          <div className="mt-1.5 flex flex-col gap-0.5">
            <span className="text-[11px] opacity-75 tabular-nums">
              {summary.pagesPerSession} p./sess. · rebond {summary.bounceRatePct}%
            </span>
            <DeltaBadge value={summary.sessionsDeltaPct} />
          </div>
        </div>

        <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
            Taux de clic Ebook (7 €)
          </div>
          <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums text-[#C24D27] dark:text-[#E8774E]">
            {summary.ebookCtrPct}%
          </div>
          <div className="mt-1.5 text-[11px] opacity-75 tabular-nums">
            {summary.ebookCtaClicks} clics sur {summary.ebookViews} vues /ebook
          </div>
        </div>

        <div className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5">
          <div className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
            Actions de conversion
          </div>
          <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums text-[#1B6849] dark:text-[#5ECE98]">
            {summary.totalConversions}
          </div>
          <div className="mt-1.5 text-[11px] opacity-75 tabular-nums">
            {summary.conversionRatePct}% des sessions actives
          </div>
        </div>
      </div>

      {/* Empty State Banner when no visits recorded yet */}
      {!loading && !summary.hasData && (
        <div className="rounded-3xl bg-[#E4F0E4]/60 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-5 flex items-start gap-3">
          <BarChart3 className="w-5 h-5 text-[#1B6849] dark:text-[#5ECE98] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed space-y-1">
            <p className="font-semibold">Aucune visite enregistrée sur cette période pour l’instant.</p>
            <p className="text-[#07452C]/75 dark:text-[#E4F0E4]/75">
              Dès qu’un visiteur ouvre l’accueil, la page <span className="font-medium">/ebook</span> ou un module de l’application, ses vues et clics apparaissent ici automatiquement. Pour suivre tes campagnes, ajoute par exemple <span className="font-mono text-[11px]">?utm_source=instagram</span> à ton lien.
            </p>
          </div>
        </div>
      )}

      {/* Daily Trend Chart (Pure Responsive CSS Bars — Zero External Deps) */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold">Évolution quotidienne ({periodDays} jours)</h3>
            <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
              Survole ou touche un jour pour afficher le détail exact.
            </p>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#1B6849] dark:bg-[#5ECE98]" />
              <span>Visites</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#E8774E]" />
              <span>Conversions</span>
            </span>
          </div>
        </div>

        {/* Selected day readout */}
        {selectedDay && (
          <div className="rounded-2xl bg-[#F4F8F2] dark:bg-[#061810] border border-[#07452C]/8 dark:border-[#E4F0E4]/8 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold tabular-nums">Journée du {selectedDay.label}</span>
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <span>
                Visites : <strong>{selectedDay.visits}</strong>
              </span>
              <span>
                Sessions : <strong>{selectedDay.uniqueSessions}</strong>
              </span>
              <span>
                Conversions : <strong className="text-[#C24D27] dark:text-[#E8774E]">{selectedDay.conversions}</strong>
              </span>
            </div>
          </div>
        )}

        <div className="pt-2 overflow-x-auto">
          <div
            className="flex items-end gap-1.5 sm:gap-2 min-w-[300px] h-44 px-1"
            role="img"
            aria-label={`Graphique des visites et conversions sur ${periodDays} jours`}
          >
            {summary.dailySeries.map((day) => {
              const visitHeight = day.visits > 0 ? Math.max(8, Math.round((day.visits / maxDailyVisits) * 100)) : 2;
              const convHeight =
                day.conversions > 0 ? Math.max(8, Math.round((day.conversions / maxDailyVisits) * 100)) : 0;
              const isSelected = selectedDay?.dateKey === day.dateKey;
              const showLabel = periodDays <= 14 || Number(day.dateKey.slice(-2)) % 3 === 1 || isSelected;

              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  onMouseEnter={() => setSelectedDay(day)}
                  title={`${day.label} : ${day.visits} visites, ${day.conversions} conversions`}
                  className={`flex-1 flex flex-col items-center justify-end gap-1.5 h-full group rounded-xl px-0.5 transition-colors ${
                    isSelected ? 'bg-[#E4F0E4]/70 dark:bg-[#1B6849]/25' : 'hover:bg-[#E4F0E4]/40 dark:hover:bg-[#1B6849]/15'
                  }`}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-0.5 pt-2">
                    <div
                      className={`w-full max-w-[14px] rounded-t-md transition-all duration-300 ${
                        day.visits > 0
                          ? 'bg-[#1B6849] dark:bg-[#5ECE98]'
                          : 'bg-[#07452C]/12 dark:bg-[#E4F0E4]/15'
                      }`}
                      style={{ height: `${visitHeight}%` }}
                    />
                    {convHeight > 0 && (
                      <div
                        className="w-full max-w-[10px] rounded-t-md bg-[#E8774E] transition-all duration-300"
                        style={{ height: `${convHeight}%` }}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] tabular-nums pb-1 ${
                      showLabel
                        ? isSelected
                          ? 'font-semibold text-[#07452C] dark:text-[#FBFCF6]'
                          : 'text-[#07452C]/60 dark:text-[#E4F0E4]/60'
                        : 'opacity-0 sm:opacity-35'
                    }`}
                  >
                    {day.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Conversion Funnel: Ebook -> Checkout & App */}
      <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-[#E8774E]" />
            <span>Entonnoir de conversion (Ebook, Paiements & Inscriptions)</span>
          </h3>
          <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
            Mesure précise des clics vers le paiement et des intentions d’inscription.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Visites /ebook', value: summary.ebookViews, sub: 'Point d’entrée pub' },
            {
              label: 'Clics Ebook 7 €',
              value: summary.ebookCtaClicks,
              sub: `${summary.ebookCtrPct}% des vues`,
              highlight: true,
            },
            {
              label: 'Clics « Découvrir l’app »',
              value: summary.ebookAppClicks,
              sub: `${summary.ebookAppCtrPct}% des vues`,
            },
            {
              label: 'Paiement SasPay (FCFA)',
              value: summary.saspayClicks,
              sub: 'Intentions Afrique',
            },
            {
              label: 'Paiement Whop (EUR)',
              value: summary.whopClicks,
              sub: 'Intentions Carte',
            },
            {
              label: 'Inscriptions & Newsletter',
              value: summary.signupOpens + summary.newsletterSignups,
              sub: `${summary.signupOpens} compt. · ${summary.newsletterSignups} mail`,
            },
          ].map((step) => (
            <div
              key={step.label}
              className={`rounded-2xl p-4 border ${
                step.highlight
                  ? 'bg-[#E8774E]/10 dark:bg-[#E8774E]/15 border-[#E8774E]/35'
                  : 'bg-[#F4F8F2] dark:bg-[#061810] border-[#07452C]/8 dark:border-[#E4F0E4]/10'
              }`}
            >
              <div className="text-[11px] leading-snug text-[#07452C]/70 dark:text-[#E4F0E4]/70">
                {step.label}
              </div>
              <div className="mt-1.5 text-2xl font-semibold tabular-nums">{step.value}</div>
              <div className="mt-0.5 text-[11px] opacity-75 tabular-nums">{step.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Ranked Public Pages & In-App Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold">Pages du site les plus visitées</h3>
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Accueil, page de vente ebook, offres, blog et formulaires.
              </p>
            </div>
            <ExternalLink className="w-4 h-4 text-[#07452C]/40 dark:text-[#E4F0E4]/40 shrink-0" />
          </div>
          <RankedBarList
            rows={summary.topPublicPages}
            emptyText="Aucune vue publique enregistrée sur cette période."
            barColorClass="bg-[#1B6849] dark:bg-[#5ECE98]"
          />
        </section>

        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Modules de l’app les plus utilisés</h3>
            <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
              Écrans réellement consultés par les membres connectées.
            </p>
          </div>
          <RankedBarList
            rows={summary.topAppTabs}
            emptyText="Aucune visite interne d’onglet enregistrée sur cette période."
            barColorClass="bg-[#E8774E]"
          />
        </section>
      </div>

      {/* Acquisition Sources + Device Split & Decision Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold">Sources de trafic</h3>
            <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
              Détectées automatiquement via référent ou paramètre <span className="font-mono">utm_source</span>.
            </p>
          </div>

          {summary.sources.length === 0 ? (
            <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65 py-4">
              Les sources apparaîtront dès les premières visites.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-[#07452C]/60 dark:text-[#E4F0E4]/60 border-b border-[#07452C]/10 dark:border-[#E4F0E4]/10">
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 px-2 font-medium text-right">Vues</th>
                    <th className="py-2 px-2 font-medium text-right">Sessions</th>
                    <th className="py-2 px-2 font-medium text-right">Part</th>
                    <th className="py-2 pl-2 font-medium text-right">CTR Ebook</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#07452C]/6 dark:divide-[#E4F0E4]/8">
                  {summary.sources.map((src) => (
                    <tr key={src.source}>
                      <td className="py-2.5 pr-3 font-medium">{src.label}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{src.visits}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{src.uniqueSessions}</td>
                      <td className="py-2.5 px-2 text-right tabular-nums">{src.sharePct}%</td>
                      <td className="py-2.5 pl-2 text-right tabular-nums font-semibold text-[#C24D27] dark:text-[#E8774E]">
                        {src.ebookViews > 0 ? `${src.ebookCtrPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-5">
          {/* Device Split */}
          <section className="rounded-3xl bg-white/90 dark:bg-[#0C291C] border border-[#07452C]/10 dark:border-[#E4F0E4]/12 p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold">Appareils des visiteuses</h3>
              <p className="text-xs text-[#07452C]/65 dark:text-[#E4F0E4]/65">
                Répartition par session unique (smartphone vs ordinateur).
              </p>
            </div>

            <div className="h-3 rounded-full bg-[#E4F0E4] dark:bg-[#061810] overflow-hidden flex">
              <div
                className="h-full bg-[#1B6849] dark:bg-[#5ECE98] transition-all duration-300"
                style={{ width: `${totalDevices > 0 ? summary.devices.mobilePct : 50}%` }}
              />
              <div
                className="h-full bg-[#E8774E] transition-all duration-300"
                style={{ width: `${totalDevices > 0 ? desktopPct : 50}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-2.5 rounded-2xl bg-[#F4F8F2] dark:bg-[#061810] p-3">
                <Smartphone className="w-4 h-4 text-[#1B6849] dark:text-[#5ECE98] shrink-0" />
                <div>
                  <div className="font-semibold tabular-nums">
                    {summary.devices.mobilePct}% Mobile
                  </div>
                  <div className="text-[11px] opacity-70 tabular-nums">
                    {summary.devices.mobile} sessions
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-2xl bg-[#F4F8F2] dark:bg-[#061810] p-3">
                <Monitor className="w-4 h-4 text-[#E8774E] shrink-0" />
                <div>
                  <div className="font-semibold tabular-nums">{desktopPct}% Ordinateur</div>
                  <div className="text-[11px] opacity-70 tabular-nums">
                    {summary.devices.desktop} sessions
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Actionable Decision Insights */}
          <section className="rounded-3xl bg-[#07452C] dark:bg-[#123828] text-[#FBFCF6] p-6 space-y-3">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#5ECE98]" />
              <span>Pistes pour décider</span>
            </h3>
            <ul className="space-y-2 text-xs leading-relaxed text-[#E4F0E4]">
              {summary.insights.map((tip, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#5ECE98] shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
