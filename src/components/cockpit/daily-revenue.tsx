import { useState } from "react";
import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

/** One bar per Casablanca civil day in the selected reporting window. */
export function DailyRevenue({ values, start, lang }: { values: number[]; start: string; lang: Locale }) {
  const [cursor, setCursor] = useState(values.length - 1);
  const index = Math.min(cursor, values.length - 1);
  const max = Math.max(1, ...values);
  const first = jourCivilMaroc(new Date(start));
  const date = (day: number) => instantEnMaroc(ajouterJours(first, day)).toLocaleDateString(lang === "fr" ? "fr-MA" : "ar-MA", { timeZone: "Africa/Casablanca", day: "numeric", month: "short" });
  return <figure className="studio-daily">
    <figcaption>{lang === "fr" ? "Réservations TTC par jour" : "مبلغ الحجوزات اليومي"}<strong>{formatMAD(values[index])}</strong></figcaption>
    <div className="studio-bars" aria-hidden="true">{values.map((value, i) => <i key={i} data-active={i === index} style={{ height: `${Math.max(2, value / max * 100)}%` }} />)}</div>
    <label><span>{date(index)}</span><input type="range" min={0} max={values.length - 1} value={index} onChange={e => setCursor(Number(e.target.value))} aria-label={lang === "fr" ? "Explorer les montants par jour" : "استعراض المبالغ اليومية"} aria-valuetext={`${date(index)} · ${formatMAD(values[index])}`} /></label>
  </figure>;
}
