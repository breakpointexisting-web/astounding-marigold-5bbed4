import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canInfraction, canTransition, TASRIH_STATUS_LABELS } from "@/lib/infractions";
import { getTasrihProvider } from "@/lib/tasrih";

async function loadInfraction(id: string) {
  return db.infraction.findUnique({
    where: { id },
    include: {
      vehicle: { select: { id: true, brand: true, model: true, plate: true, year: true } },
      driverClient: {
        select: {
          id: true,
          type: true,
          firstName: true,
          lastName: true,
          companyName: true,
          cin: true,
          licenseNumber: true,
          licenseExpiryDate: true,
        },
      },
      tasrihDeclaration: true,
    },
  });
}

// POST /api/infractions/[id]/tasrih — Actions du workflow Tasrih (semi-manuel).
//
// body { action: "prepare" | "declare" | "exempt" | "cancel", … }
//
// Règles métier :
// - « prepare » regroupe les données (véhicule, plaque, conducteur, CIN,
//   permis, dates) — ne déclare JAMAIS.
// - « declare » est la confirmation HUMAINe de la déclaration faite sur le
//   portail officiel : référence, date, notes, preuve → statut DECLARED.
// - « exempt » : dérogation / non-requise (NOT_REQUIRED).
// - « cancel » : annulation de la déclaration.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const action = body?.action;
  const infraction = await loadInfraction(id);
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }
  const tasrih = infraction.tasrihDeclaration;

  // ------------------------- Préparer les données --------------------------
  if (action === "prepare") {
    if (!canInfraction(guard.user.role, "prepareTasrih")) {
      return NextResponse.json({ error: "Vous n'êtes pas autorisé à préparer la déclaration." }, { status: 403 });
    }
    if (!infraction.driverClient) {
      return NextResponse.json(
        { error: "Identifiez d'abord le conducteur : les données de déclaration sont incomplètes sans lui." },
        { status: 400 }
      );
    }
    if (tasrih && tasrih.status === "DECLARED") {
      return NextResponse.json({ error: "La déclaration est déjà effectuée." }, { status: 400 });
    }

    const driver = infraction.driverClient;
    const provider = getTasrihProvider();
    const prepared = await provider.prepare({
      infractionReference: infraction.reference,
      offenseDate: infraction.offenseDate,
      vehicle: {
        brand: infraction.vehicle.brand,
        model: infraction.vehicle.model,
        year: infraction.vehicle.year,
        plate: infraction.vehicle.plate,
      },
      driver: {
        fullName:
          driver.type === "company"
            ? driver.companyName || ""
            : `${driver.firstName || ""} ${driver.lastName || ""}`.trim(),
        cin: driver.cin,
        licenseNumber: driver.licenseNumber,
        licenseExpiryDate: driver.licenseExpiryDate,
      },
    });

    const data = {
      status: "PREPARED" as const,
      preparedAt: new Date(),
      preparedData: JSON.stringify(prepared),
    };
    const declaration = tasrih
      ? await db.tasrihDeclaration.update({ where: { id: tasrih.id }, data })
      : await db.tasrihDeclaration.create({ data: { ...data, infractionId: id } });

    // Le dossier passe en « Déclaration Tasrih en attente » si c'est cohérent.
    if (canTransition(infraction.status, "TASRIH_PENDING")) {
      await db.infraction.update({ where: { id }, data: { status: "TASRIH_PENDING" } });
    }

    await logAction({
      action: "update",
      entity: "infraction",
      entityId: id,
      entityLabel: infraction.reference,
      details: `Tasrih Saeq : données préparées (canal « ${provider.name} ») — la déclaration reste à effectuer sur le portail officiel`,
    });

    return NextResponse.json({ declaration, prepared });
  }

  // ------------------- Déclaration effectuée (confirmée) -------------------
  if (action === "declare") {
    if (!canInfraction(guard.user.role, "declareTasrih")) {
      return NextResponse.json({ error: "Vous n'êtes pas autorisé à confirmer la déclaration." }, { status: 403 });
    }
    if (!tasrih) {
      return NextResponse.json(
        { error: "Préparez d'abord les données de déclaration." },
        { status: 400 }
      );
    }
    if (tasrih.status === "DECLARED") {
      return NextResponse.json({ error: "La déclaration est déjà effectuée." }, { status: 400 });
    }

    const declaredAt = body.declaredAt ? new Date(body.declaredAt) : new Date();
    if (Number.isNaN(declaredAt.getTime())) {
      return NextResponse.json({ error: "Date de déclaration invalide." }, { status: 400 });
    }
    if (body.proofDocumentId) {
      const proof = await db.infractionDocument.findFirst({
        where: { id: body.proofDocumentId, infractionId: id },
        select: { id: true },
      });
      if (!proof) {
        return NextResponse.json({ error: "Document justificatif introuvable." }, { status: 404 });
      }
    }

    // Le provider (manuel aujourd'hui, API NARSA éventuellement demain)
    // valide la cohérence de la déclaration.
    const provider = getTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: infraction.reference,
      reference: body.reference || null,
      declaredAt,
      notes: body.notes || null,
    });
    if (!result.ok) {
      await db.tasrihDeclaration.update({
        where: { id: tasrih.id },
        data: { status: "FAILED", notes: body.notes || result.error },
      });
      await logAction({
        action: "status_change",
        entity: "infraction",
        entityId: id,
        entityLabel: infraction.reference,
        details: `Tasrih Saeq : échec de la prise en compte de la déclaration — ${result.error}`,
      });
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    await db.tasrihDeclaration.update({
      where: { id: tasrih.id },
      data: {
        status: "DECLARED",
        declaredAt,
        reference: body.reference || null,
        notes: body.notes || null,
        proofDocumentId: body.proofDocumentId || null,
        declaredById: guard.user.id,
      },
    });

    // Le dossier « Conducteur déclaré » si la transition est cohérente
    // (jamais de régression de statut).
    let infractionStatus = infraction.status;
    if (canTransition(infraction.status, "TASRIH_DECLARED")) {
      infractionStatus = "TASRIH_DECLARED";
      await db.infraction.update({ where: { id }, data: { status: infractionStatus } });
    }

    await logAction({
      action: "status_change",
      entity: "infraction",
      entityId: id,
      entityLabel: infraction.reference,
      details: `Tasrih Saeq : déclaration confirmée${body.reference ? ` (réf. ${body.reference})` : ""} — ${
        TASRIH_STATUS_LABELS.DECLARED
      }`,
    });

    return NextResponse.json({
      declaration: await db.tasrihDeclaration.findUnique({ where: { infractionId: id } }),
      infractionStatus,
    });
  }

  // ------------------------------ Non requise ------------------------------
  if (action === "exempt") {
    if (!canInfraction(guard.user.role, "prepareTasrih")) {
      return NextResponse.json({ error: "Vous n'êtes pas autorisé à marquer la déclaration." }, { status: 403 });
    }
    const data = {
      status: "NOT_REQUIRED" as const,
      notes: body.reason || null,
    };
    const declaration = tasrih
      ? await db.tasrihDeclaration.update({ where: { id: tasrih.id }, data })
      : await db.tasrihDeclaration.create({ data: { ...data, infractionId: id } });
    await logAction({
      action: "status_change",
      entity: "infraction",
      entityId: id,
      entityLabel: infraction.reference,
      details: `Tasrih Saeq : non requise${body.reason ? ` — ${body.reason}` : ""}`,
    });
    return NextResponse.json({ declaration });
  }

  // ------------------------------- Annuler ---------------------------------
  if (action === "cancel") {
    if (!canInfraction(guard.user.role, "prepareTasrih")) {
      return NextResponse.json({ error: "Vous n'êtes pas autorisé à annuler la déclaration." }, { status: 403 });
    }
    if (!tasrih || tasrih.status === "DECLARED") {
      return NextResponse.json({ error: "Aucune déclaration à annuler (déjà déclarée ?)." }, { status: 400 });
    }
    const declaration = await db.tasrihDeclaration.update({
      where: { id: tasrih.id },
      data: { status: "CANCELLED", notes: body.reason || null },
    });
    await logAction({
      action: "status_change",
      entity: "infraction",
      entityId: id,
      entityLabel: infraction.reference,
      details: `Tasrih Saeq : déclaration annulée${body.reason ? ` — ${body.reason}` : ""}`,
    });
    return NextResponse.json({ declaration });
  }

  return NextResponse.json(
    { error: "Action inconnue (attendu : prepare | declare | exempt | cancel)." },
    { status: 400 }
  );
}
