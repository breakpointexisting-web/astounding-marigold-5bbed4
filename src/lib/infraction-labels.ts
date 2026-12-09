import { INFRACTION_STATUS_LABELS, INFRACTION_TYPE_LABELS, type InfractionStatus, type InfractionType } from "@/lib/infractions";
import type { Lang } from "@/lib/i18n";
import { urgencyLabel } from "@/lib/format";

// Libellés d'interface des types et statuts existants ; aucune qualification juridique ajoutée.
const typesAr: Record<InfractionType, string> = {
  speeding: "تجاوز السرعة", red_light: "تجاوز الضوء الأحمر", parking: "الوقوف",
  accident: "حادثة", overload: "الحمولة الزائدة", document: "الوثائق / التأمين", other: "أخرى",
};
const statusesAr: Record<InfractionStatus, string> = {
  NEW: "جديدة", DRIVER_IDENTIFICATION: "تحديد السائق", TASRIH_PENDING: "تصريح تسريح في الانتظار",
  TASRIH_DECLARED: "تم التصريح بالسائق", IN_REVIEW: "قيد المعالجة", CONTESTED: "شكاية",
  PAYMENT_PENDING: "الدفع في الانتظار", PAID: "مدفوعة", CLOSED: "مغلقة", CANCELLED: "ملغاة",
};
export function infractionTypeLabel(type: string, lang: Lang): string {
  return lang === "ar" ? (typesAr[type as InfractionType] ?? type) : (INFRACTION_TYPE_LABELS[type as InfractionType] ?? type);
}
export function infractionStatusLabel(status: string, lang: Lang): string {
  return lang === "ar" ? (statusesAr[status as InfractionStatus] ?? status) : (INFRACTION_STATUS_LABELS[status as InfractionStatus] ?? status);
}
/** Durée affichée en jours exacts, sans approximation en mois. */
export function infractionDueLabel(days: number, lang: Lang): string {
  if (lang === "fr") return days > 30 ? `Dans ${days} jours` : urgencyLabel(days);
  if (days < 0) return "متأخر";
  if (days === 0) return "اليوم";
  if (days === 1) return "غداً";
  return `خلال ${days} أيام`;
}
