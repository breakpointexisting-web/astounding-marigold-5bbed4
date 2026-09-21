import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { requireAdmin } from "@/lib/api-auth";
import { execSync } from "child_process";
import { readdirSync, statSync, readFileSync } from "fs";
import path from "path";

// Dossier des sauvegardes (les noms de fichiers sont validés : voir resolveBackupPath)
const BACKUP_DIR = path.join(process.cwd(), "db", "backups");

/**
 * Résout un fichier de sauvegarde en empêchant toute traversée de chemin.
 * `?download=../../.next/standalone/.env` renvoyait auparavant le contenu du
 * fichier .env (donc le mot de passe de la base). On n'accepte qu'un nom de
 * fichier simple, se terminant par .db, présent dans db/backups.
 */
function resolveBackupPath(name: string): string | null {
  if (!name) return null;
  // Rejette tout séparateur de chemin (…/… ou ..\..) et les noms cachés
  if (name !== path.basename(name)) return null;
  if (name.startsWith(".")) return null;
  if (!name.toLowerCase().endsWith(".db")) return null;

  const full = path.join(BACKUP_DIR, name);
  const relative = path.relative(BACKUP_DIR, full);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;

  return full;
}

// GET /api/backup — Liste les backups ou télécharge un backup spécifique
// (réservé aux administrateurs)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const download = searchParams.get("download");

  if (download) {
    const filePath = resolveBackupPath(download);
    if (!filePath) {
      return NextResponse.json({ error: "Nom de sauvegarde invalide" }, { status: 400 });
    }
    try {
      const fileBuffer = readFileSync(filePath);
      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${download}"`,
        },
      });
    } catch {
      return NextResponse.json({ error: "Backup introuvable" }, { status: 404 });
    }
  }
  const backupDir = BACKUP_DIR;
  try {
    const files = readdirSync(backupDir)
      .filter((f) => f.endsWith(".db"))
      .map((f) => {
        const filePath = path.join(backupDir, f);
        const stat = statSync(filePath);
        return {
          name: f,
          date: f.replace("backup_", "").replace(".db", ""),
          size: Math.round(stat.size / 1024),
          sizeLabel: `${(stat.size / 1024 / 1024).toFixed(1)} MB`,
          created: stat.mtime,
        };
      })
      .sort((a, b) => b.created.getTime() - a.created.getTime());
    return NextResponse.json({ backups: files });
  } catch {
    return NextResponse.json({ backups: [] });
  }
}

// POST /api/backup — Créer un backup manuel (réservé aux administrateurs)
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const output = execSync("bash scripts/backup-db.sh", {
      cwd: process.cwd(),
      timeout: 30000,
      encoding: "utf-8",
    });
    await logAction({ action: "backup", entity: "settings", details: "Backup DB manuel" });
    return NextResponse.json({ success: true, output: output.trim() });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors du backup" },
      { status: 500 }
    );
  }
}
