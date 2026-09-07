import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { execSync } from "child_process";
import { readdirSync, statSync, readFileSync } from "fs";
import path from "path";

// GET /api/backup — Liste les backups ou télécharge un backup spécifique
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const download = searchParams.get("download");

  if (download) {
    const filePath = path.join(process.cwd(), "db", "backups", download);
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
  const backupDir = path.join(process.cwd(), "db", "backups");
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

// POST /api/backup — Créer un backup manuel
export async function POST() {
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
