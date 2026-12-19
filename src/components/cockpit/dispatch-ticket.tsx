"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
import { PlateBadge } from "./ck-primitives";
import { formatCount, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { rankDispatchMovements } from "@/lib/cockpit/dispatch-movements";
import type { Locale, MovementRow } from "@/lib/cockpit/dashboard-types";

const keyOf = (row: MovementRow) => `${row.kind}:${row.id}`;

export function DispatchTicket({ rows, now, lang, counts, partial, onOpen, agenda }: {
  rows: readonly MovementRow[];
  now: string;
  lang: Locale;
  counts: readonly [number | null, number | null, number | null];
  partial: boolean;
  onOpen: (row: MovementRow) => void;
  agenda: React.ReactNode;
}) {
  const [selected, setSelected] = useState<string>();
  const movements = rankDispatchMovements(rows, now);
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
  const Direction = departure ? ArrowUpRight : ArrowDownLeft;
  const heading = !current ? tx("Mouvements du jour", "حركات اليوم")
    : current.state === "upcoming"
      ? tx(index === 0 ? "Prochain mouvement" : "Mouvement à venir", index === 0 ? "الحركة القادمة" : "حركة قادمة")
      : current.state === "late" ? tx("Retour en retard", "إرجاع متأخر")
      : row?.kind === "return" ? tx("Retour en attente", "إرجاع قيد الانتظار")
      : index === 0 && !partial && row?.offsetDays === 0 ? tx("Dernier mouvement", "آخر حركة")
      : tx("Départ à vérifier", "مغادرة تحتاج إلى التحقق");
  const emptyToday = counts[0] === 0 && counts[1] === 0;


  return (
    <div className="dispatch-ticket" onFocusCapture={() => { if (row) setSelected(keyOf(row)); }}>
      <header className="dispatch-ticket-header">
        <h2 id="ck-activity-title" tabIndex={-1}>{heading}</h2>
        {row && <div className="dispatch-ticket-pager">
          {movements.length > 1 && <button type="button" aria-label={tx("Mouvement précédent", "الحركة السابقة")}
            aria-disabled={index === 0} onClick={() => { if (index > 0) setSelected(keyOf(movements[index - 1].row)); }}><ChevronLeft size={16} className="pilot-dir" /></button>}
          <output dir="ltr" aria-label={tx(`Mouvement ${index + 1} sur ${movements.length}`, `الحركة ${index + 1} من ${movements.length}`)}>{String(index + 1).padStart(2,"0")} / {String(movements.length).padStart(2,"0")}</output>
          {movements.length > 1 && <button type="button" aria-label={tx("Mouvement suivant", "الحركة التالية")}
            aria-disabled={index === movements.length - 1} onClick={() => { if (movements[index + 1]) setSelected(keyOf(movements[index + 1].row)); }}><ChevronRight size={16} className="pilot-dir" /></button>}
        </div>}
      </header>
      {partial && <p className="dispatch-ticket-note" role="status">{tx("Aperçu partiel : consultez l’agenda.", "معاينة جزئية: راجع الجدول.")}</p>}
      <div className="dispatch-ticket-main" aria-live="polite">
        {row && current ? <>
          <div className="dispatch-ticket-schedule" data-direction={row.kind}>
            <div>
              <strong><Direction size={17} aria-hidden="true" />{departure ? tx("Départ", "مغادرة") : tx("Retour", "إرجاع")}</strong>
              <span>{fmt({ weekday:"short", day:"numeric", month:"short" }).format(current.time)}</span>
            </div>
            <time dateTime={row.at} dir="ltr">{fmt({hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(current.time)}</time>
            {current.state === "past" && <small>{tx("Heure prévue dépassée", "انقضى الموعد المحدد")}</small>}
          </div>
          <div className="dispatch-ticket-manifest">
            <div className="dispatch-ticket-identity">
              <bdi>{row.vehicle}</bdi><PlateBadge plate={row.plate} compact />
            </div>
            <dl className="dispatch-ticket-context">
              <div><dt>{tx("Client", "العميل")}</dt><dd><bdi>{row.client}</bdi>{row.flagged && <> · {tx("Liste noire", "القائمة السوداء")}</>}</dd></div>
              {row.balance != null && <div><dt>{tx("Solde", "الرصيد")}</dt><dd><bdi>{formatMAD(row.balance)}</bdi></dd></div>}
              <div className="dispatch-ticket-status"><dt>{tx("Statut du dossier", "حالة الملف")}</dt><dd>
                {row.status.label[lang]}{row.lateLabel ? ` · ${row.lateLabel}` : ""}
              </dd></div>
            </dl>
          </div>
        </> : (
          <div className="dispatch-ticket-empty">
            <CalendarDays size={24} strokeWidth={1.5} aria-hidden="true" />
            <strong>{emptyToday ? tx("Aucun mouvement aujourd’hui", "لا توجد حركة اليوم") : tx("Aucun mouvement dans l’aperçu", "لا توجد حركة في المعاينة")}</strong>
            <span>{tx("L’agenda reste accessible pour consulter les départs, retours et retards.", "يبقى الجدول متاحًا لعرض المغادرات والإرجاعات والتأخيرات.")}</span>
          </div>
        )}
      </div>
      {row && <div className="dispatch-ticket-actions">
        <button type="button" className="dispatch-reservation-action" onClick={() => onOpen(row)}>
          {tx("Ouvrir la réservation", "فتح الحجز")} <ChevronRight size={16} className="pilot-dir" />
        </button>
        {phone && <a href={`tel:${phone.replace(/[\s()-]/g, "")}`} aria-label={`${tx("Appeler", "اتصال")} ${row.client}`}><Phone size={16} /></a>}
        {message && <a href={message} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp · ${row.client}`}><MessageCircle size={17} /></a>}
      </div>}
      <footer className="dispatch-ticket-footer">
        <dl>
          {[tx("Départs", "مغادرات"), tx("Retours", "إرجاعات"), tx("Retards", "تأخيرات")].map((label, i) => (
            <div key={label} data-late={i === 2 && (counts[i] ?? 0) > 0}><dt>{label}</dt><dd>{counts[i] == null ? "—" : formatCount(counts[i])}</dd></div>
          ))}
        </dl>
        {agenda}
      </footer>
    </div>
  );
}
