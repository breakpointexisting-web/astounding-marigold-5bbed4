import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canModify } from "@/lib/permissions";
import { logAction } from "@/lib/audit";
import { normaliserCreationSinistre, STATUT_INITIAL } from "@/lib/sinistres/creation";
import { calculerDateLimiteDeclaration } from "@/lib/sinistres/delais";

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const statut = req.nextUrl.searchParams.get("statut");
  const vehicleId = req.nextUrl.searchParams.get("vehicleId");
  const assureurId = req.nextUrl.searchParams.get("assureurId");
  const du = req.nextUrl.searchParams.get("du");
  const au = req.nextUrl.searchParams.get("au");

  const records = await db.sinistre.findMany({
    where: {
      agencyId: guard.user.agency, deletedAt: null,
      ...(statut && statut !== "all" ? { statut } : {}),
      ...(vehicleId && vehicleId !== "all" ? { vehicleId } : {}),
      ...(assureurId && assureurId !== "all" ? { assureurId } : {}),
      ...(du || au ? { dateHeure: { ...(du ? { gte: new Date(`${du}T00:00:00`) } : {}), ...(au ? { lte: new Date(`${au}T23:59:59.999`) } : {}) } } : {}),
      ...(q ? { OR: [
        { reference: { contains: q, mode: "insensitive" } },
        { ville: { contains: q, mode: "insensitive" } },
        { numeroDossierAssureur: { contains: q, mode: "insensitive" } },
        { conducteurNom: { contains: q, mode: "insensitive" } },
        { vehicle: { plate: { contains: q, mode: "insensitive" } } },
      ] } : {}),
    },
    include: {
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      assureur: { select: { id: true, nom: true, nomAr: true } },
      client: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { documents: true, parties: true } },
    },
    orderBy: { dateHeure: "desc" },
  });
  return NextResponse.json(records);
}

// =============================================================================
// POST /api/sinistres — Création d'un dossier (phase 1 : saisie de l'événement).
//
// Quatre champs obligatoires seulement (véhicule, date/heure, type, ville) :
// tout le reste — tiers, pièces, déclaration — se complète ensuite depuis le
// dossier. La validation/normalisation vit dans src/lib/sinistres/creation.ts
// (module pur, testé) ; la RÉFÉRENCE est générée par la base
// (`next_sinistre_reference()`), jamais par l'application.
//
// La DATE LIMITE de déclaration n'est pas stockée : elle figure seulement
// dans le commentaire d'historique pour mémoire, et se recalcule partout
// depuis `dateHeure` + `type` (src/lib/sinistres/delais.ts).
// =============================================================================
export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canModify(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const normalisation = normaliserCreationSinistre(body);
  if (!normalisation.ok) {
    return NextResponse.json({ error: normalisation.erreur }, { status: 400 });
  }
  const d = normalisation.donnees;

  // Le véhicule doit exister : la relation est en onDelete: Restrict.
  const vehicle = await db.vehicle.findUnique({
    where: { id: d.vehicleId },
    select: { id: true, plate: true, brand: true, model: true },
  });
  if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });

  // L'assureur, lui, est propre à l'agence.
  let assureurNom: string | null = null;
  if (d.assureurId) {
    const assureur = await db.assureur.findFirst({
      where: { id: d.assureurId, agencyId: guard.user.agency },
      select: { id: true, nom: true },
    });
    if (!assureur) return NextResponse.json({ error: "Assureur introuvable." }, { status: 404 });
    assureurNom = assureur.nom;
  }

  const dateLimite = calculerDateLimiteDeclaration(d.dateHeure, d.type);

  try {
    const created = await db.$transaction(async (tx: any) => {
      const sinistre = await tx.sinistre.create({
        data: {
          agencyId: guard.user.agency,
          vehicleId: d.vehicleId,
          reservationId: d.reservationId,
          clientId: d.clientId,
          conducteurNom: d.conducteurNom,
          conducteurCin: d.conducteurCin,
          dateHeure: d.dateHeure,
          ville: d.ville,
          adresse: d.adresse,
          type: d.type,
          responsabilite: d.responsabilite,
          blesses: d.blesses,
          pvPolice: d.pvPolice,
          pvNumero: d.pvNumero,
          pvAutorite: d.pvAutorite,
          constatAmiable: d.constatAmiable,
          description: d.description,
          assureurId: d.assureurId,
          numeroPolice: d.numeroPolice,
          numeroDossierAssureur: d.numeroDossierAssureur,
          franchise: d.franchise,
          montantEstime: d.montantEstime,
          montantChargeClient: d.montantChargeClient,
          statut: STATUT_INITIAL,
          createdBy: guard.user.id,
        },
      });
      await tx.sinistreHistorique.create({
        data: {
          agencyId: guard.user.agency,
          sinistreId: sinistre.id,
          statut: STATUT_INITIAL,
          action: "creation_dossier",
          commentaire: [
            `Dossier créé — ${vehicle.brand} ${vehicle.model} (${vehicle.plate}), ${d.ville}.`,
            assureurNom ? `Assureur : ${assureurNom}.` : null,
            `Échéance de déclaration calculée : ${dateLimite.toISOString().slice(0, 10)}.`,
          ]
            .filter(Boolean)
            .join(" "),
          actorId: guard.user.id,
        },
      });
      return sinistre;
    });

    await logAction({
      action: "create",
      entity: "sinistre",
      entityId: created.id,
      entityLabel: `${created.reference} · ${vehicle.plate}`,
      details: `Sinistre créé (${d.type}, ${d.ville}, ${d.dateHeure.toISOString().slice(0, 10)}).`,
    });

    // Réponse au format de la liste : la vue peut insérer la carte sans reGET.
    const complet = await db.sinistre.findUnique({
      where: { id: created.id },
      include: {
        vehicle: { select: { id: true, plate: true, brand: true, model: true } },
        assureur: { select: { id: true, nom: true, nomAr: true } },
        client: { select: { id: true, firstName: true, lastName: true } },
        _count: { select: { documents: true, parties: true } },
      },
    });
    return NextResponse.json(complet, { status: 201 });
  } catch (e) {
    console.error("POST /api/sinistres:", e);
    return NextResponse.json(
      { error: "La création du sinistre a échoué. Veuillez réessayer." },
      { status: 500 }
    );
  }
}
