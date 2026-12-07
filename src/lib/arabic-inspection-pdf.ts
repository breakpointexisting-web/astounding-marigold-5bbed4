import type { Inspection } from "@prisma/client";
import type { RentalPdfData } from "@/lib/arabic-rental-pdf";
import type { AgencySettings } from "@/lib/agency";
import { createArabicDocument } from "@/lib/arabic-document-pdf";
import { formatDateTime, formatNumber } from "@/lib/format";
import { parseStoredSecondDriver } from "@/lib/second-driver";
import { normalizeSignatureImage } from "@/lib/signature-image";

type InspectionDetails = Inspection & {
  reservation: RentalPdfData;
};
type Damage = { location: string; severity: string; description: string };

const checkItems = new Map([
  ["body", "هيكل السيارة"], ["tires", "الإطارات"], ["interior", "المقصورة والمقاعد"],
  ["lights", "الأضواء"], ["mirrors", "المرايا"], ["wipers", "ماسحات الزجاج"],
  ["glass", "النوافذ والزجاج الأمامي"], ["tools", "الأدوات والعجلة الاحتياطية"],
]);
const statuses = new Map([["good", "بحالة جيدة"], ["issue", "خلل"], ["broken", "تالف أو معطّل"]]);
const severities = new Map([["minor", "طفيف"], ["major", "جسيم"], ["critical", "خطير"]]);

export async function renderArabicInspection(
  inspection: InspectionDetails, agency: AgencySettings, checklist: Record<string, string>, damages: Damage[],
) {
  const { reservation: { client, vehicle, reference, secondDriver: storedDriver } } = inspection;
  const signature = inspection.signature
    ? await normalizeSignatureImage(inspection.signature).catch(() => undefined)
    : undefined;
  const title = inspection.type === "checkout" ? "محضر معاينة المركبة عند التسليم" : "محضر معاينة المركبة عند الإرجاع";
  const pdf = createArabicDocument(title, reference, agency);
  const clientName = client.type === "company" ? client.companyName || "" : `${client.firstName} ${client.lastName}`;
  const agent = inspection.inspectedBy || agency.name;

  pdf.section("بيانات المعاينة");
  pdf.field("التاريخ والوقت", formatDateTime(inspection.inspectedAt));
  pdf.field("المعاين", agent);
  pdf.section("المكتري");
  pdf.field("الاسم أو اسم الشركة", clientName);
  pdf.field("الهاتف", client.phone);
  pdf.field("بطاقة التعريف أو جواز السفر", client.cin || client.passportNumber);
  pdf.field("الجنسية", client.nationality);
  pdf.field("رقم رخصة السياقة", client.licenseNumber);
  pdf.field("بلد إصدار رخصة السياقة", client.licenseCountry || "المغرب");

  const secondDriver = parseStoredSecondDriver(storedDriver);
  if (secondDriver) {
    pdf.section("السائق الثاني");
    pdf.field("الاسم", `${secondDriver.firstName} ${secondDriver.lastName}`.trim());
    pdf.field("بطاقة التعريف أو جواز السفر", secondDriver.idNumber);
    pdf.field("رقم رخصة السياقة", secondDriver.licenseNumber);
    pdf.field("الهاتف", secondDriver.phone);
  }

  pdf.section("المركبة");
  pdf.field("العلامة والطراز", `${vehicle.brand} ${vehicle.model}`);
  pdf.field("رقم التسجيل", vehicle.plate, true);
  pdf.field("السنة", String(vehicle.year));
  pdf.field("الفئة", vehicle.category.name);
  pdf.field("عداد المسافة", `${formatNumber(inspection.mileage)} كم`);
  pdf.field("مستوى الوقود", `${inspection.fuelLevel}/8`);

  const columns = (a: string, b: string, c: string) => [
    { text: a, fraction: 0.3 }, { text: b, fraction: 0.2 }, { text: c, fraction: 0.5 },
  ];
  pdf.section("حالة المركبة");
  const checklistHeader = () => pdf.row(columns("العنصر", "الحالة", "ملاحظات"), true);
  checklistHeader();
  for (const [key, label] of checkItems) {
    const status = checklist[key] || "good";
    pdf.row(columns(label, statuses.get(status) || status, checklist[`${key}_notes`] || ""), false, checklistHeader);
  }

  pdf.section("الأضرار المسجلة");
  if (damages.length) {
    const damageHeader = () => pdf.row(columns("الموضع", "الخطورة", "الوصف"), true);
    damageHeader();
    for (const damage of damages) {
      pdf.row(columns(damage.location || "—", severities.get(damage.severity) || damage.severity, damage.description), false, damageHeader);
    }
  } else {
    pdf.line("لم تُسجل أي أضرار ظاهرة على المركبة.");
  }
  if (inspection.notes) {
    pdf.section("ملاحظات إضافية");
    pdf.line(inspection.notes);
  }
  pdf.line("يقرّ المكتري بأنه تحقّق من حالة المركبة وأكّد المعلومات الواردة أعلاه.");
  pdf.signature(clientName, inspection.inspectedAt, signature, agent);
  pdf.line("يحتفظ الطرفان بهذا المحضر.");
  return pdf.finish();
}
