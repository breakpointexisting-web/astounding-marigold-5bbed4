import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  assessTasrihCompleteness,
  canTasrihVehicle,
  countByTasrihVehicleStatus,
  portalPlate,
  resolveTasrihVehicleStatus,
  isTasrihVehicleStatus,
  type PlateLetterMapping,
} from "@/lib/tasrih/vehicles";

// Champs véhicule nécessaires à la page « Véhicules Tasrih » (contrôle de
// complétude + export). La photo (imageUrl) est omise globalement (cf. db.ts).
const VEHICLE_SELECT = {
  id: true,
  plate: true,
  brand: true,
  model: true,
  year: true,
  vin: true,
  status: true,
  plateNumber: true,
  plateLetterAr: true,
  plateWilaya: true,
  tasrihContractType: true,
  firstRegistrationDate: true,
  mutationDate: true,
  tasrihPurchaseDate: true,
  contractStart: true,
  contractEnd: true,
  tasrihVehicleStatus: true,
  tasrihRejectReason: true,
  updatedAt: true,
} as const;

// GET /api/tasrih/vehicles
// ?status=&completeness=&search=
// Renvoie : véhicules avec complétude calculée, compteurs par statut portail,
// table de conversion lettres (suggestions) et lien du portail.
// Le statut portail est SAISI MANUELLEMENT : rien n'est synchronisé.
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihVehicle(guard.user.role, "view")) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const completeness = searchParams.get("completeness");
  const search = (searchParams.get("search") || "").trim();

  const where: any = {};
  if (status && status !== "all" && isTasrihVehicleStatus(status)) {
    // « À ajouter » = NULL (véhicules existants, jamais touchés) OU valeur
    // explicite « A_AJOUTER ».
    where.tasrihVehicleStatus =
      status === "A_AJOUTER" ? { in: [null, "A_AJOUTER"] } : status;
  }
  if (search) {
    where.OR = [
      { plate: { contains: search, mode: "insensitive" } },
      { plateNumber: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { model: { contains: search, mode: "insensitive" } },
      { vin: { contains: search, mode: "insensitive" } },
    ];
  }

  const [vehicles, letterMap, settings] = await Promise.all([
    db.vehicle.findMany({
      where,
      select: VEHICLE_SELECT,
      orderBy: [{ brand: "asc" }, { model: "asc" }, { plate: "asc" }],
    }),
    // Table de conversion (VIDE par défaut). Si la table n'existe pas encore
    // (migration non appliquée), on retombe sur aucune suggestion.
    (db as any).tasrihPlateLetterMap
      .findMany({ orderBy: { latinLetter: "asc" } })
      .catch(() => []),
    getTasrihSettings(),
  ]);

  // Complétude calculée avec la même fonction pure que l'export.
  const items = (vehicles as any[]).map((v) => {
    const completenessInfo = assessTasrihCompleteness(v);
    return {
      ...v,
      tasrihVehicleStatus: resolveTasrihVehicleStatus(v.tasrihVehicleStatus),
      portalPlate: portalPlate(v, v.plate),
      completeness: completenessInfo,
    };
  });

  const filtered =
    completeness === "complete"
      ? items.filter((v) => v.completeness.complete)
      : completeness === "incomplete"
        ? items.filter((v) => !v.completeness.complete)
        : items;

  return NextResponse.json({
    items: filtered,
    counts: {
      byStatus: countByTasrihVehicleStatus(items),
      complete: items.filter((v) => v.completeness.complete).length,
      incomplete: items.filter((v) => !v.completeness.complete).length,
    },
    letterMap: letterMap as PlateLetterMapping[],
    settings,
    canEdit: canTasrihVehicle(guard.user.role, "edit"),
    canExport: canTasrihVehicle(guard.user.role, "export"),
  });
}
