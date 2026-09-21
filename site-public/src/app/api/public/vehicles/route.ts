import { NextResponse } from "next/server";
import { getVehicles } from "@/lib/repo";

/** GET /api/public/vehicles — flotte publique (lecture seule, même base). Aucune plaque exposée. */
// Dynamique : reflète instantanément les changements faits dans l'app de gestion.
export const dynamic = "force-dynamic";

export async function GET() {
  const vehicles = await getVehicles({ includeUnavailable: true });
  const safe = vehicles.map(({ plate: _plate, ...v }) => v);
  return NextResponse.json(safe, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
