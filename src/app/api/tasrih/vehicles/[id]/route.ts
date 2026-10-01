import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  assessTasrihCompleteness,
  canTasrihVehicle,
  isArabicPlateLetter,
  isTasrihContractType,
  isTasrihVehicleStatus,
  requiresVehicleRejectReason,
  resolveTasrihVehicleStatus,
  TASRIH_VEHICLE_STATUS_LABELS,
  TASRIH_VEHICLE_UNSYNCED_NOTICE,
  type TasrihVehicleStatus,
} from "@/lib/tasrih/vehicles";

// PATCH /api/tasrih/vehicles/[id]
// Mise à jour des champs Tasrih-Saeq d'un véhicule : plaque au format
// portail (numéro, lettre arabe, préfecture), contrat, dates, statut portail
// SAISI MANUELLEMENT (jamais synchronisé) et motif de rejet.
//
// Corps : chaque champ présent est appliqué ; "" ou null remet à zéro ;
// un champ absent reste inchangé (même convention que PUT /api/vehicles).
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihVehicle(guard.user.role, "edit")) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const existing = await db.vehicle.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
  }

  // ---- Statut portail (saisi manuellement) --------------------------------
  let statusError: string | null = null;
  const nextStatusRaw = body?.tasrihVehicleStatus;
  let statusChanged = false;
  let statusUpdate: Partial<{ tasrihVehicleStatus: string | null }> = {};
  if (nextStatusRaw !== undefined) {
    const next =
      nextStatusRaw === null || nextStatusRaw === "" ? null : String(nextStatusRaw);
    if (next !== null && !isTasrihVehicleStatus(next)) {
      statusError = "Statut portail inconnu.";
    } else {
      statusChanged = resolveTasrihVehicleStatus(next) !== resolveTasrihVehicleStatus(existing.tasrihVehicleStatus);
      statusUpdate = { tasrihVehicleStatus: next };
    }
  }

  // ---- Motif de rejet ------------------------------------------------------
  const nextReasonRaw = body?.tasrihRejectReason;
  const nextReason =
    nextReasonRaw === undefined
      ? existing.tasrihRejectReason
      : nextReasonRaw === null || nextReasonRaw === ""
        ? null
        : String(nextReasonRaw).trim();

  // Statut cible effectif (à défaut : statut existant) — le motif est
  // OBLIGATOIRE pour « Rejeté ».
  const effectiveStatus = statusUpdate.tasrihVehicleStatus !== undefined
    ? resolveTasrihVehicleStatus(statusUpdate.tasrihVehicleStatus)
    : resolveTasrihVehicleStatus(existing.tasrihVehicleStatus);
  if (!statusError && requiresVehicleRejectReason(effectiveStatus) && !nextReason) {
    statusError = "Le motif de rejet est obligatoire.";
  }

  // ---- Champs données ------------------------------------------------------
  const dateFields = [
    "firstRegistrationDate",
    "mutationDate",
    "tasrihPurchaseDate",
    "contractStart",
    "contractEnd",
  ] as const;

  const data: any = { ...statusUpdate };
  const changed: string[] = [];
  if (statusError === null) {
    if (body?.tasrihContractType !== undefined) {
      const value =
        body.tasrihContractType === null || body.tasrihContractType === ""
          ? null
          : String(body.tasrihContractType);
      if (value !== null && !isTasrihContractType(value)) {
        return NextResponse.json(
          { error: "Type de contrat invalide (achat ou location)." },
          { status: 400 }
        );
      }
      if (value !== existing.tasrihContractType) changed.push("type de contrat");
      data.tasrihContractType = value;
    }

    for (const field of dateFields) {
      if (body?.[field] !== undefined) {
        const raw = body[field];
        const value = raw === null || raw === "" ? null : new Date(raw);
        if (value && Number.isNaN(value.getTime())) {
          return NextResponse.json(
            { error: `Date invalide pour le champ ${field}.` },
            { status: 400 }
          );
        }
        if (
          (value ? value.toISOString() : null) !==
          (existing[field] ? (existing[field] as Date).toISOString() : null)
        ) {
          changed.push(field);
        }
        data[field] = value;
      }
    }

    for (const field of ["plateNumber", "plateWilaya"] as const) {
      if (body?.[field] !== undefined) {
        const value =
          body[field] === null || body[field] === "" ? null : String(body[field]).trim();
        if (value !== existing[field]) changed.push(field);
        data[field] = value;
      }
    }

    if (body?.plateLetterAr !== undefined) {
      const value =
        body.plateLetterAr === null || body.plateLetterAr === ""
          ? null
          : String(body.plateLetterAr).trim();
      if (value !== null && !isArabicPlateLetter(value)) {
        return NextResponse.json(
          {
            error:
              "Lettre arabe invalide : choisir une seule lettre de l'alphabet arabe dans la liste (lecture sur la carte grise).",
          },
          { status: 400 }
        );
      }
      if (value !== existing.plateLetterAr) changed.push("lettre arabe");
      data.plateLetterAr = value;
    }

    if (nextReasonRaw !== undefined) {
      // Même convention que la phase 1 : le motif est conservé tel quel
      // (historique), il est OBLIGATOIRE tant que le statut est « Rejeté ».
      data.tasrihRejectReason = nextReason;
      if (nextReason !== existing.tasrihRejectReason) changed.push("motif de rejet");
    }
  }

  if (statusError) {
    return NextResponse.json({ error: statusError }, { status: 400 });
  }

  const updated = await db.vehicle.update({
    where: { id },
    data,
  });

  const entityLabel = `${updated.brand} ${updated.model} · ${updated.plate}`;

  // Journal d'audit : historique des changements de statut portail (saisi
  // manuellement) et des modifications de champs. Aucun numéro de pièce
  // d'identité ni donnée personnelle : uniquement le véhicule et ses champs.
  if (statusChanged) {
    const from = resolveTasrihVehicleStatus(existing.tasrihVehicleStatus);
    const to = resolveTasrihVehicleStatus(updated.tasrihVehicleStatus);
    await logAction({
      action: "status_change",
      entity: "vehicle",
      entityId: id,
      entityLabel,
      details: `Tasrih-Saeq : ${TASRIH_VEHICLE_STATUS_LABELS[from as TasrihVehicleStatus]} → ${TASRIH_VEHICLE_STATUS_LABELS[to as TasrihVehicleStatus]}${updated.tasrihRejectReason ? ` (motif : ${updated.tasrihRejectReason})` : ""} — ${TASRIH_VEHICLE_UNSYNCED_NOTICE}.`,
    });
  }
  if (changed.length > 0) {
    await logAction({
      action: "update",
      entity: "vehicle",
      entityId: id,
      entityLabel,
      details: `Champs Tasrih-Saeq mis à jour : ${changed.join(", ")}.`,
    });
  }

  return NextResponse.json({
    vehicle: {
      id: updated.id,
      plateNumber: updated.plateNumber,
      plateLetterAr: updated.plateLetterAr,
      plateWilaya: updated.plateWilaya,
      tasrihContractType: updated.tasrihContractType,
      firstRegistrationDate: updated.firstRegistrationDate,
      mutationDate: updated.mutationDate,
      tasrihPurchaseDate: updated.tasrihPurchaseDate,
      contractStart: updated.contractStart,
      contractEnd: updated.contractEnd,
      tasrihVehicleStatus: resolveTasrihVehicleStatus(updated.tasrihVehicleStatus),
      tasrihRejectReason: updated.tasrihRejectReason,
      completeness: assessTasrihCompleteness(updated),
    },
  });
}
