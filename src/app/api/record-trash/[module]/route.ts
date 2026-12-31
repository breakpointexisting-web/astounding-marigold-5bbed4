import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { TRASH_PAGE_SIZE } from "@/lib/dossier-trash";
import { deletionConflict } from "@/lib/record-deletion";

type Context = { params: Promise<{ module: string }> };
const NOT_FOUND = { error: "Dossier introuvable." };
const NON_CACHED = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(req: NextRequest, { params }: Context) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { module } = await params;
  const rawPage = req.nextUrl.searchParams.get("page") ?? "1";
  const page = Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    return NextResponse.json({ error: "Page invalide." }, { status: 400 });
  }
  const opts = {
    orderBy: [{ deletedAt: "desc" }, { id: "asc" }] as Array<{ deletedAt: "desc" } | { id: "asc" }>,
    skip: (page - 1) * TRASH_PAGE_SIZE,
    take: TRASH_PAGE_SIZE + 1,
  };
  const where = { deletedAt: { not: null } };
  const select = { id: true, reference: true, deletedAt: true } as const;
  const items = module === "invoices"
    ? (await db.invoice.findMany({ ...opts, where, select: { id: true, number: true, deletedAt: true } }))
        .map(({ id, number, deletedAt }) => ({ id, reference: number, deletedAt }))
    : module === "infractions" ? await db.infraction.findMany({ ...opts, where, select })
      : module === "sinistres" ? await db.sinistre.findMany({ ...opts, where: { ...where, agencyId: guard.user.agency }, select })
        : null;
  if (!items) return NextResponse.json(NOT_FOUND, { status: 404 });
  return NextResponse.json({ items: items.slice(0, TRASH_PAGE_SIZE), hasMore: items.length > TRASH_PAGE_SIZE }, NON_CACHED);
}

export async function POST(req: NextRequest, { params }: Context) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { module } = await params;
  if (module !== "invoices" && module !== "infractions" && module !== "sinistres") {
    return NextResponse.json(NOT_FOUND, { status: 404 });
  }
  const body = await req.json().catch(() => null);
  const { id, action } = body ?? {};
  if (typeof id !== "string" || !/^[a-z0-9_-]{1,80}$/i.test(id) ||
      (module === "sinistres" && !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) ||
      (action !== "trash" && action !== "restore")) {
    return NextResponse.json({ error: "Action invalide." }, { status: 400 });
  }
  const trash = action === "trash";
  const where = { id, deletedAt: trash ? null : { not: null } };
  const data = { deletedAt: trash ? new Date() : null };
  try {
    // Changing only the visibility flag keeps payments, immobility, files,
    // foreign keys and number generation independent of the trash.
    const { count } = module === "invoices" ? await db.invoice.updateMany({ where, data })
      : module === "infractions" ? await db.infraction.updateMany({ where, data })
        : await db.sinistre.updateMany({ where: { ...where, agencyId: guard.user.agency }, data });
    if (!count) return NextResponse.json({ error: "Dossier introuvable dans cette liste. Actualisez la page." }, { status: 404 });
    await logAction({
      action: trash ? "delete" : "update",
      entity: module === "invoices" ? "invoice" : module === "infractions" ? "infraction" : "sinistre",
      entityId: id,
      details: trash ? "Déplacé dans la corbeille" : "Restauré depuis la corbeille",
    });
    return NextResponse.json({ success: true }, NON_CACHED);
  } catch (error) {
    const response = deletionConflict(error);
    if (response) return response;
    throw error;
  }
}
