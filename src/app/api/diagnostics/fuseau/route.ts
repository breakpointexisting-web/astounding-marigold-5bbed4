import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { diagnosticFuseauMaroc } from "@/lib/date-maroc";
import { HEURE_DEPART_PAR_DEFAUT, datesDefautNouvelleReservation } from "@/lib/reservation-dates";

/**
 * GET /api/diagnostics/fuseau — relevé du fuseau dans le VRAI runtime serveur.
 *
 * Le pré-remplissage de la date de départ (« Nouvelle réservation ») est
 * calculé dans le NAVIGATEUR : il ne dépend donc ni de Vercel ni du fuseau de
 * l'appareil. Cette route sert au contrôle ponctuel demandé — « Node/Intl de
 * l'environnement Vercel renvoie-il la bonne date pour Africa/Casablanca ? » —
 * en interrogeant l'instance déployée plutôt que le poste de développement.
 *
 *   curl -H "Authorization: Bearer <jeton>" \
 *        "https://<domaine>/api/diagnostics/fuseau?instant=2026-10-10T23:30:00Z"
 *
 * `instant` (ISO, optionnel) rejoue un cas précis : minuit et demi, ramadan,
 * avant/après le 20 septembre 2026. Aucune donnée métier n'est lue ni écrite,
 * aucune date n'est modifiée — c'est un thermomètre, pas un stylo.
 */
export async function GET(req: NextRequest) {
  const garde = await requireUser(req);
  if (!garde.ok) return garde.response;

  const brut = req.nextUrl.searchParams.get("instant");
  const instant = brut ? new Date(brut) : new Date();
  if (Number.isNaN(instant.getTime())) {
    return NextResponse.json({ error: "Paramètre « instant » invalide (format ISO attendu)." }, { status: 400 });
  }

  return NextResponse.json({
    runtime: {
      node: process.version,
      TZ: process.env.TZ ?? "(non défini — UTC par défaut)",
      fuseauSysteme: Intl.DateTimeFormat().resolvedOptions().timeZone,
      enProduction: process.env.NODE_ENV === "production",
    },
    instant: instant.toISOString(),
    horlogeMaroc: diagnosticFuseauMaroc(instant),
    datesProposeesAuFormulaire: datesDefautNouvelleReservation(instant),
    heureDepartParDefaut: HEURE_DEPART_PAR_DEFAUT,
    controleHumain:
      "Comparer « dateMaroc »/« heureMaroc » à l'heure légale marocaine (time.is/Casablanca ou l'horloge de l'agence).",
  });
}
