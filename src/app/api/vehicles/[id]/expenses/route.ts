import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/vehicles/[id]/expenses
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const expenses = await db.vehicleExpense.findMany({
    where: { vehicleId: id },
    orderBy: { expenseDate: "desc" },
  });

  const totalHT = expenses.reduce((s, e) => s + e.amountHT, 0);
  const totalTTC = expenses.reduce((s, e) => s + e.amountTTC, 0);

  return NextResponse.json({ expenses, totalHT, totalTTC, count: expenses.length });
}

// POST /api/vehicles/[id]/expenses
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const amountHT = parseInt(body.amountHT) || 0;
  const tvaAmount = body.tvaRate ? Math.round(amountHT * (parseFloat(body.tvaRate) || 0.2)) : Math.round(amountHT * 0.2);
  const amountTTC = amountHT + tvaAmount;

  const expense = await db.vehicleExpense.create({
    data: {
      vehicleId: id,
      type: body.type,
      title: body.title,
      description: body.description || null,
      amountHT,
      tvaAmount,
      amountTTC,
      expenseDate: new Date(body.expenseDate),
      vendor: body.vendor || null,
    },
  });

  return NextResponse.json(expense, { status: 201 });
}

// DELETE /api/vehicles/[id]/expenses?expenseId=xxx
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const expenseId = searchParams.get("expenseId");

  if (!expenseId) {
    return NextResponse.json({ error: "expenseId requis" }, { status: 400 });
  }

  await db.vehicleExpense.delete({ where: { id: expenseId } });
  return NextResponse.json({ success: true });
}
