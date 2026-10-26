import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { sendContractSigningLink } from "@/lib/email";
import { signatureUrl } from "@/lib/signature-link";
import { parseStoredSecondDriver } from "@/lib/second-driver";

// Délai maximal d'attente du site public (repli), évite un appel suspendu.
const SITE_TIMEOUT_MS = 10_000;

// POST /api/reservations/[id]/send-signature-link
// Envoie le lien de signature du contrat au client par email, DEPUIS
// l'application de gestion (via Resend). Le lien pointe vers le site public
// (/signature/<token>), où le client signe électroniquement.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;

  const reservation = await db.reservation.findUnique({
    where: { id },
    include: { client: true, vehicle: true },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  const client = reservation.client;
  const clientEmail = client?.email;
  if (!clientEmail) {
    return NextResponse.json(
      { error: "Ce client n'a pas d'adresse email enregistrée. Ajoutez un email au client avant d'envoyer le lien." },
      { status: 400 }
    );
  }

  const clientName = client.companyName || `${client.firstName} ${client.lastName}`;
  const vehicleLabel = `${reservation.vehicle.brand} ${reservation.vehicle.model}`;

  // 1) Génère le lien de signature (pointe vers le site public).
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

  // 2) Envoie l'email directement depuis l'app (Resend).
  const sent = await sendContractSigningLink({
    to: clientEmail,
    reference: reservation.reference,
    clientName,
    vehicleLabel,
    startDate: reservation.startDate,
    endDate: reservation.endDate,
    days: reservation.days,
    totalTTC: reservation.totalTTC,
    link,
    secondDriver: parseStoredSecondDriver(reservation.secondDriver),
  });

  if (sent.ok) {
    await logAction({
      action: "notification",
      entity: "reservation",
      entityId: id,
      entityLabel: reservation.reference,
      details: `Lien de signature envoyé par email au client (${clientEmail})`,
    });
    return NextResponse.json({ ok: true, reference: reservation.reference });
  }

  // 3) Repli : si l'app ne peut pas envoyer (RESEND_API_KEY manquant), on
  //    tente de déléguer au site public comme avant. Sinon on renvoie l'erreur.
  const publicSiteUrl = (process.env.SITE_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (publicSiteUrl) {
    try {
      const res = await fetch(`${publicSiteUrl}/api/public/signature/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: reservation.reference,
          secret: process.env.SIGNATURE_SEND_SECRET,
        }),
        signal: AbortSignal.timeout(SITE_TIMEOUT_MS),
      });

      let data: any;
      try {
        data = await res.json();
      } catch {
        // Réponse non JSON : on se rabat sur l'erreur d'origine.
      }

      if (res.ok && data?.ok) {
        await logAction({
          action: "notification",
          entity: "reservation",
          entityId: id,
          entityLabel: reservation.reference,
          details: `Lien de signature envoyé par email au client via le site public (${clientEmail})`,
        });
        return NextResponse.json({ ok: true, reference: reservation.reference });
      }
    } catch {
      // Repli en échec : on remonte l'erreur d'envoi direct ci-dessous.
    }
  }

  return NextResponse.json(
    {
      ok: false,
      error:
        sent.error ||
        `Impossible d'envoyer l'email au client (${clientEmail}). Vérifiez la configuration d'envoi d'emails (RESEND_API_KEY / RESEND_FROM).`,
    },
    { status: 502 }
  );
}
