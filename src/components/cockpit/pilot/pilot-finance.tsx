"use client";

/* ============================================================
   CENTRE DE PILOTAGE — mini-résumé finances (refonte, phase 3)
   ------------------------------------------------------------
   Deux courbes CUMULÉES jour par jour : mois en cours (M, trait plein)
   et M-1 à date (pointillé gris), marqueur sur aujourd'hui, tooltip,
   axe MAD à l'échelle adaptée. Le détail (barres par jour, comparaison
   de périodes, recouvrement) vit dans le panneau « Finances ».

   Décision de cadrage : l'API live ne renvoie que `prevTotal` (pas de
   série M-1 jour par jour) et l'API n'est pas modifiée. En live, seul le
   point « M-1 à date » est tracé ; la courbe M-1 complète n'apparaît que
   lorsque `prevSpark` existe (démo).
   ============================================================ */

import * as React from "react";
import { ArrowRight } from "lucide-react";
import type { KpiData, Locale } from "@/lib/cockpit/dashboard-types";
import { formatMAD, formatSigned } from "@/lib/cockpit/dashboard-cockpit";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import { scaleCeiling } from "../reading-charts";

const W = 640, H = 200, PAD = { top: 16, bottom: 28, start: 64, end: 16 };

export function cumulative(values: number[]) {
  let sum = 0;
  return values.map(v => (sum += v));
}

/** Libellé d'axe compact : 0, 20 k, 1,5 M (chiffres latins, MAD en légende). */
export function axisCompact(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00A0M`;
  if (n >= 1_000) return `${(n / 1_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00A0k`;
  return String(n);
}

export function PilotFinance({ revenue, periodFrom, now, lang, onOpen }: {
  revenue?: KpiData; periodFrom: string; now: string; lang: Locale; onOpen?: () => void;
}) {
  const fr = lang === "fr";
  const rtl = lang === "ar";
  const [hover, setHover] = React.useState<number | null>(null);
  const current = cumulative(revenue?.spark ?? []);
  const previous = revenue?.prevSpark?.length ? cumulative(revenue.prevSpark) : null;
  const first = jourCivilMaroc(new Date(periodFrom));
  const today = jourCivilMaroc(new Date(now));
  const daysInMonth = new Date(Date.UTC(first.annee, first.mois, 0)).getUTCDate();
  const todayIndex = Math.max(0, Math.min(daysInMonth - 1, today.jour - first.jour));
  const prevAtDate = revenue?.prevTotal;
  const max = scaleCeiling(Math.max(current.at(-1) ?? 0, previous?.at(-1) ?? 0, prevAtDate ?? 0, 1));
  const plotW = W - PAD.start - PAD.end, plotH = H - PAD.top - PAD.bottom;
  // RTL : l'axe du temps est inversé (le 1er du mois à droite).
  const x = (i: number) => {
    const ltr = PAD.start + (daysInMonth > 1 ? i / (daysInMonth - 1) : 0) * plotW;
    return rtl ? W - ltr : ltr;
  };
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const path = (pts: number[]) => pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [0, 0.5, 1].map(f => f * max);
  const dayLabel = (i: number) => new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" })
    .format(new Date(`${cleJour(ajouterJours(first, i))}T12:00:00Z`));
  const delta = revenue?.delta;
  const shown = hover ?? Math.min(todayIndex, Math.max(0, current.length - 1));

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    const ltrRatio = rtl ? 1 - ratio : ratio;
    const i = Math.round(ltrRatio * (daysInMonth - 1));
    setHover(Math.max(0, Math.min(current.length - 1, i)));
  };

  return (
    <section className="pilot-panel pilot-finance" aria-labelledby="ck-kpi-title">
      <header className="pilot-panel-head">
        <div>
          <p className="pilot-eyebrow">{fr ? "Finances" : "المالية"}</p>
          <h2 id="ck-kpi-title" tabIndex={-1}>{fr ? "CA cumulé du mois" : "رقم المعاملات التراكمي للشهر"}</h2>
        </div>
        {onOpen && <button type="button" className="pilot-link" onClick={onOpen}>
          {fr ? "Voir les finances" : "عرض المالية"}<ArrowRight size={16} className="pilot-dir" aria-hidden="true" />
        </button>}
      </header>
      {current.length === 0 ? (
        <div className="pilot-empty"><strong>{fr ? "Aucune réservation ce mois-ci" : "لا توجد حجوزات هذا الشهر"}</strong></div>
      ) : (
        <div className="pilot-finance-body">
          <dl className="pilot-finance-legend">
            <div><dt><i data-series="m" aria-hidden="true" />{fr ? "Mois en cours" : "الشهر الحالي"}</dt><dd dir="ltr">{formatMAD(current.at(-1))}</dd></div>
            {prevAtDate != null && <div><dt><i data-series="prev" aria-hidden="true" />{fr ? "M-1 à date" : "الشهر السابق في نفس التاريخ"}</dt><dd dir="ltr">{formatMAD(prevAtDate)}</dd></div>}
            {/* Variation en texte neutre : jamais de grand chiffre rouge. */}
            {delta != null && <div><dt>{fr ? "Écart" : "الفرق"}</dt><dd dir="ltr" className="pilot-finance-delta">{formatSigned(delta, revenue?.deltaUnit ?? "pct")}</dd></div>}
          </dl>
          <figure className="pilot-chart">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" preserveAspectRatio="none"
              aria-label={fr ? `CA cumulé : ${formatMAD(current.at(-1))} au ${dayLabel(current.length - 1)}${prevAtDate != null ? `, contre ${formatMAD(prevAtDate)} le mois précédent à date` : ""}`
                : `رقم المعاملات التراكمي: ${formatMAD(current.at(-1))}`}>
              {ticks.map(v => <g key={v}>
                <line className="pilot-grid" x1={PAD.start} x2={W - PAD.end} y1={y(v)} y2={y(v)} />
                <text className="pilot-axis" x={rtl ? W - 8 : 8} y={y(v) + 4} textAnchor={rtl ? "end" : "start"}>{axisCompact(v)}</text>
              </g>)}
              {[0, todayIndex, daysInMonth - 1].filter((v, i, a) => a.indexOf(v) === i).map(i =>
                <text key={i} className="pilot-axis" x={x(i)} y={H - 8} textAnchor="middle">{dayLabel(i)}</text>)}
              <line className="pilot-today" x1={x(todayIndex)} x2={x(todayIndex)} y1={PAD.top} y2={H - PAD.bottom} />
              {previous && <path className="pilot-line-prev" d={path(previous.slice(0, Math.max(current.length, 1)))} />}
              <path className="pilot-line-m" d={path(current)} />
              {!previous && prevAtDate != null && <circle className="pilot-dot-prev" cx={x(current.length - 1)} cy={y(prevAtDate)} r={4} />}
              <circle className="pilot-dot-m" cx={x(shown)} cy={y(current[shown] ?? 0)} r={5} />
              <rect x={PAD.start} y={PAD.top} width={plotW} height={plotH} fill="transparent"
                onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
            </svg>
            <figcaption className="pilot-tooltip" role="status" aria-live="polite">
              <b>{dayLabel(shown)}</b>
              <span dir="ltr">{formatMAD(current[shown])}</span>
              {previous?.[shown] != null && <span className="pilot-muted"> · M-1 <bdi dir="ltr">{formatMAD(previous[shown])}</bdi></span>}
            </figcaption>
          </figure>
        </div>
      )}
    </section>
  );
}
