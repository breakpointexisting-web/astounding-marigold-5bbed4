import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { signatureUrl } from "@/lib/signature-link";
import { maskPhone } from "@/lib/phone";

// POST /api/reservations/[id]/signature-link
// Retourne le lien public de signature du contrat (https://<site>/signature/<token>),
// généré CÔTÉ SERVEUR avec SIGNATURE_SECRET (même mécanisme que l'envoi par
// email — cf. lib/signature-link.ts). Aucun secret n'est exposé au navigateur.
// Utilisé par les boutons « Envoyer par WhatsApp » et « Copier le lien ».
// Body optionnel : { channel: "whatsapp" | "copy" } — pour le journal d'audit.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const reservation = await db.reservation.findUnique({
    where: { id },
    select: {
      id: true,
      reference: true,
      signedAt: true,
      client: { select: { phone: true } },
    },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  // Contrat déjà signé : inutile d'envoyer un lien de signature.
  if (reservation.signedAt) {
    const dateStr = new Date(reservation.signedAt).toLocaleDateString("fr-FR");
    return NextResponse.json(
      { error: `Contrat signé le ${dateStr} — le lien de signature n'est plus nécessaire.` },
      { status: 409 }
    );
  }

  const link = signatureUrl(reservation.reference);
  if (!link) {
    return NextResponse.json(
      {
        error:
          "SITE_PUBLIC_URL non défini — impossible de construire le lien de signature. " +
          "Renseignez SITE_PUBLIC_URL (et SIGNATURE_SECRET) dans les variables d'environnement.",
      },
      { status: 500 }
    );
  }

  // Canal demandé (whatsapp | copy) — uniquement pour le journal d'audit.
  let channel: "whatsapp" | "copy" = "copy";
  try {
    const body = await req.json();
    if (body?.channel === "whatsapp") channel = "whatsapp";
  } catch {
    // Pas de body : on considère une copie de lien.
  }

  // Journal d'audit : jamais le lien ni le numéro complet.
  await logAction({
    action: "notification",
    entity: "reservation",
    entityId: reservation.id,
    entityLabel: reservation.reference,
    details:
      channel === "whatsapp"
        ? `Lien de signature envoyé par WhatsApp au client (numéro ${maskPhone(reservation.client?.phone)})`
        : "Lien de signature copié par l'utilisateur",
  });

  return NextResponse.json({ ok: true, link, reference: reservation.reference });
}
