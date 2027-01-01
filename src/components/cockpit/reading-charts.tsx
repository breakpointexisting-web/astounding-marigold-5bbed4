import { Minus, TrendingDown, TrendingUp } from "lucide-react";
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
export const axisMAD = (amount: number) => axisNumber.format(amount) + "\u00A0MAD";

export function PeriodComparison({ rows, lang }: { rows: {label: string; amount: number}[]; lang: Locale }) {
  const fr = lang === "fr";
  const cap = scaleCeiling(rows.length ? Math.max(...rows.map(r => r.amount)) : 0);
  const diff = rows.length >= 2 ? rows[0].amount - rows[1].amount : null;
  const DiffIcon = diff == null || diff === 0 ? Minus : diff > 0 ? TrendingUp : TrendingDown;
  const diffTone = diff == null || diff === 0 ? "flat" : diff > 0 ? "good" : "bad";
  const diffLabel =
    diff == null
      ? null
      : diff === 0
        ? fr ? "Écart nul" : "دون فرق"
        : `${diff > 0 ? "+" : "−"}${formatMAD(Math.abs(diff))}`;

  return (
    <figure className="period-comparison">
      <div className="comparison-head">
        <figcaption>{fr ? "Montants déclarés encaissés · comparaison des périodes" : "المبالغ المصرح بتحصيلها · مقارنة الفترتين"}</figcaption>
        {diffLabel && (
          <span className="comparison-delta" data-trend={diffTone}>
            <DiffIcon size={12} aria-hidden="true" />
            <bdi dir="ltr">{diffLabel}</bdi>
            <span className="sr-only">
              {diff && diff > 0
                ? fr ? "en hausse par rapport à la période précédente" : "ارتفاع مقارنة بالفترة السابقة"
                : diff && diff < 0
                  ? fr ? "en baisse par rapport à la période précédente" : "انخفاض مقارنة بالفترة السابقة"
                  : fr ? "stable par rapport à la période précédente" : "مستقر مقارنة بالفترة السابقة"}
            </span>
          </span>
        )}
      </div>
      {cap === 0 ? (
        <p className="daily-empty-note" role="status">
          {fr ? "Aucun montant enregistré sur les deux périodes." : "لا توجد مبالغ مسجلة في الفترتين."}
        </p>
      ) : (
        <>
          {rows.map((row, i) => (
            <div key={i} className="comparison-record">
              <span>{row.label}</span>
              <b dir="ltr">{formatMAD(row.amount)}</b>
              <span className="comparison-track" dir="ltr" aria-hidden="true">
                <i style={{ width: (cap ? (row.amount / cap) * 100 : 0) + "%" }} />
              </span>
            </div>
          ))}
          <div className="read-axis" dir="ltr">
            <span>0 MAD</span>
            <span>{axisMAD(cap / 2)}</span>
            <span>{axisMAD(cap)}</span>
          </div>
        </>
      )}
    </figure>
  );
}

/** Ordered count samples: there are no per-observation timestamps in this series. */
export function CountHistory({ values, lang }: { values: number[]; lang: Locale }) {
  const fr = lang === "fr";
  if (!values || values.length === 0) return null;
  if (values.length === 1) {
    return (
      <span className="count-history">
        <span>
          {fr ? "1 relevé disponible" : "قراءة واحدة متاحة"} · <b dir="ltr">{formatCount(values[0])}</b>
        </span>
      </span>
    );
  }
  const min = Math.min(...values), max = Math.max(...values);
  const first = values[0], last = values[values.length - 1];
  const delta = last - first;
  const TrendIcon = delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown;
  const y = (n: number) => max === min ? 16 : 29 - ((n - min) / (max - min)) * 26;
  const points = values.map((n, i) => (2 + (196 * i) / (values.length - 1)) + "," + y(n)).join(" ");

  return (
    <span className="count-history">
      <span className="count-history-head">
        <span>{fr ? "Évolution sur" : "التغير خلال"} {formatCount(values.length)} {fr ? "relevés" : "قراءة"}</span>
        <span className="count-history-delta" data-trend={delta === 0 ? "flat" : delta > 0 ? "good" : "bad"}>
          <TrendIcon size={11} aria-hidden="true" />
          <bdi dir="ltr">{delta > 0 ? `+${formatCount(delta)}` : delta < 0 ? `−${formatCount(Math.abs(delta))}` : "0"}</bdi>
        </span>
      </span>
      <span className="count-plot" dir="ltr">
        <span aria-hidden="true">{max}{min !== max && <><br/>{min}</>}</span>
        <svg viewBox="0 0 200 32" preserveAspectRatio="none" role="img" aria-label={fr ? "Locations par relevé : " + values.join(", ") : "الكراءات لكل قراءة: " + values.join("، ")}>
          <path d={max === min ? "M0 16h200" : "M0 3h200M0 29h200"} className="count-guides"/>
          <polyline points={points}/>
        </svg>
      </span>
      <span className="count-ends" dir="ltr">
        <span>{fr ? "Début" : "البداية"} · {first}</span>
        <span>{fr ? "Fin" : "النهاية"} · {last}</span>
      </span>
      <details className="count-table-toggle" onClick={(e) => e.stopPropagation()}>
        <summary>{fr ? "Détail des relevés" : "تفاصيل القراءات"}</summary>
        <table className="count-mini-table">
          <thead>
            <tr>
              <th scope="col">{fr ? "Relevé" : "القراءة"}</th>
              <th scope="col">{fr ? "Actives" : "النشطة"}</th>
            </tr>
          </thead>
          <tbody>
            {values.map((val, idx) => (
              <tr key={idx}>
                <td dir="ltr">#{idx + 1}</td>
                <td dir="ltr">{formatCount(val)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </span>
  );
}
