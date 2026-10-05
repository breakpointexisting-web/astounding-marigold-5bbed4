// =============================================================================
// GET /api/sinistres/[id]/declaration/pdf?lang=fr|ar
//
// Rend la déclaration de sinistre pré-remplie, en français ou en arabe.
// Le document est généré à la volée : rien n'est stocké, de sorte qu'une
// correction du dossier se répercute immédiatement sur le PDF.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { getAgencySettings } from "@/lib/agency";
import { construireDonneesDeclaration, SELECTION_DECLARATION } from "@/lib/sinistres/donnees";
import { genererPdfDeclaration } from "@/lib/sinistres/pdf";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  const lang = req.nextUrl.searchParams.get("lang") === "ar" ? "ar" : "fr";
  const telecharger = req.nextUrl.searchParams.get("download") === "1";

  const record = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    include: SELECTION_DECLARATION as any,
  });
  if (!record) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  const agence = await getAgencySettings();
  const donnees = construireDonneesDeclaration(record, agence, lang);

  try {
    const pdf = await genererPdfDeclaration(donnees, { lang });
    const nom = `declaration-${record.reference}-${lang}.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${telecharger ? "attachment" : "inline"}; filename="${nom}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    // Cas principal : la police arabe est absente du bundle serveur.
    console.error("[sinistres] génération PDF", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Génération du PDF impossible" },
      { status: 500 }
    );
  }
}
