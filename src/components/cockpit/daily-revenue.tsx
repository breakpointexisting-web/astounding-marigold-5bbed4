import { useState } from "react";
import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { axisMAD, scaleCeiling } from "./reading-charts";

/** Left-to-right chronology, like the slider's keyboard progression, in both locales. */
export function DailyRevenue({ values, start, lang }: { values: number[]; start: string; lang: Locale }) {
  const [cursor, setCursor] = useState(values.length - 1);
  const index = Math.min(cursor, values.length - 1);
  const cap = scaleCeiling(Math.max(...values));
  const first = jourCivilMaroc(new Date(start));
  const date = (day: number) => instantEnMaroc(ajouterJours(first, day)).toLocaleDateString(lang === "fr" ? "fr-MA" : "ar-MA", { numberingSystem:"latn", timeZone:"Africa/Casablanca", day:"numeric", month:"short" });
  const name = lang === "fr" ? "Explorer les montants par jour" : "استعراض المبالغ اليومية";
  return <figure className="daily-reading"><figcaption>{lang === "fr" ? "Montant des réservations TTC par jour" : "مبلغ الحجوزات اليومي شامل الضريبة"}</figcaption>
    <div className="daily-frame" dir="ltr"><div className="daily-ticks">{cap > 0 && <><span>{axisMAD(cap)}</span><span>{axisMAD(cap/2)}</span></>}<span>0 MAD</span></div>
      <div className="daily-bars" aria-hidden="true">{values.map((v,i)=><i key={i} data-selected={i===index} style={{height:(cap ? v/cap*100 : 0)+"%"}}/>)}</div>
      <div className="daily-dates"><span>{date(0)}</span><span>{date(values.length-1)}</span></div></div>
    <label><span>{date(index)} · <bdi>{formatMAD(values[index])}</bdi></span><input dir="ltr" type="range" min={0} max={values.length-1} value={index} onChange={e=>setCursor(Number(e.target.value))} aria-label={name} aria-valuetext={date(index)+" · "+formatMAD(values[index])}/></label>
  </figure>;
}
