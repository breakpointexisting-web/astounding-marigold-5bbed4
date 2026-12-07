import { createdAtLabel, timeAgoLabel } from "@/lib/notifications";
import type { Lang } from "@/lib/i18n";

/** Présentation uniquement : les seuils et le fuseau local restent ceux des libellés existants. */
export function localizedTimeAgo(value: string | Date, lang: Lang, now = new Date()): string {
  if (lang === "fr") return timeAgoLabel(value, now);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = now.getTime() - date.getTime();
  const absolute = Math.abs(diff);
  if (diff >= 0 && absolute < 60_000) return "الآن";
  if (diff >= 0 && absolute >= 7 * 86_400_000) return `في ${new Intl.DateTimeFormat("ar-MA-u-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)}`;
  const minutes = Math.round(absolute / 60_000);
  const hours = Math.round(absolute / 3_600_000);
  const days = Math.round(absolute / 86_400_000);
  const [amount, unit] = minutes < 60 ? [Math.max(minutes, 1), "minute"] as const : hours < 24 ? [hours, "hour"] as const : [days, "day"] as const;
  return new Intl.RelativeTimeFormat("ar-MA-u-nu-latn", { numeric: "always" }).format(diff < 0 ? amount : -amount, unit);
}

export function localizedCreatedAt(value: string | Date, lang: Lang, now = new Date()): string {
  if (lang === "fr") return createdAtLabel(value, now);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const time = new Intl.DateTimeFormat("ar-MA-u-nu-latn", { hour: "2-digit", minute: "2-digit" }).format(date);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const yesterday = new Date(now.getTime() - 86_400_000);
  const day = sameDay(date, now) ? "اليوم" : sameDay(date, yesterday) ? "أمس" : new Intl.DateTimeFormat("ar-MA-u-nu-latn", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  return `أُنشئ ${day}، ${time}`;
}
