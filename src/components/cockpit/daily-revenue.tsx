"use client";

import * as React from "react";
import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

/** Daily booked TTC across the selected period — neutral ink bars, no meaningless slider.
 *  Falls back to a compact ledger when data has <= 2 non-zero days. */
export function DailyRevenue({ values, start, lang }: { values: number[]; start: string; lang: Locale }) {
  const [hovered, setHovered] = React.useState<number | null>(null);
  const first = jourCivilMaroc(new Date(start));
  const formatDay = (day: number) =>
    instantEnMaroc(ajouterJours(first, day)).toLocaleDateString(lang === "fr" ? "fr-MA" : "ar-MA", {
      timeZone: "Africa/Casablanca",
      day: "numeric",
      month: "short",
    });

  const nonZero = values
    .map((amount, index) => ({ index, amount, label: formatDay(index) }))
    .filter((entry) => entry.amount > 0);

  if (nonZero.length <= 2) {
    if (nonZero.length === 0) return null;
    return (
      <div className="r4-chart-wrap mb-3">
        <div className="flex items-center justify-between text-xs font-semibold text-[var(--r4-muted)]">
          <span>{lang === "fr" ? "Jours avec réservations TTC" : "الأيام ذات الحجوزات"}</span>
        </div>
        <ul className="divide-y divide-[var(--r4-hairline)] text-sm">
          {nonZero.map((entry) => (
            <li key={entry.index} className="flex items-center justify-between py-1.5">
              <span className="text-[var(--r4-muted)]">{entry.label}</span>
              <strong className="tabular-nums text-[var(--r4-ink)]" dir="ltr">
                {formatMAD(entry.amount)}
              </strong>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const max = Math.max(1, ...values);
  const activeIdx = hovered ?? nonZero[nonZero.length - 1]?.index ?? values.length - 1;

  return (
    <figure className="r4-chart-wrap mb-3">
      <figcaption className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--r4-muted)]">
          {lang === "fr" ? "Réservations TTC par jour" : "مبلغ الحجوزات اليومي"}
        </span>
        <span className="tabular-nums text-[var(--r4-ink)] font-semibold" dir="ltr">
          {formatDay(activeIdx)} · {formatMAD(values[activeIdx] ?? 0)}
        </span>
      </figcaption>
      <div className="r4-chart-bars" role="img" aria-label={lang === "fr" ? "Répartition journalière des réservations TTC" : "التوزيع اليومي لمبالغ الحجوزات"}>
        {values.map((value, index) => (
          <div
            key={index}
            className="r4-chart-bar-col"
            onMouseEnter={() => setHovered(index)}
            onMouseLeave={() => setHovered(null)}
            title={`${formatDay(index)} : ${formatMAD(value)}`}
          >
            <div
              className="r4-chart-bar"
              data-zero={value <= 0}
              style={{ height: `${Math.max(4, Math.round((value / max) * 100))}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-[var(--r4-muted)] tabular-nums">
        <span>{formatDay(0)}</span>
        <span>{formatDay(values.length - 1)}</span>
      </div>
    </figure>
  );
}
