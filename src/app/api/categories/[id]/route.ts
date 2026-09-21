import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { notifySitePublic } from "@/lib/site-revalidate";

// GET /api/categories/[id]
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const category = await db.vehicleCategory.findUnique({
    where: { id },
    include: { _count: { select: { vehicles: true } } },
  });
  if (!category) {
    return NextResponse.json({ error: "Catégorie introuvable" }, { status: 404 });
  }
  return NextResponse.json(category);
}

// PUT /api/categories/[id] — Modifier nom / description / tarifs librement.
// Les tarifs du site public suivent immédiatement (les véhicules sans tarif
// spécifique héritent de la catégorie).
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  try {
    const category = await db.vehicleCategory.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: String(body.name).trim() }),
        ...(body.description !== undefined && { description: body.description || null }),
        ...(body.basePriceDay !== undefined && { basePriceDay: parseInt(body.basePriceDay) }),
        ...(body.price3to6Days !== undefined && {
          price3to6Days: body.price3to6Days === "" || body.price3to6Days === null
            ? null
            : parseInt(body.price3to6Days),
        }),
        ...(body.price7plusDays !== undefined && {
          price7plusDays: body.price7plusDays === "" || body.price7plusDays === null
            ? null
            : parseInt(body.price7plusDays),
        }),
        ...(body.icon !== undefined && { icon: body.icon || null }),
      },
    });
    await logAction({
      action: "update",
      entity: "category",
      entityId: id,
      entityLabel: category.name,
      details: `Tarifs mis à jour (${category.basePriceDay} MAD HT/jour)`,
    });
    notifySitePublic("category.update");
    return NextResponse.json(category);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "Une catégorie portant ce nom existe déjà." }, { status: 409 });
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      return NextResponse.json({ error: "Catégorie introuvable" }, { status: 404 });
    }
    throw e;
  }
}

// DELETE /api/categories/[id] — Suppression refusée tant que des véhicules y
// sont rattachés (message clair avec le décompte : l'UI invite à les déplacer).
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const category = await db.vehicleCategory.findUnique({
    where: { id },
    include: { _count: { select: { vehicles: true } } },
  });
  if (!category) {
    return NextResponse.json({ error: "Catégorie introuvable" }, { status: 404 });
  }
  if (category._count.vehicles > 0) {
    return NextResponse.json(
      {
        error: `Impossible de supprimer « ${category.name} » : ${category._count.vehicles} véhicule(s) y sont rattachés. Déplacez-les d'abord vers une autre catégorie.`,
        code: "CATEGORY_IN_USE",
        counts: { vehicles: category._count.vehicles },
      },
      { status: 409 },
    );
  }
  await db.vehicleCategory.delete({ where: { id } });
  await logAction({ action: "delete", entity: "category", entityId: id, entityLabel: category.name });
  notifySitePublic("category.delete");
  return NextResponse.json({ success: true });
}
