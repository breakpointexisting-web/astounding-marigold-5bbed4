"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
import { IconTip } from "./icon-tip";
import { overdueSchedule } from "@/lib/cockpit/late-duration";
import { Initials, PlateBadge } from "./ck-primitives";
import { InstrumentPixels } from "./instrument-pixels";
import { formatCount, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { rankDispatchMovements } from "@/lib/cockpit/dispatch-movements";
import type { ActionItemData, Locale, MovementRow } from "@/lib/cockpit/dashboard-types";

const keyOf = (row: MovementRow) => `${row.kind}:${row.id}`;

export function DispatchTicket({ rows, now, lang, counts, partial, onOpen, agenda, handledActions = [], onLocateAction, lateDepartures }: {
  rows: readonly MovementRow[];
  now: string;
  lang: Locale;
  counts: readonly [number | null, number | null, number | null];
  partial: boolean;
  onOpen: (row: MovementRow) => void;
  agenda: React.ReactNode;
  /** Actions déjà détaillées dans « Actions prioritaires » : leur mouvement n'est pas répété ici. */
  handledActions?: readonly ActionItemData[];
  /** Départs dépassés, clés non remises. Absent = non affiché. */
  lateDepartures?: string;
  onLocateAction?: (action: ActionItemData) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [pageMotion, setPageMotion] = useState<{ key: string; direction: "next" | "previous" }>();
  const actionFor = (row: MovementRow) => onLocateAction ? handledActions.find(action =>
    action.kind === (row.kind === "departure" ? "late_departure" : "late_return") &&
    (action.recordId === row.id || action.id === `${row.kind === "departure" ? "dep" : "ret"}-${row.id}`)) : undefined;
  const handled = rows.flatMap(row => actionFor(row) ?? []);
  const movements = rankDispatchMovements(rows.filter(row => !actionFor(row)), now);
  const index = Math.max(0, movements.findIndex(({row}) => keyOf(row) === selected));
  const current = movements[index];
  const fr = lang === "fr";
  const tx = (a: string, b: string) => fr ? a : b;
  const row = current?.row;
  const phone = row?.phone.trim();
  const message = row && whatsappLink({ ...row, clientLang: row.clientLang ?? row.clientLocale }, lang);
  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA",
    { timeZone: "Africa/Casablanca", numberingSystem: "latn", ...options });
  const departure = row?.kind === "departure";
  const overdueDeparture = departure && current != null && current.state !== "upcoming";
  const overdue = row && current && current.state !== "upcoming" ? overdueSchedule(row, now, lang) : null;
  const Direction = departure ? ArrowUpRight : ArrowDownLeft;
  const heading = !current ? tx("Mouvements du jour", "حركات اليوم")
    : current.state === "upcoming"
      ? tx(index === 0 ? "Prochain mouvement" : "Mouvement à venir", index === 0 ? "الحركة القادمة" : "حركة قادمة")
      : current.state === "late" && !departure ? tx("Retour en retard", "إرجاع متأخر")
      : row?.kind === "return" ? tx("Retour en attente", "إرجاع قيد الانتظار")
      : tx("Départ à confirmer", "انطلاق يحتاج إلى تأكيد");
  const incomplete = partial || counts.some(count => count == null) || counts[0] !== 0 || counts[1] !== 0;
  const clear = rows.length === 0 && !partial && counts.every(count => count === 0);
  const delays = counts[2] ?? 0;
  const delayHint = tx(delays === 1 ? "Un retour en retard reste à traiter." : `${formatCount(delays)} retours en retard restent à traiter.`,
    delays === 1 ? "هناك إرجاع متأخر يحتاج إلى المعالجة." : `إرجاعات متأخرة للمعالجة: ${formatCount(delays)}.`);
  const onlyHandled = handled.length > 0 && !partial && counts.every(count => count != null);
  const emptyTitle = onlyHandled
    ? tx("Aucun autre mouvement à venir", "لا توجد حركة أخرى قادمة")
    : incomplete
    ? tx("Aperçu incomplet", "معاينة غير مكتملة")
    : delays > 0
      ? tx("Aucun mouvement prévu aujourd’hui", "لا توجد حركة مبرمجة اليوم")
      : tx("Aucun mouvement aujourd’hui", "لا توجد حركة اليوم");
  const emptyHint = onlyHandled
    ? handled.length === 1
      ? handled[0].kind === "late_departure"
        ? tx("Le départ en retard est détaillé dans les actions prioritaires.", "تفاصيل الانطلاق المتأخر في الإجراءات ذات الأولوية.")
        : tx("Le retour en retard est détaillé dans les actions prioritaires.", "تفاصيل الإرجاع المتأخر في الإجراءات ذات الأولوية.")
      : tx(`${handled.length} mouvements en retard sont détaillés dans les actions prioritaires.`, `${handled.length} حركات متأخرة مفصلة في الإجراءات ذات الأولوية.`)
    : incomplete
    ? tx("Consultez l’agenda pour vérifier l’ensemble des mouvements.", "راجع الجدول للتحقق من جميع الحركات.")
    : delays > 0
      ? delayHint
      : tx("Aucun départ à traiter ni retour attendu pour cette journée.", "لا توجد مغادرات للمعالجة أو إرجاعات منتظرة لهذا اليوم.");

  function page(step: -1 | 1) {
    const target = movements[index + step];
    if (!target) return;
    const key = keyOf(target.row);
    setPageMotion({ key, direction: step > 0 ? "next" : "previous" });
    setSelected(key);
  }

  return (
    <div className="dispatch-ticket" data-late={overdue != null || undefined} data-empty={!row} data-clear={clear || undefined} data-populated={!!row && !partial} onFocusCapture={() => { if (row) setSelected(keyOf(row)); }}>
      <InstrumentPixels />
      <header className="dispatch-ticket-header">
        <h2 id="ck-activity-title" tabIndex={-1}><span className="panel-heading-icon" aria-hidden="true"><ArrowLeftRight size={20} /></span><span className="dispatch-heading-standard">{heading}</span>{clear && <span className="dispatch-heading-clear">{tx("Aucun mouvement", "لا توجد حركة")}</span>}</h2>
        {movements.length > 1 && <div className="dispatch-ticket-pager">
          <IconTip label={tx("Mouvement précédent", "الحركة السابقة")}><button type="button" aria-label={tx("Mouvement précédent", "الحركة السابقة")}
            aria-disabled={index === 0} onClick={() => page(-1)}><ChevronLeft size={16} className="pilot-dir" /></button></IconTip>
          <output dir="ltr" aria-label={tx(`Mouvement ${index + 1} sur ${movements.length}`, `الحركة ${index + 1} من ${movements.length}`)}>{String(index + 1).padStart(2,"0")} / {String(movements.length).padStart(2,"0")}</output>
          <IconTip label={tx("Mouvement suivant", "الحركة التالية")}><button type="button" aria-label={tx("Mouvement suivant", "الحركة التالية")}
            aria-disabled={index === movements.length - 1} onClick={() => page(1)}><ChevronRight size={16} className="pilot-dir" /></button></IconTip>
        </div>}
        {!row && agenda}
      </header>
      {row && partial && <p className="dispatch-ticket-note" role="status">{tx("Aperçu partiel : consultez l’agenda.", "معاينة جزئية: راجع الجدول.")}</p>}
      <div className="dispatch-ticket-record" key={row ? keyOf(row) : "empty"}
        data-page-motion={row && pageMotion?.key === keyOf(row) ? pageMotion.direction : undefined}>
        <div className="dispatch-ticket-main" aria-live="polite">
          {row && current ? <>
            <div className="dispatch-ticket-schedule" data-direction={row.kind} data-state={current.state}>
              <div>
                <strong><Direction size={17} aria-hidden="true" />{departure ? tx("Départ", "مغادرة") : tx("Retour", "إرجاع")}</strong>
                <span>{fmt({ weekday:"short", day:"numeric", month:"short" }).format(current.time)}</span>
              </div>
              {overdue ? <p className="dispatch-overdue">
                {tx("Prévu à", "الموعد المحدد")} <time dateTime={row.at} dir="ltr">{overdue.time}</time>
                {tx(` · en retard de ${overdue.duration}`, ` · متأخر بمقدار ${overdue.duration}`)}
              </p> : <time dateTime={row.at} dir="ltr">{fmt({hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(current.time)}</time>}
            </div>
            <div className="dispatch-ticket-manifest">
              <div className="dispatch-ticket-identity">
                <bdi>{row.vehicle}</bdi><PlateBadge plate={row.plate} compact />
              </div>
              <dl className="dispatch-ticket-context">
                {(row.client.trim() || row.flagged) && <div className="dispatch-ticket-client"><dt>{tx("Client", "العميل")}</dt><dd>{row.client.trim() && <Initials name={row.client} size={32} className="dispatch-ticket-avatar" />}<span><bdi>{row.client}</bdi>{row.flagged && <> · {tx("Liste noire", "القائمة السوداء")}</>}</span></dd></div>}
                {row.balance != null && <div className="dispatch-ticket-balance" data-clear={row.balance === 0 || undefined}><dt>{tx("Solde", "الرصيد")}</dt><dd><bdi>{formatMAD(row.balance)}</bdi></dd></div>}
                <div className="dispatch-ticket-status"><dt>{tx("Statut du dossier", "حالة الملف")}</dt><dd>
                  {row.status.label[lang]}{row.lateLabel ? ` · ${row.lateLabel}` : ""}
                </dd></div>
              </dl>
            </div>
          </> : (
            <div className="dispatch-ticket-empty">
              <svg viewBox="0 0 64 64" width="60" height="60" fill="none" aria-hidden="true">
                <path d="M19 14v-4m26 4v-4M11 25h42" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <rect x="11" y="14" width="42" height="40" rx="7" stroke="currentColor" strokeWidth="1.5" />
                <path d="M20 34h4m6 0h4m6 0h4m-24 9h4m6 0h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="42" cy="43" r="3" className="dispatch-empty-accent" />
              </svg>
              <strong>{emptyTitle}</strong>
              {onlyHandled
                ? <button type="button" className="dispatch-locate" onClick={() => onLocateAction?.(handled[0])}>{emptyHint}</button>
                : <span data-redundant={!incomplete && delays === 0 || undefined}>{emptyHint}</span>}

            </div>
          )}
        </div>
        {row && <div className="dispatch-ticket-actions">
          {phone && <IconTip label={`${tx("Appeler", "اتصال")} ${row.client}`}><a href={`tel:${phone.replace(/[\s()-]/g, "")}`} aria-label={`${tx("Appeler", "اتصال")} ${row.client}`}><Phone size={16} aria-hidden="true" /></a></IconTip>}
          {message && <IconTip label={`WhatsApp · ${row.client}`}><a href={message} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp · ${row.client}`}><MessageCircle size={17} aria-hidden="true" /></a></IconTip>}
          <button type="button" className="dispatch-reservation-action" onClick={() => onOpen(row)}>
            {tx("Ouvrir la réservation", "فتح الحجز")} <ChevronRight size={16} className="pilot-dir" />
          </button>
        </div>}
      </div>
      <footer className="dispatch-ticket-footer">
        {row && !incomplete && delays > 0 && <p className="dispatch-ticket-scope">
          {tx("Aucun mouvement prévu aujourd’hui.", "لا توجد حركة مبرمجة اليوم.")} {delayHint}
        </p>}
        <div className="dispatch-ticket-counts">
          <div>
            <p>{tx("Aujourd’hui", "اليوم")}</p>
            <dl aria-label={tx("Aujourd’hui", "اليوم")}>
              <div><dt>{tx("Départs", "مغادرات")}</dt><dd>{counts[0] == null ? "—" : formatCount(counts[0])}</dd></div>
              <div><dt>{tx("Retours", "إرجاعات")}</dt><dd>{counts[1] == null ? "—" : formatCount(counts[1])}</dd></div>
            </dl>
          </div>
          <div>
            <p>{tx("En retard", "متأخرة")}</p>
            <dl aria-label={lateDepartures != null ? tx("Départs et retours en retard", "مغادرات وإرجاعات متأخرة") : tx("Retours en retard antérieurs", "إرجاعات متأخرة سابقة")}>
              {lateDepartures != null && <div data-late={lateDepartures !== "0"}><dt>{tx("Départs", "مغادرات")}<span className="sr-only">{tx(" en retard", " متأخرة")}</span></dt><dd>{lateDepartures}</dd></div>}
              <div data-late={delays > 0}><dt>{tx("Retours", "إرجاعات")}<span className="sr-only">{tx(" en retard", " متأخرة")}</span></dt><dd>{counts[2] == null ? "—" : formatCount(counts[2])}</dd></div>
            </dl>
          </div>
        </div>
        {row && agenda}
      </footer>
    </div>
  );
}
