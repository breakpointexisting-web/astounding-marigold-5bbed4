import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  canTasrihVehicle,
  isArabicPlateLetter,
  type PlateLetterMapping,
} from "@/lib/tasrih/vehicles";

// GET /api/tasrih/letter-map
// Table de conversion latin → arabe des lettres de plaque (suggestion non
// bloquante). VIDE par défaut : aucune correspondance n'est fournie.
// Accessible en lecture à tous les rôles qui voient le module Tasrih
// (utilisée pour les suggestions du formulaire véhicule). Renvoie aussi le
// lien du portail (centralisé dans TasrihSettings) pour l'affichage.
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihVehicle(guard.user.role, "view")) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const settings = await getTasrihSettings();
  try {
    const items = await (db as any).tasrihPlateLetterMap.findMany({
      orderBy: { latinLetter: "asc" },
    });
    return NextResponse.json({ items, settings });
  } catch {
    // Table absente (migration non appliquée) : aucune suggestion, l'UI
    // signale simplement que la lettre doit être lue sur la carte grise.
    return NextResponse.json({ items: [], settings });
  }
}

// PUT /api/tasrih/letter-map — remplace l'ensemble des correspondances.
// body { items: [{ latinLetter, arabicLetter }] }
// Réservé à l'administrateur (modifiable dans Paramètres → Tasrih-Saeq).
// La table ne sert QUE de suggestion : toute lettre non reconnue est
// signalée dans l'UI, et la lettre arabe doit être confirmée sur la carte
// grise. Aucune correspondance n'est imposée par l'application.
export async function PUT(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihVehicle(guard.user.role, "manageLetters")) {
    return NextResponse.json(
      { error: "Seul un administrateur peut modifier cette table." },
      { status: 403 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const rawItems: unknown[] = Array.isArray(body?.items) ? body.items : [];
  const seen = new Set<string>();
  const items: PlateLetterMapping[] = [];
  for (const raw of rawItems) {
    const item = raw as Record<string, unknown>;
    const latin = String(item?.latinLetter ?? "").trim().toUpperCase();
    const arabic = String(item?.arabicLetter ?? "").trim();
    if (!latin || !arabic) {
      return NextResponse.json(
        { error: "Chaque ligne doit contenir une lettre latine et une lettre arabe." },
        { status: 400 }
      );
    }
    if (!/^[A-Z]$/.test(latin)) {
      return NextResponse.json(
        { error: `Lettre latine invalide : « ${latin} » (une seule lettre A–Z).` },
        { status: 400 }
      );
    }
    if (!isArabicPlateLetter(arabic)) {
      return NextResponse.json(
        {
          error: `Lettre arabe invalide : « ${arabic} » (une seule lettre de l'alphabet arabe).`,
        },
        { status: 400 }
      );
    }
    if (seen.has(latin)) {
      return NextResponse.json(
        { error: `Lettre latine « ${latin} » renseignée deux fois.` },
        { status: 400 }
      );
    }
    seen.add(latin);
    items.push({ latinLetter: latin, arabicLetter: arabic });
  }

  // Remplacement complet en une transaction (table petite, saisie via
  // l'UI Paramètres) : jamais d'état intermédiaire visible.
  await db.$transaction(async (tx) => {
    await (tx as any).tasrihPlateLetterMap.deleteMany({});
    for (const item of items) {
      await (tx as any).tasrihPlateLetterMap.create({ data: item });
    }
  });

  await logAction({
    action: "update",
    entity: "settings",
    details: `Table de conversion lettres de plaque (latin → arabe) : ${items.length} correspondance(s) enregistrée(s). Suggestions non bloquantes uniquement.`,
  });

  const saved = await (db as any).tasrihPlateLetterMap.findMany({
    orderBy: { latinLetter: "asc" },
  });
  return NextResponse.json({ items: saved });
}
