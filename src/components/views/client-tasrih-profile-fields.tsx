"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClientTasrihProfile } from "@/lib/tasrih/client-profile";

export function ClientTasrihProfileFields({ profile, ar }: { profile?: ClientTasrihProfile | null; ar: boolean }) {
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const selectStyle = "h-11 w-full rounded-md border border-input bg-background px-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  const fields = [
    ["firstNameAr", tx("Prénom en arabe", "الاسم بالعربية"), "rtl", 120],
    ["lastNameAr", tx("Nom en arabe", "النسب بالعربية"), "rtl", 120],
    ["addressAr", tx("Adresse en arabe", "العنوان بالعربية"), "rtl", 500],
    ["cityAr", tx("Ville en arabe", "المدينة بالعربية"), "rtl", 120],
    ["locality", tx("Province / localité", "العمالة / الجماعة"), "auto", 120],
    ["postalCode", tx("Code postal", "الرمز البريدي"), "ltr", 20],
    ["residencePermitNumber", tx("N° de carte de séjour", "رقم بطاقة الإقامة"), "ltr", 40],
  ] as const;

  return (
    <fieldset className="grid min-w-0 gap-3 rounded-lg border border-border p-3 sm:grid-cols-2">
      <legend className="px-1 text-sm font-semibold">{tx("Informations pour Tasrih-Saeq", "معلومات تصريح سائق")}</legend>
      {fields.map(([key, label, dir, maxLength]) => <div className="space-y-1.5" key={key}>
        <Label htmlFor={key}>{label}</Label>
        <Input id={key} name={key} dir={dir} maxLength={maxLength} defaultValue={profile?.[key] || ""} />
      </div>)}
      <div className="space-y-1.5">
        <Label htmlFor="foreignAddress">{tx("Adresse à l’étranger", "عنوان بالخارج")}</Label>
        <select id="foreignAddress" name="foreignAddress" className={selectStyle}
          defaultValue={profile?.foreignAddress == null ? "" : profile.foreignAddress ? "yes" : "no"}>
          <option value="">{tx("À préciser", "يجب التحديد")}</option>
          <option value="no">{tx("Non", "لا")}</option>
          <option value="yes">{tx("Oui", "نعم")}</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="identityDocumentType">{tx("Pièce déclarée sur le portail", "وثيقة الهوية المصرح بها")}</Label>
        <select id="identityDocumentType" name="identityDocumentType" className={selectStyle} defaultValue={profile?.identityDocumentType || ""}>
          <option value="">{tx("Selon le numéro renseigné", "حسب الرقم المدخل")}</option>
          <option value="cin">{tx("Carte nationale (CNIE)", "البطاقة الوطنية")}</option>
          <option value="residence_permit">{tx("Carte de séjour", "بطاقة الإقامة")}</option>
          <option value="passport">{tx("Passeport", "جواز السفر")}</option>
        </select>
      </div>
    </fieldset>
  );
}
