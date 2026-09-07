import { NextResponse } from "next/server";
import { logAction } from "@/lib/audit";

// POST /api/auth/logout — Déconnexion
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete("atlas-session");
  return res;
}
