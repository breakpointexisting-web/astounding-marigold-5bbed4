import { ArrowDownLeft, ChevronRight } from "lucide-react";
import type { Locale, MovementRow } from "@/lib/cockpit/dashboard-types";
import { PlateBadge } from "./ck-primitives";

export function MobileHeroReturn({ row, now, lang, onOpen }: {
  row: MovementRow; now: string; lang: Locale; onOpen: (row: MovementRow) => void;
}) {
  const fr = lang === "fr";
  const late = row.offsetDays < 0;
  const locale = fr ? "fr-MA" : "ar-MA";
  const at = new Date(row.at);
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    numberingSystem: "latn", timeZone: "Africa/Casablanca" }).format(at);
  const date = row.offsetDays !== 0 ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short",
    numberingSystem: "latn", timeZone: "Africa/Casablanca" }).format(at) : undefined;
  const pastToday = !late && row.offsetDays === 0 && Date.parse(row.at) < Date.parse(now);
  const title = late ? (fr ? "Retour en retard" : "إرجاع متأخر")
    : pastToday ? (fr ? "Retour attendu" : "إرجاع منتظر")
    : (fr ? "Prochain retour" : "الإرجاع التالي");

  return <button type="button" className="mobile-hero-return" data-late={late || undefined}
    onClick={() => onOpen(row)} aria-label={`${title} : ${row.vehicle}, ${row.plate}, ${date ? date + " " : ""}${time}`}>
    <span className="mobile-hero-return-icon" aria-hidden="true"><ArrowDownLeft size={20} /></span>
    <span className="mobile-hero-return-copy">
      <strong>{title} · <time dateTime={row.at} dir="ltr">{date && <>{date} · </>}{time}</time></strong>
      <span><bdi>{row.vehicle}</bdi> <PlateBadge plate={row.plate} compact /></span>
    </span>
    <ChevronRight className="pilot-dir" size={19} aria-hidden="true" />
  </button>;
}
