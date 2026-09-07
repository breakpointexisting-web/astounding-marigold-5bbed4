import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/clients/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const client = await db.client.findUnique({
    where: { id },
    include: {
      reservations: {
        orderBy: { startDate: "desc" },
        take: 20,
        include: { vehicle: { include: { category: true } } },
      },
    },
  });
  if (!client) {
    return NextResponse.json({ error: "Client introuvable" }, { status: 404 });
  }
  return NextResponse.json(client);
}

// PUT /api/clients/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  const client = await db.client.update({
    where: { id },
    data: {
      ...(body.type && { type: body.type }),
      ...(body.firstName && { firstName: body.firstName }),
      ...(body.lastName && { lastName: body.lastName }),
      ...(body.companyName !== undefined && { companyName: body.companyName || null }),
      ...(body.cin !== undefined && { cin: body.cin || null }),
      ...(body.passportNumber !== undefined && { passportNumber: body.passportNumber || null }),
      ...(body.licenseNumber !== undefined && { licenseNumber: body.licenseNumber || null }),
      ...(body.licenseIssueDate !== undefined && {
        licenseIssueDate: body.licenseIssueDate ? new Date(body.licenseIssueDate) : null,
      }),
      ...(body.licenseExpiryDate !== undefined && {
        licenseExpiryDate: body.licenseExpiryDate ? new Date(body.licenseExpiryDate) : null,
      }),
      ...(body.licenseCountry !== undefined && { licenseCountry: body.licenseCountry || "Maroc" }),
      ...(body.phone && { phone: body.phone }),
      ...(body.email !== undefined && { email: body.email || null }),
      ...(body.address !== undefined && { address: body.address || null }),
      ...(body.city !== undefined && { city: body.city || null }),
      ...(body.nationality !== undefined && { nationality: body.nationality || null }),
      ...(body.kycStatus && { kycStatus: body.kycStatus }),
      ...(body.notes !== undefined && { notes: body.notes || null }),
    },
  });
  return NextResponse.json(client);
}

// DELETE /api/clients/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Vérifier qu'il n'y a pas de réservations actives
  const activeCount = await db.reservation.count({
    where: { clientId: id, status: { in: ["pending", "confirmed", "active"] } },
  });
  if (activeCount > 0) {
    return NextResponse.json(
      { error: "Impossible de supprimer : réservations actives liées" },
      { status: 409 }
    );
  }
  await db.client.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
