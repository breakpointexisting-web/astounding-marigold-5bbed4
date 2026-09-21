import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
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
  const client = await db.client.create({
    data: {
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
