import { ArrowDownLeft, ArrowUpRight, ReceiptText } from "lucide-react";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { formatCount, formatMAD, localized } from "@/lib/cockpit/dashboard-cockpit";
import type { ActionItemData, Locale, MovementRow } from "@/lib/cockpit/dashboard-types";
import { invoiceDueLabel, invoiceDueTone } from "./dashboard-components";

const civilClock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Casablanca",
});

export function MovementScale({ departures, returns, lang, active }: {
  departures: MovementRow[]; returns: MovementRow[]; lang: Locale; active?: MovementRow;
}) {
  if (departures.length === 0 && returns.length === 0) return null;
  const lanes = [
    { label: lang === "fr" ? "Départs" : "المغادرات", rows: departures, Icon: ArrowUpRight },
    { label: lang === "fr" ? "Retours" : "العودات", rows: returns, Icon: ArrowDownLeft },
  ];
  return <figure className="movement-scale" aria-label={lang === "fr" ? "Horaires des mouvements du jour affichés, heure du Maroc" : "توقيت حركات اليوم المعروضة بتوقيت المغرب"}>
    <figcaption><span>{lang === "fr" ? "Horaires du jour" : "مواعيد اليوم"}</span>
      {active?.offsetDays === 0 ? <bdi>{civilClock.format(new Date(active.at))} · {active.vehicle}</bdi> :
        <span>{lang === "fr" ? "Heure du Maroc" : "بتوقيت المغرب"}</span>}</figcaption>
    {lanes.map(({ label, rows, Icon }) => <div className="movement-lane" key={label}>
      <span className="lane-label"><Icon size={13} aria-hidden="true"/><span>{label}</span><b className="lane-count" dir="ltr">{formatCount(rows.length)}</b></span>
      <div className="lane-track" dir="ltr" aria-hidden="true">
        {rows.map(row => {
          const time = civilClock.format(new Date(row.at));
          const [hour, minute] = time.split(":").map(Number);
          return <i data-active={active?.id === row.id && active.kind === row.kind || undefined} title={time} key={row.id} style={{left:((hour * 60 + minute) / 1440 * 100) + "%"}}/>;
        })}
      </div>
    </div>)}
    <div className="movement-lane lane-axis" aria-hidden="true"><span/><div dir="ltr">{["00","06","12","18","24"].map(t=><span key={t}>{t}</span>)}</div></div>
  </figure>;
}

export function LedgerSeal() {
  return <svg className="ledger-seal" aria-hidden="true" viewBox="0 0 160 160" fill="none">
    {Array.from({length:24},(_,i)=><ellipse key={i} cx="80" cy="80" rx="72" ry="40" transform={`rotate(${i*7.5} 80 80)`}/>)}
    <circle cx="80" cy="80" r="38"/><circle cx="80" cy="80" r="33"/>
    <text x="80" y="89" textAnchor="middle">AR</text>
  </svg>;
}

export function CockpitSignature() {
  return <span className="cockpit-signature" aria-hidden="true"><LedgerSeal /></span>;
}

export function CollectionStatement({ rows, listUnavailable, lang, onOpen, onAction, totalAmount, invoiceCount, unbilledReservations, onOpenUnbilled }: {
  rows: ActionItemData[]; listUnavailable: boolean; lang: Locale; onOpen: () => void;
  onAction: (item: ActionItemData) => void;
  totalAmount?: number; invoiceCount?: number;
  unbilledReservations?: { amount: number; count: number };
  onOpenUnbilled?: () => void;
}) {
  const fr = lang === "fr";
  const shown = rows.slice(0,4);
  const shownTotal = shown.length && shown.every(row => row.amount != null && Number.isFinite(row.amount))
    ? shown.reduce((s,row)=>s+(row.amount ?? 0),0) : null;
  const total = totalAmount;
  // This mix describes only the listed invoices, never the agency-wide balance.
  const buckets = [
    { id: "overdue", label: fr ? "Échues" : "متأخرة", amount: 0 },
    { id: "current", label: fr ? "Non échues" : "غير متأخرة", amount: 0 },
    { id: "unknown", label: fr ? "Sans échéance connue" : "دون أجل معلوم", amount: 0 },
  ];
  if (!listUnavailable && shownTotal != null && shownTotal > 0) {
    for (const row of shown) {
      const index = row.invoiceDueInDays == null ? 2 : row.invoiceDueInDays < 0 ? 0 : 1;
      buckets[index].amount += row.amount ?? 0;
    }
  }
  const present = buckets.filter(bucket => bucket.amount > 0);
  const invoiceList = <ul className="statement-lines">{shown.map(row=><li key={row.id}>
    <button type="button" onClick={()=>onAction(row)}>
      <span className="statement-line-copy">
        <small data-due-tone={invoiceDueTone(row.invoiceDueInDays)}>{invoiceDueLabel(row.invoiceDueInDays,lang)}</small>
        <strong><bdi>{localized(row.title,lang)}</bdi></strong>
      </span>
      <Amount value={formatMAD(row.amount)} dir="ltr"/>
      <ArrowUpRight className="line-open" size={16} aria-hidden="true"/>
    </button>
  </li>)}</ul>;
  return <section className="rb-panel ops-collections statement" aria-labelledby="ck-collections-title">
    <header className="statement-cover">
      <LedgerSeal/>
      <div className="statement-copy">
        <span className="instrument-caption"><ReceiptText size={14} aria-hidden="true"/>{fr ? "Comptabilité clients" : "حسابات العملاء"}</span>
        <h2 id="ck-collections-title" tabIndex={-1}>{fr ? "Recouvrement" : "التحصيل"}</h2>
        {total != null
          ? <div className="statement-reading">
              <Amount value={formatMAD(total)} dir="ltr"/>
              <span>{fr ? "Impayé · solde des factures émises" : "غير مسدد · رصيد الفواتير الصادرة"}</span>
            </div>
          : <p className="statement-total-unavailable" role="status">{fr ? "Total des factures indisponible." : "إجمالي الفواتير غير متاح."}</p>}
      </div>
    </header>
    {!listUnavailable && shownTotal != null && shownTotal > 0 && present.length > 1 && <figure className="statement-mix">
      <figcaption>{fr ? "Montant affiché par échéance" : "توزيع المبلغ المعروض حسب الأجل"}</figcaption>
      <div className="statement-mix-scale" aria-hidden="true">{present.map(bucket =>
        <i key={bucket.id} data-bucket={bucket.id} style={{ flex: bucket.amount }}/>)}</div>
      <dl>{present.map(bucket => <div key={bucket.id} data-bucket={bucket.id}>
        <dt>{bucket.label}</dt><dd><bdi>{formatMAD(bucket.amount)}</bdi></dd>
      </div>)}</dl>
    </figure>}
    <div className="statement-index"><span>{fr ? "Factures à suivre" : "فواتير للمتابعة"} {invoiceCount != null && <b>{formatCount(invoiceCount)}</b>}</span>
      <LinkAction onClick={onOpen}>{fr ? "Factures" : "الفواتير"}</LinkAction>
    </div>
    {unbilledReservations?.count ? <p className="statement-unbilled">
      {fr
        ? <>Non facturé · réservations sans facture : <strong>{formatMAD(unbilledReservations.amount)}</strong> ({formatCount(unbilledReservations.count)} dossiers).</>
        : <>غير مفوتر · حجوزات بدون فاتورة: <strong>{formatMAD(unbilledReservations.amount)}</strong> ({formatCount(unbilledReservations.count)} ملفات).</>}{" "}
      {onOpenUnbilled && <button type="button" onClick={onOpenUnbilled}>{fr ? "Ouvrir les réservations" : "فتح الحجوزات"}</button>}
    </p> : null}
    {listUnavailable ? <p className="statement-empty" role="status">{fr ? "Liste des factures indisponible." : "قائمة الفواتير غير متاحة."}</p>
      : total === 0 && invoiceCount === 0 && !shown.length
        ? <p className="statement-positive" role="status"><strong>{fr ? "Aucune facture impayée" : "لا توجد فواتير غير مسددة"}</strong>{" "}{unbilledReservations?.count
          // « Tout est encaissé » serait faux tant que des dossiers restent à facturer.
          ? (fr ? "Des dossiers restent à facturer (ci-dessus)." : "ما زالت ملفات تنتظر الفوترة (أعلاه).")
          : (fr ? "Aucune facture avec un solde à payer." : "لا توجد فواتير ذات رصيد مستحق.")}</p>
        : total === 0
          ? <>{(invoiceCount !== 0 || shown.length > 0) && <p className="statement-empty" role="status">{fr ? "Le total calculé est nul, mais le compteur ou l’aperçu des factures n’est pas cohérent. Vérifiez la synchronisation." : "الإجمالي المحتسب صفر، لكن عداد الفواتير أو معاينتها غير متطابق. تحقق من المزامنة."}</p>}{shown.length > 0 && invoiceList}</>
          : !shown.length && total == null
            ? <p className="statement-empty" role="status">{fr ? "Le total est indisponible et aucune facture n’apparaît dans l’aperçu." : "الإجمالي غير متاح ولا تظهر فواتير في المعاينة."}</p>
            : !shown.length ? <p className="statement-empty" role="status">{fr ? "Les factures sont comptabilisées, mais leur aperçu est indisponible." : "تم احتساب الفواتير، لكن المعاينة غير متاحة."}</p>
            : invoiceList}
  </section>;
}
