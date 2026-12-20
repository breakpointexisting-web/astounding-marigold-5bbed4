"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, MessageCircle, Phone } from "lucide-react";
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
      : tx("Départ à confirmer", "انطلاق يحتاج إلى تأكيد");
  const incomplete = partial || counts.some(count => count == null) || counts[0] !== 0 || counts[1] !== 0;
  const delays = counts[2] ?? 0;
  const delayHint = tx(delays === 1 ? "Un retour en retard reste à traiter." : `${formatCount(delays)} retours en retard restent à traiter.`,
    delays === 1 ? "هناك إرجاع متأخر يحتاج إلى المعالجة." : `إرجاعات متأخرة للمعالجة: ${formatCount(delays)}.`);
  const emptyTitle = incomplete
    ? tx("Aperçu incomplet", "معاينة غير مكتملة")
    : delays > 0
      ? tx("Aucun mouvement prévu aujourd’hui", "لا توجد حركة مبرمجة اليوم")
      : tx("Aucun mouvement aujourd’hui", "لا توجد حركة اليوم");
  const emptyHint = incomplete
    ? tx("Consultez l’agenda pour vérifier l’ensemble des mouvements.", "راجع الجدول للتحقق من جميع الحركات.")
    : delays > 0
      ? delayHint
      : tx("Aucun départ à traiter ni retour attendu pour cette journée.", "لا توجد مغادرات للمعالجة أو إرجاعات منتظرة لهذا اليوم.");

  return (
    <div className="dispatch-ticket" data-empty={!row} onFocusCapture={() => { if (row) setSelected(keyOf(row)); }}>
      <header className="dispatch-ticket-header">
        <h2 id="ck-activity-title" tabIndex={-1}>{heading}</h2>
        {movements.length > 1 && <div className="dispatch-ticket-pager">
          <button type="button" aria-label={tx("Mouvement précédent", "الحركة السابقة")}
            aria-disabled={index === 0} onClick={() => { if (index > 0) setSelected(keyOf(movements[index - 1].row)); }}><ChevronLeft size={16} className="pilot-dir" /></button>
          <output dir="ltr" aria-label={tx(`Mouvement ${index + 1} sur ${movements.length}`, `الحركة ${index + 1} من ${movements.length}`)}>{String(index + 1).padStart(2,"0")} / {String(movements.length).padStart(2,"0")}</output>
          <button type="button" aria-label={tx("Mouvement suivant", "الحركة التالية")}
            aria-disabled={index === movements.length - 1} onClick={() => { if (movements[index + 1]) setSelected(keyOf(movements[index + 1].row)); }}><ChevronRight size={16} className="pilot-dir" /></button>
        </div>}
      </header>
      {row && partial && <p className="dispatch-ticket-note" role="status">{tx("Aperçu partiel : consultez l’agenda.", "معاينة جزئية: راجع الجدول.")}</p>}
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
              {(row.client.trim() || row.flagged) && <div><dt>{tx("Client", "العميل")}</dt><dd><bdi>{row.client}</bdi>{row.flagged && <> · {tx("Liste noire", "القائمة السوداء")}</>}</dd></div>}
              {row.balance != null && <div><dt>{tx("Solde", "الرصيد")}</dt><dd><bdi>{formatMAD(row.balance)}</bdi></dd></div>}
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
            <span>{emptyHint}</span>
            {agenda}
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
        {row && !incomplete && delays > 0 && <p className="dispatch-ticket-scope">
          {tx("Aucun mouvement prévu aujourd’hui.", "لا توجد حركة مبرمجة اليوم.")} {delayHint}
        </p>}
        <p className="dispatch-ticket-scope">{tx("Aujourd’hui · Retards antérieurs", "اليوم · تأخيرات سابقة")}</p>
        <dl>
          {[tx("Départs", "مغادرات"), tx("Retours", "إرجاعات"), tx("Retards", "تأخيرات")].map((label, i) => (
            <div key={label} data-late={i === 2 && (counts[i] ?? 0) > 0}><dt>{label}</dt><dd>{counts[i] == null ? "—" : formatCount(counts[i])}</dd></div>
          ))}
        </dl>
        {row && agenda}
      </footer>
    </div>
  );
}
