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
  const lanes = [
    { label: lang === "fr" ? "Départs" : "المغادرات", rows: departures, Icon: ArrowUpRight },
    { label: lang === "fr" ? "Retours" : "العودات", rows: returns, Icon: ArrowDownLeft },
  ];
  return <figure className="movement-scale" aria-label={lang === "fr" ? "Horaires des mouvements du jour affichés, heure du Maroc" : "توقيت حركات اليوم المعروضة بتوقيت المغرب"}>
    <figcaption><span>{lang === "fr" ? "Horaires du jour" : "مواعيد اليوم"}</span>
      {active?.offsetDays === 0 ? <bdi>{civilClock.format(new Date(active.at))} · {active.vehicle}</bdi> :
        <span>{lang === "fr" ? "Heure du Maroc" : "بتوقيت المغرب"}</span>}</figcaption>
    {lanes.map(({ label, rows, Icon }) => <div className="movement-lane" key={label}>
      <span className="lane-label"><Icon size={13} aria-hidden="true"/>{label}</span>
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

function LedgerSeal() {
  return <svg className="ledger-seal" aria-hidden="true" viewBox="0 0 160 160" fill="none">
    {Array.from({length:24},(_,i)=><ellipse key={i} cx="80" cy="80" rx="72" ry="40" transform={`rotate(${i*7.5} 80 80)`}/>)}
    <circle cx="80" cy="80" r="38"/><circle cx="80" cy="80" r="33"/>
    <text x="80" y="89" textAnchor="middle">AR</text>
  </svg>;
}

export function CollectionStatement({ rows, unavailable, lang, onOpen, onAction }: {
  rows: ActionItemData[]; unavailable: boolean; lang: Locale; onOpen: () => void;
  onAction: (item: ActionItemData) => void;
}) {
  const fr = lang === "fr";
  const shown = rows.slice(0,4);
  const sum = shown.length && shown.every(row => row.amount != null && Number.isFinite(row.amount))
    ? shown.reduce((s,row)=>s+(row.amount ?? 0),0) : null;
  // This mix describes only the listed invoices, never the agency-wide balance.
  const buckets = [
    { id: "overdue", label: fr ? "Échues" : "متأخرة", amount: 0 },
    { id: "current", label: fr ? "Non échues" : "غير متأخرة", amount: 0 },
    { id: "unknown", label: fr ? "Sans échéance connue" : "دون أجل معلوم", amount: 0 },
  ];
  if (sum != null && sum > 0) {
    for (const row of shown) {
      const index = row.invoiceDueInDays == null ? 2 : row.invoiceDueInDays < 0 ? 0 : 1;
      buckets[index].amount += row.amount ?? 0;
    }
  }
  const present = buckets.filter(bucket => bucket.amount > 0);
  return <section className="rb-panel ops-collections statement" aria-labelledby="ck-collections-title">
    <header className="statement-cover">
      <LedgerSeal/>
      <div className="statement-copy">
        <span className="instrument-caption"><ReceiptText size={14} aria-hidden="true"/>{fr ? "Comptabilité clients" : "حسابات العملاء"}</span>
        <h2 id="ck-collections-title" tabIndex={-1}>{fr ? "Recouvrement" : "التحصيل"}</h2>
        {!unavailable && sum != null && <div className="statement-reading">
          <Amount value={formatMAD(sum)} dir="ltr"/>
          <span>{fr ? "Montant des factures affichées" : "مبلغ الفواتير المعروضة"}</span>
        </div>}
      </div>
    </header>
    {!unavailable && sum != null && sum > 0 && present.length > 1 && <figure className="statement-mix">
      <figcaption>{fr ? "Montant affiché par échéance" : "توزيع المبلغ المعروض حسب الأجل"}</figcaption>
      <div className="statement-mix-scale" aria-hidden="true">{present.map(bucket =>
        <i key={bucket.id} data-bucket={bucket.id} style={{ flex: bucket.amount }}/>)}</div>
      <dl>{present.map(bucket => <div key={bucket.id} data-bucket={bucket.id}>
        <dt>{bucket.label}</dt><dd><bdi>{formatMAD(bucket.amount)}</bdi></dd>
      </div>)}</dl>
    </figure>}
    <div className="statement-index"><span>{fr ? "Factures à suivre" : "فواتير للمتابعة"} {!unavailable && <b>{formatCount(shown.length)}</b>}</span>
      <LinkAction onClick={onOpen}>{fr ? "Factures" : "الفواتير"}</LinkAction>
    </div>
    {unavailable || !shown.length ? <p className="statement-empty" role="status">{unavailable ? (fr ? "Factures indisponibles." : "الفواتير غير متاحة.") : (fr ? "Aucune facture avec un solde à payer." : "لا فواتير ذات رصيد مستحق.")}</p> :
      <ul className="statement-lines">{shown.map(row=><li key={row.id}>
        <button type="button" onClick={()=>onAction(row)}>
          <span className="statement-line-copy">
            <small data-due-tone={invoiceDueTone(row.invoiceDueInDays)}>{invoiceDueLabel(row.invoiceDueInDays,lang)}</small>
            <strong><bdi>{localized(row.title,lang)}</bdi></strong>
          </span>
          <Amount value={formatMAD(row.amount)} dir="ltr"/>
          <ArrowUpRight className="line-open" size={16} aria-hidden="true"/>
        </button>
      </li>)}</ul>}
  </section>;
}
