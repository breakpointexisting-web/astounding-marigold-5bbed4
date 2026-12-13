import type { Prisma } from "@prisma/client";
import type { AgencySettings } from "@/lib/agency";
import { createArabicDocument, formatArabicMoney as money } from "@/lib/arabic-document-pdf";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { parseStoredSecondDriver } from "@/lib/second-driver";
import { normalizeSignatureImage } from "@/lib/signature-image";

type RentalData = Prisma.ReservationGetPayload<{
  include: { vehicle: { include: { category: true } }; client: true };
}>;
export type RentalPdfData = Omit<RentalData, "clientSignature" | "ownerSignature" | "vehicle"> & {
  vehicle: Omit<RentalData["vehicle"], "imageUrl" | "agencyId">;
};
type SignedRental = RentalPdfData & { clientSignature: string | null; ownerSignature: string | null };

const contractConditions = [
  "1. يصرّح المكتري بأنه يحمل رخصة سياقة سارية، ويقرّ بتسلّمه المركبة في حالة تشغيل جيدة.",
  "2. يلتزم المكتري بإرجاع المركبة في التاريخ والوقت المتفق عليهما. ويترتب على كل تأخير احتساب يوم إضافي بالسعر الجاري به العمل.",
  "3. يتحمّل المكتري مسؤولية الغرامات ومخالفات مدونة السير المغربية (القانون رقم 52-05) المرتكبة خلال مدة الكراء.",
  "4. المركبة مغطاة بتأمين المسؤولية المدنية وفق التشريع المغربي. وفي حالة وقوع أضرار، يتحمّل المكتري مبلغ التحمل.",
  "5. يُردّ مبلغ الضمان عند انتهاء العقد، بعد خصم تكاليف الوقود أو التنظيف أو الأضرار المثبتة عند معاينة المركبة بعد إرجاعها.",
  "6. يخضع هذا العقد للقانون المغربي. وتختص محاكم الدار البيضاء بالنظر في أي نزاع. السعر يشمل الضريبة على القيمة المضافة بنسبة 20% وفق المدونة العامة للضرائب.",
];

const depositReturnConditions = [
  "يُردّ هذا الضمان إلى المكتري عند انتهاء مدة الكراء، بعد التحقق من حالة المركبة.",
  "وفقًا لعقد الكراء، يمكن خصم تكاليف من الضمان في الحالات التالية:",
  "• الأضرار المسجّلة عند معاينة المركبة بعد إرجاعها.",
  "• نقص الوقود (يجب إعادة المركبة بخزان ممتلئ).",
  "• تكاليف التنظيف الداخلي أو الخارجي عند الحاجة.",
  "• التأخر في الإرجاع (يُحتسب يوم إضافي بالسعر الجاري به العمل).",
  "• الغرامات ومخالفات مدونة السير المغربية (القانون رقم 52-05) المرتكبة خلال مدة الكراء.",
  "يُردّ رصيد الضمان إلى المكتري بالطريقة نفسها التي استُخدمت عند دفعه.",
];

const depositTakeConditions = [
  "يُستلم الضمان عند بدء الكراء لتغطية الأضرار المحتملة التي تلحق بالمركبة.",
  "يعادل مبلغ الضمان كراء يومين بالتعرفة اليومية الحالية الشاملة للضريبة.",
  "يُردّ الضمان عند انتهاء الكراء بعد خصم التكاليف المحتملة (الأضرار والوقود والتنظيف والغرامات).",
  "يُردّ الضمان بالكامل إذا أُعيدت المركبة في حالة جيدة وخزانها ممتلئ ومن دون غرامات.",
  "لا يعوّض الضمان أداء بدل الكراء الذي يجب تسديده بالكامل عند التسليم.",
];

function renterFields(pdf: ReturnType<typeof createArabicDocument>, rental: RentalPdfData) {
  const { client } = rental;
  const name = client.type === "company" ? client.companyName || "" : `${client.firstName} ${client.lastName}`;
  pdf.section("المكتري");
  pdf.field("الاسم أو اسم الشركة", name);
  pdf.field("الهاتف", client.phone);
  pdf.field("بطاقة التعريف أو جواز السفر", client.cin || client.passportNumber);
  pdf.field("الجنسية", client.nationality);
  pdf.field("رقم رخصة السياقة", client.licenseNumber);
  pdf.field("بلد إصدار رخصة السياقة", client.licenseCountry || "المغرب");
  const driver = parseStoredSecondDriver(rental.secondDriver);
  if (driver) {
    pdf.section("السائق الثاني");
    pdf.field("الاسم", `${driver.firstName} ${driver.lastName}`.trim());
    pdf.field("بطاقة التعريف أو جواز السفر", driver.idNumber);
    pdf.field("رقم رخصة السياقة", driver.licenseNumber);
    pdf.field("الهاتف", driver.phone);
  }
  return name;
}

function vehicleFields(pdf: ReturnType<typeof createArabicDocument>, vehicle: RentalPdfData["vehicle"]) {
  pdf.section("المركبة");
  pdf.field("العلامة والطراز", `${vehicle.brand} ${vehicle.model}`);
  pdf.field("رقم التسجيل", vehicle.plate, true);
}

const paymentMethods = new Map([
  ["cash", "نقدًا"], ["card", "بطاقة بنكية"], ["cheque", "شيك"], ["bank_transfer", "تحويل بنكي"],
]);
const fuelTypes = new Map([["essence", "بنزين"], ["diesel", "ديزل"], ["hybride", "هجين"], ["électrique", "كهربائي"]]);
const transmissions = new Map([["manuelle", "يدوية"], ["automatique", "أوتوماتيكية"]]);
const days = new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" });

export async function renderArabicContract(rental: SignedRental, agency: AgencySettings) {
  const normalized = (signature: string | null) =>
    signature ? normalizeSignatureImage(signature).catch(() => undefined) : undefined;
  const [clientImage, agencyImage] = await Promise.all([
    normalized(rental.clientSignature), normalized(rental.ownerSignature),
  ]);

  const pdf = createArabicDocument("عقد كراء سيارة", rental.reference, agency);
  const date = new Date();
  const { client, vehicle } = rental;
  pdf.field("تاريخ الإصدار", formatDate(date));
  pdf.field("عنوان الوكالة", agency.address);
  pdf.field("الضريبة المهنية", agency.patente);
  const name = renterFields(pdf, rental);
  pdf.field("نوع المكتري", client.type === "company" ? "شركة" : "فرد");
  pdf.field("البريد الإلكتروني", client.email);
  pdf.field("العنوان", client.address);
  pdf.field("المدينة", client.city);
  vehicleFields(pdf, vehicle);
  pdf.field("السنة", String(vehicle.year));
  pdf.field("الفئة", vehicle.category.name);
  pdf.field("الوقود", fuelTypes.get(vehicle.fuelType.toLowerCase()) || vehicle.fuelType);
  pdf.field("ناقل الحركة", transmissions.get(vehicle.transmission.toLowerCase()) || vehicle.transmission);
  if (vehicle.mileage) pdf.field("عداد المسافة عند التسليم", `${formatNumber(vehicle.mileage)} كم`);
  pdf.field("اللون", vehicle.color);

  pdf.section("مدة الكراء");
  pdf.field("تاريخ ووقت التسليم", formatDateTime(rental.startDate));
  pdf.field("تاريخ ووقت الإرجاع", formatDateTime(rental.endDate));
  pdf.field("المدة", days.format(rental.days));
  pdf.field("مكان الإرجاع", "وكالة الدار البيضاء");
  pdf.section("التعرفة");
  pdf.field("التعرفة اليومية شاملة الضريبة حسب المدة", money(rental.subtotalHT));
  pdf.field("الضريبة على القيمة المضافة 20%", rental.tvaAmount > 0 ? money(rental.tvaAmount) : "مشمولة في السعر");
  pdf.field("المجموع المستحق شامل الضريبة", money(rental.totalTTC));
  pdf.field("الضمان (يُردّ عند الإرجاع)", money(rental.depositAmount));
  pdf.field("طريقة الأداء", paymentMethods.get(rental.paymentMethod ?? "") || "—");
  pdf.section("الشروط العامة للكراء");
  contractConditions.forEach(pdf.line);

  pdf.field("حالة التوقيع", rental.clientSignature && rental.ownerSignature
    ? "وقّع الطرفان العقد إلكترونيًا"
    : rental.clientSignature
      ? "وقّع المكتري، وتوقيع الوكالة قيد الانتظار"
      : rental.ownerSignature
        ? "وقّعت الوكالة، وتوقيع المكتري قيد الانتظار"
        : "العقد غير موقّع، والتوقيعان الإلكترونيان قيد الانتظار");
  if (rental.signedAt) pdf.field("تاريخ توقيع المكتري", formatDate(rental.signedAt));
  if (rental.ownerSignedAt) pdf.field("تاريخ توقيع الوكالة", formatDate(rental.ownerSignedAt));
  pdf.signature(name, date, clientImage, agency.name, agencyImage);
  pdf.line("عقد صادر إلكترونيًا وفق التشريع المغربي.");
  return pdf.finish();
}

export function renderArabicDepositReceipt(
  rental: RentalPdfData, agency: AgencySettings, reference: string, isReturn: boolean, amountInWordsFr: string,
) {
  const date = new Date();
  const title = isReturn ? "وصل إرجاع الضمان" : "وصل استلام الضمان";
  const pdf = createArabicDocument(title, reference, agency);
  pdf.field("مرجع العقد", rental.reference);
  pdf.field("التاريخ", formatDate(date));
  const name = renterFields(pdf, rental);
  vehicleFields(pdf, rental.vehicle);
  const amount = money(rental.depositAmount);
  pdf.section("الضمان");
  pdf.field(isReturn ? "المبلغ المُعاد" : "المبلغ المستلم", amount);
  pdf.field("المبلغ بالحروف (بالفرنسية)", `${amountInWordsFr} dirhams marocains`);
  pdf.section("الشروط");
  (isReturn ? depositReturnConditions : depositTakeConditions).forEach(pdf.line);
  pdf.section("الإقرار");
  pdf.line(isReturn
    ? `أقرّ بصفتي الممثل القانوني للوكالة بإرجاع مبلغ ${amount} إلى المكتري المذكور أعلاه، بصفته الضمان المودع للكراء المشار إليه.`
    : `أقرّ بصفتي الممثل القانوني للوكالة باستلام مبلغ ${amount} من المكتري المذكور أعلاه، ضمانًا للكراء المشار إليه.`);
  pdf.signature(name, date, undefined, agency.name);
  pdf.line("يحتفظ الطرفان بهذا الوصل.");
  return pdf.finish();
}
