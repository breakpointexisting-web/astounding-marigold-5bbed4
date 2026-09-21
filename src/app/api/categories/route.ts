import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { notifySitePublic } from "@/lib/site-revalidate";

// GET /api/categories — Liste des catégories avec tarifs et nombre de véhicules
export async function GET() {
  const categories = await db.vehicleCategory.findMany({
    orderBy: { basePriceDay: "asc" },
    include: { _count: { select: { vehicles: true } } },
  });
  return NextResponse.json(categories);
}

// POST /api/categories — Créer une catégorie (nom + tarifs libres)
export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ error: "Le nom de la catégorie est obligatoire." }, { status: 400 });
  }
  const basePriceDay = parseInt(body.basePriceDay);
  if (!Number.isFinite(basePriceDay) || basePriceDay <= 0) {
    return NextResponse.json({ error: "Le prix journalier doit être un nombre positif." }, { status: 400 });
  }
  try {
    const category = await db.vehicleCategory.create({
      data: {
        name,
        description: body.description || null,
        basePriceDay,
        price3to6Days: body.price3to6Days ? parseInt(body.price3to6Days) : null,
        price7plusDays: body.price7plusDays ? parseInt(body.price7plusDays) : null,
        icon: body.icon || null,
      },
    });
    await logAction({ action: "create", entity: "category", entityId: category.id, entityLabel: name, details: `Prix/jour : ${basePriceDay} MAD HT` });
    notifySitePublic("category.create");
    return NextResponse.json(category, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "Une catégorie portant ce nom existe déjà." }, { status: 409 });
    }
    throw e;
  }
}
