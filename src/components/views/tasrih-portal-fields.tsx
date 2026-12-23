"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { toast } from "@/lib/sonner-util";

import type { clientPortalAddress } from "@/lib/tasrih/client-profile";

export interface PortalPreparation extends Partial<ReturnType<typeof clientPortalAddress>> {
  periodStart?: string;
  periodEnd?: string;
  plate?: string;
  declaredType?: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  idType?: string;
  idNumber?: string;
  licenseNumber?: string;
  licenseCountry?: string;
  addressFr?: string;
  city?: string;
  email?: string;
  gsm?: string;
}

/** A scratchpad for manual portal entry; edits are never sent or persisted. */
export function TasrihPortalFields({ initial, mode }: { initial: PortalPreparation; mode: "preliminary" | "notice" }) {
  const fieldPrefix = useId();
  const { lang } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [values, setValues] = useState<Record<string, string>>(() => ({
    periodStart: initial.periodStart || "", periodEnd: initial.periodEnd || "", plate: initial.plate || "",
    notice: "", declaredType: initial.declaredType === "company" || initial.declaredType === "individual" ? initial.declaredType : "",
    lastName: initial.lastName || "", firstName: initial.firstName || "", companyName: initial.companyName || "",
    idType: initial.idType || "", idNumber: initial.idNumber || "", licenseNumber: initial.licenseNumber || "",
    foreignLicense: initial.licenseNumber && initial.licenseCountry ? (/^(maroc|morocco|marocaine|moroccan|ma|mar|المغرب)$/i.test(initial.licenseCountry.trim()) ? "no" : "yes") : "",
    firstNameAr: initial.firstNameAr || "", lastNameAr: initial.lastNameAr || "", addressAr: initial.addressAr || "",
    cityAr: initial.cityAr || "", locality: initial.locality || "", postalCode: initial.postalCode || "", foreignAddress: initial.foreignAddress || "",
    addressFr: initial.addressFr || "", city: initial.city || "", email: initial.email || "", gsm: initial.gsm || "",
  }));

  type Field = { key: string; label: string; options?: [string, string][]; dir?: "auto" | "ltr" | "rtl" };
  const yesNo: [string, string][] = [["", tx("À préciser", "يجب التحديد")], ["no", tx("Non", "لا")], ["yes", tx("Oui", "نعم")]];
  const fields: Field[] = [
    ...(mode === "preliminary" ? [
      { key: "periodStart", label: tx("Début de période", "بداية الفترة"), dir: "ltr" as const },
      { key: "periodEnd", label: tx("Fin de période", "نهاية الفترة"), dir: "ltr" as const },
    ] : []),
    { key: "plate", label: tx("Immatriculation", "رقم التسجيل"), dir: "ltr" },
    ...(mode === "notice" ? [{ key: "notice", label: tx("N° de l’avis de contravention", "رقم إشعار المخالفة"), dir: "ltr" as const }] : []),
    { key: "declaredType", label: tx("Personne déclarée", "الشخص المصرح به"), options: [["", tx("À préciser", "يجب التحديد")], ["individual", tx("Personne physique", "شخص ذاتي")], ["company", tx("Personne morale", "شخص معنوي")]] },
    ...(values.declaredType === "company" ? [{ key: "companyName", label: tx("Raison sociale", "الاسم التجاري") }] : []),
    { key: "lastName", label: tx("Nom français", "النسب بالفرنسية") },
    { key: "lastNameAr", label: tx("Nom arabe", "النسب بالعربية"), dir: "rtl" },
    { key: "firstName", label: tx("Prénom français", "الاسم بالفرنسية") },
    { key: "firstNameAr", label: tx("Prénom arabe", "الاسم بالعربية"), dir: "rtl" },
    { key: "idType", label: tx("Type de pièce d’identité", "نوع وثيقة الهوية"), options: [["", tx("À préciser", "يجب التحديد")], ["cin", tx("Carte d’identité nationale", "البطاقة الوطنية")], ["residence_permit", tx("Carte de séjour", "بطاقة الإقامة")], ["passport", tx("Passeport", "جواز السفر")]] },
    { key: "idNumber", label: tx("Numéro de pièce d’identité", "رقم وثيقة الهوية"), dir: "ltr" },
    { key: "foreignLicense", label: tx("Permis étranger", "رخصة أجنبية"), options: yesNo },
    { key: "licenseNumber", label: tx("Numéro du permis", "رقم رخصة السياقة"), dir: "ltr" },
    { key: "addressFr", label: tx("Adresse (français)", "العنوان بالفرنسية") },
    { key: "addressAr", label: tx("Adresse (arabe)", "العنوان بالعربية"), dir: "rtl" },
    { key: "foreignAddress", label: tx("Adresse étrangère", "عنوان أجنبي"), options: yesNo },
    { key: "locality", label: tx("Province / localité", "العمالة / الجماعة") },
    { key: "postalCode", label: tx("Code postal", "الرمز البريدي"), dir: "ltr" },
    { key: "city", label: tx("Ville", "المدينة") },
    { key: "cityAr", label: tx("Ville arabe", "المدينة بالعربية"), dir: "rtl" },
    { key: "email", label: tx("Adresse mail", "البريد الإلكتروني"), dir: "ltr" },
    { key: "gsm", label: tx("Numéro de GSM", "رقم الهاتف"), dir: "ltr" },
  ];

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); toast(tx("Copié", "تم النسخ")); }
    catch { toast(tx("Copie impossible", "تعذر النسخ")); }
  }
  const display = (field: Field) => field.options?.find(([value]) => value === values[field.key])?.[1] || values[field.key] || "";

  return <section className="space-y-3" aria-labelledby={`${fieldPrefix}-title`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 id={`${fieldPrefix}-title`} className="text-base font-semibold">{tx("Informations pour le portail", "معلومات البوابة")}</h3>
        <p className="text-sm text-muted-foreground">{tx("Complétez les champs manquants puis recopiez-les sur le portail. Les modifications ici sont temporaires et ne sont pas envoyées.", "أكمل الحقول الناقصة ثم انسخها إلى البوابة. التعديلات هنا مؤقتة ولا تُرسل.")}</p></div>
      <Button type="button" variant="outline" onClick={() => copy(fields.filter(f => values[f.key]).map(f => `${f.label} : ${display(f)}`).join("\n"))}>{tx("Tout copier", "نسخ الكل")}</Button>
    </div>
    {mode === "notice" && <p className="text-sm text-muted-foreground">{tx("Motif sur le portail : location de véhicule.", "سبب التصريح على البوابة: كراء المركبة.")}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map(field => <div key={field.key} className="grid min-w-0 gap-1 text-sm font-medium">
        <label htmlFor={`${fieldPrefix}-${field.key}`}>{field.label}</label>
        <span className="flex min-w-0 gap-1.5">
          {field.options ? <select id={`${fieldPrefix}-${field.key}`} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm text-foreground" value={values[field.key] || ""} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))}>
            {field.options.map(([value, text]) => <option value={value} key={value}>{text}</option>)}
          </select> : <Input id={`${fieldPrefix}-${field.key}`} className="h-11 min-w-0 flex-1 text-base" dir={field.dir || "auto"} value={values[field.key] || ""} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))} placeholder={tx("À renseigner", "يجب تعبئته")} autoComplete="off" />}
          <Button type="button" variant="outline" size="sm" className="h-11 shrink-0" aria-label={`${tx("Copier", "نسخ")} ${field.label}`} disabled={!values[field.key]} onClick={() => copy(display(field))}>{tx("Copier", "نسخ")}</Button>
        </span>
      </div>)}
    </div>
  </section>;
}
