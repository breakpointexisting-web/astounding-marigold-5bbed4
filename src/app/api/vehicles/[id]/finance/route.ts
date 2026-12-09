import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess, canModify } from "@/lib/permissions";
import { creditPosition, isCivilDate } from "@/lib/vehicle-finance";
import { dateDuJourMaroc } from "@/lib/date-maroc";

const validAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2147483647;

async function authorize(req: NextRequest, write = false) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!(write ? canModify(guard.user.role, "vehicles") : canAccess(guard.user.role, "vehicles"))) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return null;
}

type Context = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Context) {
  const denied = await authorize(req);
  if (denied) return denied;
  const { id } = await params;
  const vehicle = await db.vehicle.findUnique({
    where: { id },
    select: {
      id: true, createdAt: true,
      reservations: { select: { id: true, reference: true, startDate: true, endDate: true, status: true, totalTTC: true, paidAmount: true, client: { select: { firstName: true, lastName: true, companyName: true } } }, orderBy: { startDate: "desc" } },
      expenses: { select: { id: true, title: true, type: true, amountTTC: true, expenseDate: true }, orderBy: { expenseDate: "desc" } },
      maintenanceRecords: { select: { id: true, title: true, status: true, costHT: true, scheduledDate: true, completedDate: true }, orderBy: { scheduledDate: "desc" } },
      rentalPayments: { select: { id: true, reference: true, amount: true, occurredAt: true }, orderBy: { createdAt: "desc" } },
      credit: { include: { payments: { orderBy: { createdAt: "desc" } } } },
    },
  });
  if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  return NextResponse.json({ ...vehicle, creditPosition: vehicle.credit ? creditPosition(vehicle.credit) : null });
}

// Configuration du crédit. Les paiements existants sont conservés.
export async function PUT(req: NextRequest, { params }: Context) {
  const denied = await authorize(req, true);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || !validAmount(body.totalAmount) || !validAmount(body.monthlyAmount) || !isCivilDate(body.firstDueDate)) {
    return NextResponse.json({ error: "Saisissez des montants entiers positifs et une date valide." }, { status: 400 });
  }
  try {
    const result = await db.$transaction(async (tx) => {
      // Sérialise également la création initiale pour une même voiture.
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      if (!rows.length) return "missing";
      const current = await tx.vehicleCredit.findUnique({ where: { vehicleId: id }, include: { payments: true } });
      const paid = current?.payments.reduce((sum, p) => sum + p.amount, 0) ?? 0;
      if (paid > body.totalAmount) return "tooLow";
      await tx.vehicleCredit.upsert({ where: { vehicleId: id }, create: { vehicleId: id, totalAmount: body.totalAmount, monthlyAmount: body.monthlyAmount, firstDueDate: new Date(`${body.firstDueDate}T00:00:00Z`) }, update: { totalAmount: body.totalAmount, monthlyAmount: body.monthlyAmount, firstDueDate: new Date(`${body.firstDueDate}T00:00:00Z`) } });
      return "ok";
    });
    if (result === "missing") return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
    if (result === "tooLow") return NextResponse.json({ error: "Le total est inférieur aux paiements déjà enregistrés." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[vehicle credit]", error);
    return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}

// Un paiement sans date sert uniquement à reporter un solde déjà payé.
export async function POST(req: NextRequest, { params }: Context) {
  const denied = await authorize(req, true);
  if (denied) return denied;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body || !validAmount(body.amount) || (body.paidDate !== null && (!isCivilDate(body.paidDate) || body.paidDate > dateDuJourMaroc()))) {
    return NextResponse.json({ error: "Saisissez un montant positif et une date de paiement valide, non future." }, { status: 400 });
  }
  try {
    const result = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      if (!rows.length) return "missing";
      const credit = await tx.vehicleCredit.findUnique({ where: { vehicleId: id }, include: { payments: true } });
      if (!credit) return "missing";
      const remaining = credit.totalAmount - credit.payments.reduce((sum, payment) => sum + payment.amount, 0);
      if (body.amount > remaining) return "tooHigh";
      await tx.vehicleCreditPayment.create({ data: { creditId: credit.id, amount: body.amount, paidDate: body.paidDate ? new Date(`${body.paidDate}T00:00:00Z`) : null } });
      return "ok";
    });
    if (result === "missing") return NextResponse.json({ error: "Crédit introuvable" }, { status: 404 });
    if (result === "tooHigh") return NextResponse.json({ error: "Le paiement dépasse le solde restant." }, { status: 400 });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("[vehicle credit payment]", error);
    return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const denied = await authorize(req, true);
  if (denied) return denied;
  const { id } = await params;
  const paymentId = req.nextUrl.searchParams.get("paymentId");
  if (!paymentId) return NextResponse.json({ error: "Paiement requis" }, { status: 400 });
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
    return tx.vehicleCreditPayment.deleteMany({ where: { id: paymentId, credit: { vehicleId: id } } });
  });
  return result.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Paiement introuvable" }, { status: 404 });
}
