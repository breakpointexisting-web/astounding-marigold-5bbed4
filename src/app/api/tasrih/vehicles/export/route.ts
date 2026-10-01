import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { buildXlsx } from "@/lib/xlsx";
import {
  assessTasrihCompleteness,
  buildTasrihExportRow,
  canTasrihVehicle,
  TASRIH_EXPORT_COLUMNS,
  TASRIH_FIELD_LABELS,
  type TasrihCompletenessField,
} from "@/lib/tasrih/vehicles";

// POST /api/tasrih/vehicles/export
// body { vehicleIds: string[] }
//
// Génère le fichier Excel (.xlsx) au MODÈLE FIXE du portail (mêmes colonnes,
// même ordre, « normale », dates JJ/MM/AAAA, contrat en minuscules) pour les
// véhicules sélectionnés. Le fichier est construit EN MÉMOIRE côté serveur et
// renvoyé directement : rien n'est écrit sur disque, aucune donnée sensible
// n'est stockée. Chaque véhicule est revalidé (complétude) : les véhicules
// incomplets sont exclus et signalés dans la réponse JSON `report`.
//
// L'IMPORT sur le portail reste 100% manuel (aucune API, aucun scraping) :
// l'utilisateur télécharge le fichier puis l'importe lui-même.
export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihVehicle(guard.user.role, "export")) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const ids: string[] = Array.isArray(body?.vehicleIds)
    ? body.vehicleIds.map((v: unknown) => String(v)).filter(Boolean)
    : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "Aucun véhicule sélectionné." }, { status: 400 });
  }

  const vehicles = await db.vehicle.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      plate: true,
      brand: true,
      model: true,
      vin: true,
      plateNumber: true,
      plateLetterAr: true,
      plateWilaya: true,
      tasrihContractType: true,
      tasrihPurchaseDate: true,
      contractStart: true,
      contractEnd: true,
    },
    orderBy: [{ brand: "asc" }, { model: "asc" }, { plate: "asc" }],
  });

  const exportable: typeof vehicles = [];
  const excluded: { id: string; plate: string; reasons: string[] }[] = [];
  for (const vehicle of vehicles) {
    const info = assessTasrihCompleteness(vehicle);
    if (info.complete) {
      exportable.push(vehicle);
    } else {
      excluded.push({
        id: vehicle.id,
        plate: vehicle.plate,
        reasons: [...info.missing, ...info.invalid].map(
          (f) => TASRIH_FIELD_LABELS[f as TasrihCompletenessField]
        ),
      });
    }
  }

  if (exportable.length === 0) {
    return NextResponse.json(
      {
        error: "Aucun véhicule exportable : tous les véhicules sélectionnés ont des champs manquants ou invalides.",
        report: { exportable: [], excluded },
      },
      { status: 400 }
    );
  }

  // Première ligne : en-têtes exacts du modèle du portail, même ordre.
  const rows: string[][] = [
    [...TASRIH_EXPORT_COLUMNS],
    ...exportable.map((v) => buildTasrihExportRow(v)),
  ];

  const file = buildXlsx([{ name: "Vehicules", rows }]);
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");

  // Audit : uniquement les décomptes et le véhicule (aucune donnée
  // personnelle, aucun numéro de pièce d'identité).
  await logAction({
    action: "export",
    entity: "vehicle",
    details: `Export Excel Tasrih-Saeq : ${exportable.length} véhicule(s) exporté(s), ${excluded.length} exclu(s) (champs manquants ou invalides). Import manuel sur le portail.`,
  });

  return new NextResponse(file as unknown as BodyInit, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="tasrih-saeq-vehicules-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
      "X-Tasrih-Exported": String(exportable.length),
      "X-Tasrih-Excluded": String(excluded.length),
    },
  });
}
