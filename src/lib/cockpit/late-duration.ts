import type { Locale, MovementRow } from "./dashboard-types";

const FUSEAU = "Africa/Casablanca";

/** Durée de retard lisible : « 2 h 21 », puis « 3 j 4 h » au-delà d'une journée. */
export function formatLateDuration(from: number, now: number, lang: Locale): string | null {
  const minutes = Math.floor((now - from) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return null;
  const fr = lang === "fr";
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    const days = Math.floor(hours / 24), rest = hours % 24;
    return fr ? `${days} j${rest ? ` ${rest} h` : ""}` : `${days} ي${rest ? ` ${rest} س` : ""}`;
  }
  const mm = String(minutes % 60).padStart(2, "0");
  return fr ? `${hours} h ${mm}` : `${hours} س ${mm} د`;
}

/** Échéance d'un mouvement dépassé : heure seule aujourd'hui, date et heure avant. */
export function overdueSchedule(row: Pick<MovementRow, "at">, now: string, lang: Locale) {
  const at = Date.parse(row.at);
  const duration = formatLateDuration(at, Date.parse(now), lang);
  if (duration == null) return null;
  const locale = lang === "fr" ? "fr-MA" : "ar-MA";
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU });
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", numberingSystem: "latn", timeZone: FUSEAU,
  }).format(at);
  const date = day.format(at) === day.format(Date.parse(now)) ? null : new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "short", numberingSystem: "latn", timeZone: FUSEAU,
  }).format(at);
  return { time, date, duration };
}
