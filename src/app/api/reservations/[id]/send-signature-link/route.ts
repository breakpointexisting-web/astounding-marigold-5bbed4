import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

// POST /api/reservations/[id]/send-signature-link
// Proxifie l'envoi du lien de signature vers le site public
// (POST /api/public/signature/send) avec la référence + le secret.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const reservation = await db.reservation.findUnique({
    where: { id },
    include: { client: true },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  const clientEmail = reservation.client?.email;
  if (!clientEmail) {
    return NextResponse.json(
      { error: "Ce client n'a pas d'adresse email enregistrée. Ajoutez un email au client avant d'envoyer le lien." },
      { status: 400 }
    );
  }

  const publicSiteUrl = process.env.SITE_PUBLIC_URL;
  if (!publicSiteUrl) {
    return NextResponse.json(
      { error: "SITE_PUBLIC_URL non défini — impossible de joindre le site public." },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(`${publicSiteUrl}/api/public/signature/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference: reservation.reference,
        // Secret partagé entre l'app de gestion et le site public
        secret: process.env.SIGNATURE_SEND_SECRET,
      }),
    });

    const data = await res.json();
    if (res.ok && data.ok) {
      await logAction({
        action: "notification",
        entity: "reservation",
        entityId: id,
        entityLabel: reservation.reference,
        details: `Lien de signature envoyé par email au client (${clientEmail})`,
      });
      return NextResponse.json({ ok: true, reference: reservation.reference });
    }

    const msg = data?.error || "Échec de l'envoi du lien de signature";
    return NextResponse.json({ ok: false, error: msg }, { status: res.status || 500 });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Impossible de joindre le site public." },
      { status: 500 }
    );
  }
}
