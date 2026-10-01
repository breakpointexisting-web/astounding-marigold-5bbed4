import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireAdmin } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";

// =============================================================================
// /api/tasrih/document-settings — paramètres documents du module Tasrih
// (Phase 3). Réservé à l'ADMINISTRATEUR (onglet Paramètres → Tasrih-Saeq).
//
//  - documentRetentionDays : NULL par défaut — AUCUNE durée légale de
//    conservation n'est inventée. L'agence la configure si elle le souhaite.
//  - maxFileMb   : taille max d'un fichier téléversé (10 par défaut).
//  - maxBundleMb : taille max du dossier PDF unique (2 Mo — guide NARSA).
// =============================================================================

function parseRetention(value: unknown): number | null | { error: string } {
  if (value === null || value === "" || value === undefined) return null; // vide = aucune durée
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 36500) {
    return { error: "Durée de conservation invalide (nombre entiers de jours, ou vide pour aucune durée)." };
  }
  return n;
}

function parseMb(value: unknown, min: number, max: number, label: string): number | { error: string } {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    return { error: `${label} invalide (entier entre ${min} et ${max} Mo).` };
  }
  return n;
}

export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const settings = await getTasrihSettings();
  return NextResponse.json(
    {
      documentRetentionDays: settings.documentRetentionDays,
      maxFileMb: settings.maxFileMb,
      maxBundleMb: settings.maxBundleMb,
      preDeclarationDocNote: settings.preDeclarationDocNote,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const retention = parseRetention(body?.documentRetentionDays);
  if (typeof retention === "object" && retention !== null && "error" in retention) {
    return NextResponse.json({ error: retention.error }, { status: 400 });
  }
  const maxFileMb = parseMb(body?.maxFileMb, 1, 50, "Taille maximale d'un fichier");
  if (typeof maxFileMb === "object") {
    return NextResponse.json({ error: (maxFileMb as { error: string }).error }, { status: 400 });
  }
  const maxBundleMb = parseMb(body?.maxBundleMb, 1, 10, "Taille maximale du dossier PDF unique");
  const preDeclarationDocNote = body?.preDeclarationDocNote == null || body.preDeclarationDocNote === "" ? null : String(body.preDeclarationDocNote).trim().slice(0, 500);
  if (typeof maxBundleMb === "object") {
    return NextResponse.json({ error: (maxBundleMb as { error: string }).error }, { status: 400 });
  }

  try {
    // Ligne singleton (créée par la migration de phase 1 ; upsert de repli).
    await (db as any).tasrihSettings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", documentRetentionDays: retention, maxFileMb, maxBundleMb, preDeclarationDocNote },
      update: { documentRetentionDays: retention, maxFileMb, maxBundleMb, preDeclarationDocNote },
    });
  } catch (e) {
    console.error("[tasrih-document-settings] :", e);
    return NextResponse.json(
      { error: "Enregistrement impossible (table TasrihSettings absente ? Appliquez d'abord la migration de phase 3)." },
      { status: 500 }
    );
  }

  const changed: string[] = [
    `conservation = ${retention === null ? "aucune durée (NULL)" : `${retention} j`}`,
    `fichier max = ${maxFileMb} Mo`,
    `dossier unique max = ${maxBundleMb} Mo`,
  ];
  await logAction({
    action: "update",
    entity: "settings",
    details: `Paramètres documents Tasrih-Saeq : ${changed.join(" · ")}`,
  });

  return NextResponse.json(
    { documentRetentionDays: retention, maxFileMb, maxBundleMb, preDeclarationDocNote },
    { headers: { "Cache-Control": "no-store" } }
  );
}
