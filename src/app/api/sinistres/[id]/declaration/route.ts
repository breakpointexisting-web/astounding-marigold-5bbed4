// =============================================================================
// PUT /api/sinistres/[id]/declaration
//
// Enregistre l'assistant de déclaration en 4 étapes. Un seul point d'entrée
// pour les 4 écrans : le client envoie l'état complet du brouillon, le
// serveur normalise tout (les colonnes JSONB ne doivent jamais contenir de
// valeur inconnue) puis écrit dans une transaction.
//
// Deux modes :
//   * brouillon (défaut) — on mémorise l'avancement, rien d'autre ne bouge ;
//   * `declarer: true`   — on horodate la déclaration, on passe le sinistre
//     au statut « declare_assureur » et on trace l'opération dans l'historique.
//
// La DATE LIMITE n'est jamais écrite en base : elle se recalcule depuis
// `dateHeure` + `type` par src/lib/sinistres/delais.ts.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canModify } from "@/lib/permissions";
import {
  CANAUX_VALIDES,
  normaliserCirconstances,
  normaliserPieces,
  normaliserTiers,
} from "@/lib/sinistres/declaration";
import { evaluerDelai } from "@/lib/sinistres/delais";

export const runtime = "nodejs";

function texteOuNull(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canModify(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const existant = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    select: {
      id: true,
      reference: true,
      statut: true,
      type: true,
      dateHeure: true,
      dateDeclaration: true,
    },
  });
  if (!existant) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  // --- Normalisation -------------------------------------------------------
  const circonstances = normaliserCirconstances(body.circonstances);
  const pieces = normaliserPieces(body.pieces);
  const tiers = normaliserTiers(body.tiers);
  const canalBrut = texteOuNull(body.canal, 20);
  const canal = canalBrut && CANAUX_VALIDES.includes(canalBrut) ? canalBrut : null;
  const message = texteOuNull(body.message, 8000);
  const accuseReception = texteOuNull(body.accuseReception, 200);
  const etapeBrute = Number(body.etape);
  const etape = Number.isFinite(etapeBrute) ? Math.min(4, Math.max(0, Math.round(etapeBrute))) : 0;
  const declarer = body.declarer === true;

  if (declarer && !canal) {
    return NextResponse.json(
      { error: "Le canal de déclaration est obligatoire pour valider l'envoi à l'assureur." },
      { status: 400 }
    );
  }

  // Une déclaration déjà horodatée n'est pas réécrite : on ne veut pas
  // qu'un second enregistrement « rajeunisse » la preuve de respect du délai.
  const dateDeclaration = declarer ? existant.dateDeclaration ?? new Date() : existant.dateDeclaration;

  const donnees: Record<string, unknown> = {
    declarationCirconstances: circonstances as any,
    declarationPieces: pieces as any,
    declarationEtape: etape,
    declarationMessage: message,
    accuseReception,
    canalDeclaration: canal ?? (declarer ? null : undefined),
    updatedAt: new Date(),
  };
  if (canal) donnees.canalDeclaration = canal;
  if (declarer) {
    donnees.dateDeclaration = dateDeclaration;
    // On ne rétrograde jamais un dossier déjà passé en expertise / clôture.
    if (existant.statut === "brouillon") donnees.statut = "declare_assureur";
  }

  const evaluation = evaluerDelai(
    { dateHeure: existant.dateHeure, type: existant.type, dateDeclaration },
    new Date()
  );

  try {
    const resultat = await db.$transaction(async (tx: any) => {
      await tx.sinistre.update({ where: { id: existant.id }, data: donnees });

      // Les tiers / témoins sont réécrits en bloc : l'assistant est la source
      // de vérité de l'étape 2, et cela évite une réconciliation ligne à ligne.
      await tx.sinistrePartie.deleteMany({ where: { sinistreId: existant.id } });
      if (tiers.length > 0) {
        await tx.sinistrePartie.createMany({
          data: tiers.map((t) => ({
            agencyId: guard.user.agency,
            sinistreId: existant.id,
            typePartie: t.typePartie,
            nom: t.nom,
            cin: t.cin || null,
            telephone: t.telephone || null,
            adresse: t.adresse || null,
            vehicleImmatriculation: t.vehicleImmatriculation || null,
            assureur: t.assureur || null,
            numeroPolice: t.numeroPolice || null,
            observations: t.observations || null,
          })),
        });
      }

      if (declarer && !existant.dateDeclaration) {
        await tx.sinistreHistorique.create({
          data: {
            agencyId: guard.user.agency,
            sinistreId: existant.id,
            statut: "declare_assureur",
            action: "declaration_assureur",
            commentaire: [
              `Déclaration transmise (${canal}).`,
              `Échéance calculée : ${evaluation.dateLimite.toISOString().slice(0, 10)}.`,
              evaluation.etat === "retard" ? "Déclaration hors délai." : "Déclaration dans les délais.",
            ].join(" "),
            actorId: guard.user.id,
          },
        });
      }

      return tx.sinistre.findFirst({
        where: { id: existant.id },
        include: {
          vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true } },
          parties: { orderBy: { createdAt: "asc" } },
          historique: { orderBy: { createdAt: "desc" }, take: 20 },
        },
      });
    });

    return NextResponse.json({ sinistre: resultat, delai: evaluation });
  } catch (error) {
    console.error("[sinistres] enregistrement déclaration", error);
    return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}
