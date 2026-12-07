import { useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, Table2 } from "lucide-react";
import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { axisMAD, scaleCeiling } from "./reading-charts";


export function DailyRevenue({ values, start, lang }: { values: number[]; start: string; lang: Locale }) {
  const [cursor, setCursor] = useState(() => {
    const lastPositive = values.reduce((last, value, index) => value > 0 ? index : last, -1);
    return lastPositive >= 0 ? lastPositive : Math.max(0, values.length - 1);
  });
  const [view, setView] = useState<"chart" | "table">("chart");
  const fr = lang === "fr";
  const maxValue = values.length ? Math.max(...values) : 0;
  const cap = scaleCeiling(maxValue);

  if (values.length === 0 || cap === 0) {
    return (
      <figure className="daily-reading daily-reading-empty">
        <figcaption>{fr ? "Montant des réservations TTC par jour" : "مبلغ الحجوزات اليومي شامل الضريبة"}</figcaption>
        <p role="status" className="daily-empty-note">
          {fr
            ? "Aucune réservation facturable enregistrée sur cette période."
            : "لا توجد حجوزات مسجلة خلال هذه الفترة."}
        </p>
      </figure>
    );
  }

  const index = Math.min(cursor, values.length - 1);
  const total = values.reduce((sum, v) => sum + v, 0);
  const average = Math.round(total / values.length);
  const peakIndex = values.indexOf(maxValue);
  const first = jourCivilMaroc(new Date(start));
  const formatDay = (day: number) =>
    instantEnMaroc(ajouterJours(first, day)).toLocaleDateString(fr ? "fr-MA" : "ar-MA", {
      numberingSystem: "latn",
      timeZone: "Africa/Casablanca",
      day: "numeric",
      month: "short",
    });
  const name = fr ? "Explorer les montants par jour" : "استعراض المبالغ اليومية";

  return (
    <figure className="daily-reading">
      <div className="daily-head">
        <figcaption>{fr ? "Montant des réservations TTC par jour" : "مبلغ الحجوزات اليومي شامل الضريبة"}</figcaption>
        <div
          className="daily-mode-switch"
          role="group"
          aria-label={fr ? "Format d’affichage journalier" : "طريقة العرض اليومي"}
        >
          <button
            type="button"
            aria-pressed={view === "chart"}
            onClick={() => setView("chart")}
          >
            <BarChart3 size={13} aria-hidden="true" />
            <span>{fr ? "Graphique" : "مخطط"}</span>
          </button>
          <button
            type="button"
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
          >
            <Table2 size={13} aria-hidden="true" />
            <span>{fr ? "Tableau" : "جدول"}</span>
          </button>
        </div>
      </div>

      <dl className="daily-summary">
        <div>
          <dt>{fr ? "Moyenne / jour" : "المعدل اليومي"}</dt>
          <dd dir="ltr">{formatMAD(average)}</dd>
        </div>
        <div>
          <dt>{fr ? "Pic journalier" : "ذروة اليوم"}</dt>
          <dd>
            <bdi dir="ltr">{formatMAD(maxValue)}</bdi>
            <span> · {formatDay(peakIndex)}</span>
          </dd>
        </div>
      </dl>

      {view === "chart" ? (
        <>
          <div className="daily-frame" dir={fr?"ltr":"rtl"}>
            <div className="daily-ticks">
              <span>{axisMAD(cap)}</span>
              <span>{axisMAD(cap / 2)}</span>
              <span>0 MAD</span>
            </div>
            <div
              className="daily-bars"
              role="group"
              aria-label={fr ? "Barres journalières" : "الأعمدة اليومية"}
              onKeyDown={(event) => {
                let next: number | undefined;
                if (event.key === "ArrowLeft") next = index - (fr?1:-1);
                else if (event.key === "ArrowRight") next = index + (fr?1:-1);
                else if (event.key === "Home") next = 0;
                else if (event.key === "End") next = values.length - 1;
                if (next !== undefined) {
                  event.preventDefault();
                  setCursor(Math.max(0, Math.min(values.length - 1, next)));
                }
              }}
            >
              {values.map((v, i) => {
                const dayLabel = formatDay(i);
                const pct = cap ? (v / cap) * 100 : 0;
                return (
                  <button
                    key={i}
                    type="button"
                    className="daily-bar-btn"
                    data-selected={i === index}
                    data-empty={v === 0 ? "true" : undefined}
                    aria-pressed={i === index}
                    aria-label={`${dayLabel} : ${formatMAD(v)}`}
                    title={`${dayLabel} · ${formatMAD(v)}`}
                    onClick={() => setCursor(i)}
                  >
                    <i style={{ height: `${pct}%` }} aria-hidden="true" />
                  </button>
                );
              })}
              <span
                className="daily-average-line"
                style={{ bottom: `${(average / cap) * 100}%` }}
                aria-hidden="true"
              />
            </div>
            <div className="daily-dates">
              <span>{formatDay(0)}</span>
              <span>{formatDay(values.length - 1)}</span>
            </div>
          </div>
          <div className="daily-legend" aria-label={fr ? "Légende du graphique" : "مفتاح المخطط"}>
            <span><i data-kind="amount" aria-hidden="true" />{fr ? "Montant du jour" : "مبلغ اليوم"}</span>
            <span><i data-kind="selected" aria-hidden="true" />{fr ? "Jour sélectionné" : "اليوم المحدد"}</span>
            <span><i data-kind="average" aria-hidden="true" />{fr ? "Moyenne" : "المعدل"}</span>
          </div>
          <div className="daily-scrubber" role="group" aria-label={name} dir={fr?"ltr":"rtl"}>
            <button
              type="button"
              onClick={() => setCursor(Math.max(0, index - 1))}
              disabled={index <= 0}
              aria-label={fr ? "Jour précédent" : "اليوم السابق"}
              title={fr ? "Jour précédent" : "اليوم السابق"}
            ><ChevronLeft className="rtl:rotate-180" size={16} aria-hidden="true" /></button>
            <span aria-live="polite" aria-atomic="true">
              {formatDay(index)} · <bdi>{formatMAD(values[index])}</bdi>
            </span>
            <button
              type="button"
              onClick={() => setCursor(Math.min(values.length - 1, index + 1))}
              disabled={index >= values.length - 1}
              aria-label={fr ? "Jour suivant" : "اليوم التالي"}
              title={fr ? "Jour suivant" : "اليوم التالي"}
            ><ChevronRight className="rtl:rotate-180" size={16} aria-hidden="true" /></button>
          </div>
        </>
      ) : (
        <div className="daily-table-wrap ck-scroll" tabIndex={0}>
          <table className="daily-table">
            <thead>
              <tr>
                <th scope="col">{fr ? "Jour" : "اليوم"}</th>
                <th scope="col">{fr ? "Montant TTC" : "المبلغ شامل الضريبة"}</th>
                <th scope="col">{fr ? "Part" : "النسبة"}</th>
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => {
                const share = total > 0 ? Math.round((v / total) * 100) : 0;
                const isPeak = i === peakIndex && maxValue > 0;
                return (
                  <tr key={i} data-peak={isPeak || undefined}>
                    <td>
                      {formatDay(i)}
                      {isPeak && (
                        <span className="daily-peak-tag">{fr ? "Pic" : "ذروة"}</span>
                      )}
                    </td>
                    <td dir="ltr">{formatMAD(v)}</td>
                    <td dir="ltr">{share} %</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{fr ? "Total période" : "إجمالي الفترة"}</th>
                <td dir="ltr">{formatMAD(total)}</td>
                <td dir="ltr">100 %</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </figure>
  );
}