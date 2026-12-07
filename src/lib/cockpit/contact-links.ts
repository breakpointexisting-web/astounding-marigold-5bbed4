/* ============================================================
   Liens de contact (tel: / wa.me) — le numéro n'est JAMAIS affiché
   dans l'interface : il ne sert qu'à construire l'URL.
   ============================================================ */
import type { Locale, MovementRow } from "./dashboard-types";

/** Numéro marocain au format international sans « + » (wa.me). */
export function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) digits = `212${digits.slice(1)}`;
  return digits.length >= 11 ? digits : null;
}

const dateFmt = (lang: Locale) => new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
  day: "numeric", month: "long", timeZone: "Africa/Casablanca",
});

/** Message pré-rempli dans la langue du CLIENT (à défaut : celle de l'interface). */
export function whatsappMessage(row: Pick<MovementRow, "kind" | "at" | "vehicle" | "plate" | "client" | "clientFirstName" | "clientLang" | "offsetDays">, uiLang: Locale): string {
  const lang = row.clientLang ?? uiLang;
  const first = row.clientFirstName?.trim();
  const date = dateFmt(lang).format(new Date(row.at));
  const plate = `\u2066${row.plate}\u2069`; // isolat LTR : la plaque ne se retourne pas en arabe
  if (lang === "ar") {
    const hello = first ? `مرحبًا ${first}،` : "مرحبًا،";
    if (row.kind === "departure") return `${hello} نذكّركم بموعد استلام ${row.vehicle} (${plate}) يوم ${date}. هل يمكنكم تأكيد ساعة الحضور؟ AHMED RED CARS`;
    if (row.offsetDays < 0) return `${hello} كان من المفترض إرجاع ${row.vehicle} (${plate}) يوم ${date}. هل يمكنكم تأكيد ساعة الإرجاع؟ AHMED RED CARS`;
    return `${hello} نذكّركم بإرجاع ${row.vehicle} (${plate}) اليوم ${date}. هل يمكنكم تأكيد ساعة الإرجاع؟ AHMED RED CARS`;
  }
  const hello = first ? `Bonjour ${first},` : "Bonjour,";
  if (row.kind === "departure") return `${hello} nous vous attendons pour la remise de votre ${row.vehicle} (${plate}) le ${date}. Pouvez-vous confirmer votre heure d’arrivée ? AHMED RED CARS`;
  if (row.offsetDays < 0) return `${hello} votre ${row.vehicle} (${plate}) devait être restitué le ${date}. Pouvez-vous confirmer l’heure de retour ? AHMED RED CARS`;
  return `${hello} votre ${row.vehicle} (${plate}) est attendu en retour aujourd’hui, le ${date}. Pouvez-vous confirmer l’heure de retour ? AHMED RED CARS`;
}

export function whatsappLink(row: MovementRow, uiLang: Locale): string | null {
  const number = waNumber(row.phone);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(whatsappMessage(row, uiLang))}`;
}
