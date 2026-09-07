import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/categories
export async function GET() {
  const categories = await db.vehicleCategory.findMany({
    orderBy: { basePriceDay: "asc" },
    include: { _count: { select: { vehicles: true } } },
  });
  return NextResponse.json(categories);
}
