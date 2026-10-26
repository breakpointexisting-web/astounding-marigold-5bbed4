// ============================================================
// Envoi d'emails transactionnels — application de gestion.
// Fournisseur : Resend (https://resend.com) — clé côté serveur.
// Utilisé notamment pour envoyer au client le lien de signature.
//
// Variables d'environnement requises (Vercel) :
//   RESEND_API_KEY : clé API Resend (sans elle, l'email n'est PAS envoyé)
//   RESEND_FROM    : expéditeur, ex. "AHMED-RED-CARS <no-reply@ahmed-red-cars.ma>"
//                    (doit être un domaine vérifié chez Resend)
//   SITE_PUBLIC_URL: base du site public (pour générer le lien de signature)
// ============================================================

import { formatDate, formatMAD } from "@/lib/format";
import {
  formatSecondDriverLine,
  type ReservationSecondDriver,
} from "@/lib/second-driver";

const SITE_NAME = "AHMED-RED-CARS";
const SITE_URL = process.env.SITE_PUBLIC_URL || "https://ahmed-red-cars.ma";
const FROM =
  process.env.RESEND_FROM || `AHMED-RED-CARS <no-reply@ahmed-red-cars.ma>`;

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Envoie un email via Resend. Retourne `{ ok, error }`. */
export async function sendTransactionalEmail(
  opts: EmailOptions
): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(
      `[email] NON CONFIGURÉ (RESEND_API_KEY manquant) → ${opts.subject} (à: ${opts.to})`
    );
    return {
      ok: false,
      error:
        "Envoi d'email non configuré : RESEND_API_KEY manquant sur l'application (Vercel).",
    };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[email] échec ${res.status}`, body);
      return {
        ok: false,
        error: `Resend a refusé l'envoi (statut ${res.status}). Vérifiez RESEND_API_KEY et RESEND_FROM.`,
      };
    }
    return { ok: true };
  } catch (e: any) {
    console.error(`[email] erreur`, e);
    return { ok: false, error: e?.message || "Erreur d'envoi de l'email." };
  }
}

interface SigningLinkContext {
  to: string;
  reference: string;
  clientName: string;
  vehicleLabel: string;
  startDate: Date | string;
  endDate: Date | string;
  days: number;
  totalTTC: number;
  link: string;
  /** Deuxième conducteur (option gratuite), s'il y en a un. */
  secondDriver?: ReservationSecondDriver | null;
}

/** Échappe les valeurs saisies avant insertion dans le HTML de l'email. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Envoie au client l'email contenant le lien sécurisé de signature du contrat. */
export async function sendContractSigningLink(
  ctx: SigningLinkContext
): Promise<{ ok: boolean; error?: string }> {
  const subject = `Signez votre contrat de location ${ctx.reference}`;
  // Ligne « Deuxième conducteur : … » — ajoutée uniquement s'il existe.
  // Jamais journalisée : elle ne vit que dans le corps de l'email.
  const secondDriverLine = formatSecondDriverLine(ctx.secondDriver ?? null, "fr");

  const text = [
    `Bonjour ${ctx.clientName},`,
    ``,
    `Votre contrat de location ${ctx.vehicleLabel} (référence ${ctx.reference}) est prêt.`,
    `Cliquez sur le lien ci-dessous pour le consulter et le signer électroniquement :`,
    ``,
    ctx.link,
    ``,
    `Période : du ${formatDate(ctx.startDate)} au ${formatDate(ctx.endDate)} (${ctx.days} jour${ctx.days > 1 ? "s" : ""}).`,
    `Total TTC : ${formatMAD(ctx.totalTTC)}.`,
    ...(secondDriverLine ? [``, secondDriverLine] : []),
  ].join("\n");

  const html = layout(
    subject,
    `
    <h1 style="margin:0 0 18px;font-size:22px;color:#ffffff;">Bonjour ${ctx.clientName},</h1>
    <p style="margin:0 0 20px;color:#c8c8cf;line-height:1.6;">
      Votre contrat de location <strong style="color:#ff4d57;">${ctx.vehicleLabel}</strong>
      (référence <strong>${ctx.reference}</strong>) est prêt à être signé.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#15151b;border:1px solid rgba(255,42,54,0.2);border-radius:12px;">
      ${row("Véhicule", `<strong style="color:#fff;">${ctx.vehicleLabel}</strong>`)}
      ${row("Période", `${formatDate(ctx.startDate)} → ${formatDate(ctx.endDate)} (${ctx.days} j)`)}
      ${row("Total TTC", formatMAD(ctx.totalTTC))}
    </table>
    ${secondDriverLine ? `<p style="margin:18px 0 0;color:#c8c8cf;line-height:1.6;">${escapeHtml(secondDriverLine)}</p>` : ""}
    <p style="margin:26px 0 0;color:#c8c8cf;line-height:1.6;">
      Vous pouvez signer directement depuis votre téléphone, sans compte ni application.
    </p>
    <p style="margin:22px 0 0;">
      <a href="${ctx.link}" style="display:inline-block;padding:14px 28px;background:linear-gradient(135deg,#ff2a36,#c8121e);color:#ffffff;text-decoration:none;border-radius:999px;font-weight:700;font-size:15px;">
        ✍️ Signer le contrat
      </a>
    </p>
    <p style="margin:20px 0 0;font-size:12px;color:#9a9aa2;">
      Ce lien est personnel et sécurisé. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.
    </p>
  `
  );

  return sendTransactionalEmail({ to: ctx.to, subject, html, text });
}

function row(label: string, value: string): string {
  return `<tr>
    <td style="padding:12px 18px;border-bottom:1px solid rgba(255,42,54,0.08);color:#9a9aa2;font-size:13px;white-space:nowrap;">${label}</td>
    <td style="padding:12px 18px;border-bottom:1px solid rgba(255,42,54,0.08);color:#e8e8ee;font-size:14px;text-align:right;">${value}</td>
  </tr>`;
}

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#060608;color:#f4f4f6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#060608;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0d0d11;border:1px solid rgba(255,42,54,0.25);border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background:linear-gradient(135deg,#0a0a0d,#15151b);text-align:center;border-bottom:2px solid #ff2a36;">
              <div style="font-size:22px;font-weight:800;letter-spacing:0.3px;color:#ffffff;">${SITE_NAME}</div>
              <div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#ff2a36;margin-top:4px;">Location de voitures au Maroc</div>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px;">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px;text-align:center;font-size:12px;color:#9a9aa2;border-top:1px solid rgba(255,42,54,0.15);">
              <a href="${SITE_URL}" style="color:#ff4d57;text-decoration:none;">${SITE_URL}</a>
              <br /><br />
              ${SITE_NAME} · Casablanca, Rabat &amp; Maroc · <span dir="ltr">+212 661 412759</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
