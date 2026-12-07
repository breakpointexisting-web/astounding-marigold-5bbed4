import type { Invoice } from "@prisma/client";
import type { AgencySettings } from "@/lib/agency";
import { formatDate } from "@/lib/format";
import { createArabicDocument, formatArabicMoney as money } from "@/lib/arabic-document-pdf";

export type InvoiceLine = {
  designation: string;
  quantity: number;
  unitPriceHT: number;
  totalHT: number;
};

const number = new Intl.NumberFormat("ar-MA-u-nu-latn", { maximumFractionDigits: 2 });
const days = new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" });
const paymentMethods = new Map([
  ["cash", "نقدًا"],
  ["card", "بطاقة بنكية"],
  ["cheque", "شيك"],
  ["bank_transfer", "تحويل بنكي"],
]);


function rentalVehicleFields(pdf: ReturnType<typeof createArabicDocument>, vehicleLabel: string | null) {
  // Reservation invoices store the make/model and Moroccan registration in one value.
  const parts = vehicleLabel?.match(/^(.+) · (\d+-\p{L}-\d+)$/u);
  pdf.field("المركبة", parts?.[1] ?? vehicleLabel);
  if (parts) pdf.field("رقم التسجيل", parts[2], true);
}

export function renderArabicInvoice(invoice: Invoice, agency: AgencySettings, lines: InvoiceLine[]) {
  const pdf = createArabicDocument("فاتورة", invoice.number, agency);
  pdf.field("الضريبة المهنية", agency.patente);
  pdf.field("تاريخ الإصدار", formatDate(invoice.issueDate));
  pdf.section("بيانات الزبون");
  pdf.field("الاسم", invoice.clientName);
  pdf.field("الشركة", invoice.clientCompany);
  pdf.field("العنوان", invoice.clientAddress);
  pdf.field("المدينة", invoice.clientCity);
  pdf.field("رقم بطاقة التعريف", invoice.clientCin);
  pdf.field("المعرّف الموحد للمقاولة — ICE", invoice.clientIce);
  pdf.field("الهاتف", invoice.clientPhone);

  if (invoice.vehicleLabel || invoice.startDate) {
    pdf.section("تفاصيل الكراء");
    rentalVehicleFields(pdf, invoice.vehicleLabel);
    if (invoice.days) pdf.field("المدة", days.format(invoice.days));
    if (invoice.startDate) {
      pdf.field("تاريخ التسليم", formatDate(invoice.startDate));
      pdf.field("تاريخ الإرجاع", formatDate(invoice.endDate));
    }
  }

  pdf.section("الخدمات");
  const columns = (texts: string[]) => texts.map((text, index) => ({
    text,
    fraction: [0.40, 0.12, 0.24, 0.24][index],
  }));
  const tableHeader = () => pdf.row(columns(["البيان", "الكمية", "سعر الوحدة دون الضريبة", "المجموع دون الضريبة"]), true);
  tableHeader();
  for (const item of lines) {
    pdf.row(columns([item.designation, number.format(item.quantity), money(item.unitPriceHT), money(item.totalHT)]), false, tableHeader);
  }

  pdf.section("المبالغ والأداء");
  pdf.field("المجموع دون الضريبة", money(invoice.subtotalHT));
  pdf.field(`الضريبة على القيمة المضافة ${number.format(invoice.tvaRate * 100)}%`, money(invoice.tvaAmount));
  pdf.field("المجموع شامل الضريبة", money(invoice.totalTTC));
  if (invoice.depositAmount > 0) pdf.field("مبلغ الضمان", money(invoice.depositAmount));
  pdf.field("حالة الأداء", invoice.paymentStatus === "paid" ? "مؤداة" : invoice.paymentStatus === "partial" ? "مؤداة جزئيًا" : "غير مؤداة");
  pdf.field("طريقة الأداء", paymentMethods.get(invoice.paymentMethod ?? "") || "—");
  pdf.field("تاريخ الاستحقاق", formatDate(invoice.dueDate || invoice.issueDate));

  pdf.section("البيانات القانونية");
  pdf.line("الضريبة على القيمة المضافة بنسبة 20% وفق المادة 89 من المدونة العامة للضرائب المغربية. القانون الضريبي 47-06. غرامة تأخير بنسبة 1% شهريًا (القانون 15-95). الاختصاص لمحاكم الدار البيضاء.");
  pdf.line("يجب الاحتفاظ بهذه الفاتورة باعتبارها وثيقة إثبات محاسبية.");
  pdf.line("فاتورة صادرة إلكترونيًا وفق التشريع المغربي.");
  return pdf.finish();
}

export function renderArabicPaymentReceipt(invoice: Invoice, agency: AgencySettings, reference: string, amountInWordsFr: string) {
  const date = invoice.paidAt || new Date();
  const pdf = createArabicDocument("وصل الأداء", reference, agency);
  pdf.field("مرجع الفاتورة", invoice.number);
  pdf.field("تاريخ الأداء", formatDate(date));
  pdf.field("طريقة الأداء", paymentMethods.get(invoice.paymentMethod ?? "") || "—");
  pdf.section("المبالغ");
  pdf.field("مجموع الفاتورة شامل الضريبة", money(invoice.totalTTC));
  pdf.field("المبلغ المستلم", money(invoice.paidAmount));
  pdf.field("المبلغ بالحروف (بالفرنسية)", `${amountInWordsFr} dirhams marocains`);
  if (invoice.totalTTC > invoice.paidAmount) {
    pdf.field("المبلغ المتبقي", money(invoice.totalTTC - invoice.paidAmount));
  }

  pdf.section("بيانات الزبون");
  pdf.field("الاسم", invoice.clientName);
  pdf.field("الهاتف", invoice.clientPhone);
  pdf.field("بطاقة التعريف أو جواز السفر", invoice.clientCin);
  pdf.field("البريد الإلكتروني", invoice.clientEmail);
  rentalVehicleFields(pdf, invoice.vehicleLabel);
  if (invoice.startDate) {
    pdf.field("تاريخ التسليم", formatDate(invoice.startDate));
    pdf.field("تاريخ الإرجاع", formatDate(invoice.endDate));
  }

  pdf.section("إقرار بالاستلام");
  pdf.line(`أقرّ بصفتي الممثل القانوني للوكالة باستلام مبلغ ${money(invoice.paidAmount)} من الزبون المذكور أعلاه لأداء الفاتورة المشار إليها.`);
  pdf.line("يُسلّم هذا الوصل إثباتًا للأداء ويبرئ ذمة الزبون من كل التزام يتعلق بهذا المبلغ.");
  pdf.signature(invoice.clientName, date);
  pdf.line("يحتفظ الزبون بهذا الوصل.");
  return pdf.finish();
}
