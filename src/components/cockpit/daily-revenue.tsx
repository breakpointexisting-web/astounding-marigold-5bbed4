import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

export function DailyRevenue({ values, start, lang }: { values: number[]; start: string; lang: Locale }) {
  const fr = lang === "fr";
  const maxValue = values.length ? Math.max(...values) : 0;

  if (values.length === 0 || maxValue === 0) {
    return (
      <figure className="daily-reading daily-reading-empty">
        <figcaption>{fr ? "Montants déclarés encaissés par date de création" : "المبالغ المصرح بتحصيلها حسب تاريخ الإنشاء"}</figcaption>
        <p role="status" className="daily-empty-note">
          {fr
            ? "Aucun paiement déclaré pour les réservations de cette période."
            : "لا توجد دفعات مصرح بها لحجوزات هذه الفترة."}
        </p>
      </figure>
    );
  }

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

  return (
    <figure className="daily-reading">
      <div className="daily-head">
        <figcaption>{fr ? "Montants déclarés encaissés par date de création" : "المبالغ المصرح بتحصيلها حسب تاريخ الإنشاء"}</figcaption>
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

      <div className="daily-table-wrap ck-scroll" tabIndex={0} role="region" aria-label={fr ? "Montants des réservations par jour" : "مبالغ الحجوزات اليومية"}>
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
    </figure>
  );
}
