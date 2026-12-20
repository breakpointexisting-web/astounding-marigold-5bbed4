import { ArrowDownToLine, ArrowRight, ArrowUpFromLine, TriangleAlert } from "lucide-react";
import { dashboardAttention } from "@/lib/cockpit/dashboard-attention";
import { localized } from "@/lib/cockpit/dashboard-cockpit";
import type { ActionItemData, DashboardSnapshot, Locale, MovementRow } from "@/lib/cockpit/dashboard-types";
import { PlateBadge } from "./ck-primitives";
import { ACTION_PROBLEM, PRIORITY_LABEL, actionTiming } from "./dashboard-components";

export function AttentionBrief({ attention, linkedReturn, lang, canNavigate, onLocateAction, onMovement }: {
  attention: NonNullable<ReturnType<typeof dashboardAttention>>;
  linkedReturn?: MovementRow;
  lang: Locale;
  canNavigate: (target: string) => boolean;
  onLocateAction: (item: ActionItemData) => void;
  onMovement: (row: MovementRow) => void;
}) {
  const fr = lang === "fr";
  if (attention.kind === "movement") {
    const row = attention.movement;
    const isDeparture = row.kind === "departure";
    const Icon = isDeparture ? ArrowUpFromLine : ArrowDownToLine;
    const title = isDeparture ? (fr ? "Prochain départ" : "المغادرة التالية") : (fr ? "Prochain retour" : "الإرجاع التالي");
    const time = new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", {
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", numberingSystem: "latn", timeZone: "Africa/Casablanca",
    }).format(new Date(row.at));

    return <section className="attention-brief" data-attention="movement" aria-labelledby="attention-title">
      <div className="attention-signal">
        <span className="attention-icon" aria-hidden="true"><Icon size={20} /></span>
        <p className="attention-meta"><span className="attention-label">{fr ? "Aujourd’hui" : "اليوم"}</span> <time dateTime={row.at} dir="ltr">{time}</time></p>
      </div>
      <div className="attention-copy">
        <h2 id="attention-title">{title}</h2>
        <p className="attention-vehicle"><bdi>{row.vehicle}</bdi> <PlateBadge plate={row.plate} compact /> {row.reference && <bdi dir="ltr">{row.reference}</bdi>} <span>{row.status.label[lang]}</span></p>
      </div>
      <button type="button" onClick={() => onMovement(row)}><span className="attention-action-label">{fr ? "Ouvrir la réservation" : "فتح الحجز"}</span> <ArrowRight className="pilot-dir" size={16} aria-hidden="true" /></button>
    </section>;
  }

  const item = attention.action;
  const timing = actionTiming(item, lang);
  return <section className="attention-brief" data-attention={attention.kind} aria-labelledby="attention-title">
    <div className="attention-signal">
      <span className="attention-icon" aria-hidden="true"><TriangleAlert size={20} /></span>
      <p className="attention-meta"><span className="attention-label">{PRIORITY_LABEL[item.severity][lang]}</span>{timing && <span>{timing}</span>}</p>
    </div>
    <div className="attention-copy">
      <h2 id="attention-title">{ACTION_PROBLEM[item.kind][lang]}</h2>
      {linkedReturn
        ? <p className="attention-vehicle"><bdi>{linkedReturn.vehicle}</bdi> <PlateBadge plate={linkedReturn.plate} compact /> {linkedReturn.reference && <bdi dir="ltr">{linkedReturn.reference}</bdi>}</p>
        : <p className="attention-vehicle"><bdi>{localized(item.title, lang)}</bdi></p>}
    </div>
    {canNavigate(item.target) && <button type="button" onClick={() => onLocateAction(item)}><span className="attention-action-label">{fr ? "Voir le dossier" : "عرض الملف"}</span> <ArrowRight className="pilot-dir" size={16} aria-hidden="true" /></button>}
  </section>;
}
