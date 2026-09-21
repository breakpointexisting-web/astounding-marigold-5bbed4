import { NextResponse } from "next/server";
import { getCategories } from "@/lib/repo";

/** GET /api/public/categories — catégories & tarifs (lecture seule, même base). */
// Dynamique : les tarifs modifiés dans l'app de gestion sont visibles immédiatement.
export const dynamic = "force-dynamic";

export async function GET() {
  const categories = await getCategories();
  return NextResponse.json(categories, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
