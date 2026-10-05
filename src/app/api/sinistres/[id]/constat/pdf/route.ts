// =============================================================================
// GET /api/sinistres/[id]/constat/pdf?lang=fr|ar
//
// Exporte le constat amiable numérique. Le document est TOUJOURS BILINGUE
// (chaque libellé en français et en arabe, comme l'imprimé papier marocain) ;
// `lang` ne choisit que la langue PRINCIPALE, donc la direction de la page.
//
// Généré à la volée : rien n'est stocké, une correction du constat se
// répercute immédiatement sur le PDF.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess } from "@/lib/permissions";
import { getAgencySettings } from "@/lib/agency";
import { genererPdfConstat } from "@/lib/sinistres/constat-pdf";
import type { DonneesConstat } from "@/lib/sinistres/constat";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canAccess(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }
  const { id } = await params;

  const lang = req.nextUrl.searchParams.get("lang") === "ar" ? "ar" : "fr";
  const telecharger = req.nextUrl.searchParams.get("download") === "1";

  const record = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    select: { id: true, reference: true, constatAmiableData: true },
  });
  if (!record) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });
  if (!record.constatAmiableData) {
    return NextResponse.json(
      { error: "Aucun constat amiable n'a encore été saisi pour ce dossier." },
      { status: 404 }
    );
  }

  const agenceSettings = await getAgencySettings();
  const agence = {
    nom: agenceSettings.name || "",
    ville: agenceSettings.city,
    telephone: agenceSettings.phone,
  };

  try {
    const pdf = await genererPdfConstat(record.constatAmiableData as unknown as DonneesConstat, {
      lang,
      reference: record.reference,
      agence,
    });
    const nom = `constat-amiable-${record.reference}-${lang}.pdf`;
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${telecharger ? "attachment" : "inline"}; filename="${nom}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    // Cas principal : la police arabe est absente du bundle serveur — or
    // ce document est bilingue, elle est donc requise dans les deux sens.
    console.error("[sinistres] génération PDF constat", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Génération du PDF impossible" },
      { status: 500 }
    );
  }
}
