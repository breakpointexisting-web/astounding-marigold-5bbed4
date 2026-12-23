import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { parseClientTasrihProfile } from "@/lib/tasrih/client-profile";
import { canTasrihDocument } from "@/lib/tasrih/documents";
import { requireUser } from "@/lib/api-auth";
import { db } from "@/lib/db";

// GET /api/clients
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search");

  const where: any = {};
  if (search) {
    where.OR = [
      { firstName: { contains: search } },
      { lastName: { contains: search } },
      { companyName: { contains: search } },
      { cin: { contains: search } },
      { phone: { contains: search } },
      { email: { contains: search } },
    ];
    // The command palette uses display names while Prisma stores two name fields.
    // Keep the existing exact-phrase matches for company names and identifiers.
    const words = search.trim().split(/\s+/);
    if (words.length > 1 && words.length <= 12) {
      where.OR.push({ AND: words.map(word => ({
        OR: [
          { firstName: { contains: word, mode: "insensitive" } },
          { lastName: { contains: word, mode: "insensitive" } },
        ],
      })) });
    }
  }

  const clients = await db.client.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { reservations: true } } },
  });

  return NextResponse.json(clients);
}

// POST /api/clients
export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Données client invalides." }, { status: 400 });
  const tasrihProfile = parseClientTasrihProfile(body);
  if (!tasrihProfile) return NextResponse.json({ error: "Informations Tasrih invalides." }, { status: 400 });
  if (Object.keys(tasrihProfile).length) {
    const guard = await requireUser(req);
    if (!guard.ok) return guard.response;
    if (!canTasrihDocument(guard.user.role, "upload")) return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }
  const client = await db.client.create({
    data: {
      ...tasrihProfile,
      type: body.type || "individual",
      firstName: body.firstName,
      lastName: body.lastName,
      companyName: body.companyName || null,
      cin: body.cin || null,
      passportNumber: body.passportNumber || null,
      licenseNumber: body.licenseNumber || null,
      licenseIssueDate: body.licenseIssueDate ? new Date(body.licenseIssueDate) : null,
      licenseExpiryDate: body.licenseExpiryDate ? new Date(body.licenseExpiryDate) : null,
      licenseCountry: body.licenseCountry || "Maroc",
      phone: body.phone,
      email: body.email || null,
      address: body.address || null,
      city: body.city || null,
      nationality: body.nationality || "Marocaine",
      kycStatus: body.kycStatus || "pending",
      notes: body.notes || null,
    },
  });
  await logAction({ action: "create", entity: "client", entityId: client.id, entityLabel: `${client.firstName} ${client.lastName}` });
  return NextResponse.json(client, { status: 201 });
}
