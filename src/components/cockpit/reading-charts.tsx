import { formatCount, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

/** A common zero baseline and a round upper bound, also for an empty period. */
export function scaleCeiling(max: number) {
  if (max <= 0) return 0;
  const unit = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 4, 5, 6, 8, 10].find(n => n * unit >= max) ?? 10) * unit;
}

// Axis ticks can fall between whole dirhams even when booked amounts are integers.
const axisNumber = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export const axisMAD = (amount: number) => axisNumber.format(amount) + " MAD";

export function PeriodComparison({ rows, lang }: { rows: {label: string; amount: number}[]; lang: Locale }) {
  const cap = scaleCeiling(Math.max(...rows.map(r => r.amount)));
  return <figure className="period-comparison"><figcaption>{lang === "fr" ? "Réservations TTC · comparaison des périodes" : "الحجوزات شاملة الضريبة · مقارنة الفترتين"}</figcaption>
    {rows.map((row, i) => <div key={i} className="comparison-record"><span>{row.label}</span><b dir="ltr">{formatMAD(row.amount)}</b>
      <span className="comparison-track" dir="ltr" aria-hidden="true"><i style={{width: (cap ? row.amount / cap * 100 : 0) + "%"}}/></span></div>)}
    <div className="read-axis" dir="ltr"><span>0 MAD</span>{cap > 0 && <><span>{axisMAD(cap / 2)}</span><span>{axisMAD(cap)}</span></>}</div>
  </figure>;
}

/** Ordered count samples: there are no per-observation timestamps in this series. */
export function CountHistory({ values, lang }: { values: number[]; lang: Locale }) {
  const min = Math.min(...values), max = Math.max(...values);
  const y = (n: number) => max === min ? 16 : 29 - (n-min) / (max-min) * 26;
  const points = values.map((n,i) => (2 + 196*i/(values.length-1)) + "," + y(n)).join(" ");
  const fr = lang === "fr";
  return <span className="count-history"><span>{fr ? "Évolution sur" : "التغير خلال"} {formatCount(values.length)} {fr ? "relevés" : "قراءة"}</span>
    <span className="count-plot" dir="ltr"><span aria-hidden="true">{max}{min !== max && <><br/>{min}</>}</span><svg viewBox="0 0 200 32" preserveAspectRatio="none" role="img" aria-label={fr ? "Locations par relevé : " + values.join(", ") : "الكراءات لكل قراءة: " + values.join("، ")}>
      <path d={max === min ? "M0 16h200" : "M0 3h200M0 29h200"} className="count-guides"/><polyline points={points}/></svg></span>
    <span className="count-ends" dir="ltr"><span>{fr ? "Début" : "البداية"} · {values[0]}</span><span>{fr ? "Fin" : "النهاية"} · {values.at(-1)}</span></span></span>;
}
