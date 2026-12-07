/**
 * VÉRIFICATION DU FUSEAU « Africa/Casablanca » DANS L'ENVIRONNEMENT COURANT
 *
 * Usage :
 *   bun run check:fuseau          # local, CI
 *   # Vercel : lancer la même commande dans le build, ou appeler la route
 *   # GET /api/diagnostics/fuseau avec une session — même relevé, fait sur
 *   # l'instance réellement déployée cette fois.
 *
 * Pourquoi ce script : la date de départ d'une « Nouvelle réservation » doit
 * être LE jour civil marocain. Un runtime Node privé de base IANA complète
 * (build « small-icu », qui ne connaît que UTC/GMT) ignore silencieusement
 * l'option `timeZone` et renvoie la date UTC — à 00 h 30 au Maroc, il propose
 * alors la veille. Le script le détecte et sort en code 1.
 *
 * Il vérifie aussi que le calcul ne dépend PAS du fuseau de la machine
 * (Vercel tourne en UTC, le téléphone de l'agent n'importe où) et qu'aucun
 * décalage n'a été codé en dur : les cas historiques couvrent UTC+1 et
 * UTC+0, selon les règles de la base IANA du runtime.
 *
 * Comparaison humaine : l'heure affichée ici doit coller à l'heure légale du
 * Maroc (time.is/Casablanca, ou l'horloge d'une agence). Aucun site n'est
 * interrogé — le sandbox de développement est privé de réseau externe ; le
 * contrôle visuel reste à faire une fois, à l'heure de bureau.
 */

import { diagnosticFuseauMaroc } from "@/lib/date-maroc";
import { datesDefautNouvelleReservation } from "@/lib/reservation-dates";

/** [libellé, instant vérifié (UTC), jour civil marocain attendu, lendemain attendu] */
const CONTROLES: ReadonlyArray<readonly [string, string, string, string]> = [
  ["10 h 00 au Maroc", "2026-08-10T09:00:00Z", "2026-08-10", "2026-08-11"],
  ["23 h 30 au Maroc", "2026-08-10T22:30:00Z", "2026-08-10", "2026-08-11"],
  ["00 h 30 au Maroc (le lendemain en UTC !)", "2026-08-10T23:30:00Z", "2026-08-11", "2026-08-12"],
  ["passage d'année", "2025-12-31T23:30:00Z", "2026-01-01", "2026-01-02"],
  ["veille du 29 février 2028 (bissextile)", "2028-02-28T22:30:00Z", "2028-02-28", "2028-02-29"],
  ["avant le 20/09/2026", "2026-09-19T22:30:00Z", "2026-09-19", "2026-09-20"],
  ["20/09/2026 à midi", "2026-09-20T11:00:00Z", "2026-09-20", "2026-09-21"],
  ["après le 20/09/2026", "2026-09-21T22:30:00Z", "2026-09-21", "2026-09-22"],
  // Depuis tzdb 2026c, Casablanca est à UTC+0 après le 20 septembre 2026.
  // Ce contrôle signale un runtime dont les règles de fuseau sont périmées.
  ["règles IANA 2026c", "2026-09-21T23:30:00Z", "2026-09-21", "2026-09-22"],
];

export function rapportFuseau(now: Date = new Date()): { lignes: string[]; echecs: string[] } {
  const lignes: string[] = [];
  const echecs: string[] = [];

  const diag = diagnosticFuseauMaroc(now);
  lignes.push(`Environnement : Node ${process.version}, fuseau système ${Intl.DateTimeFormat().resolvedOptions().timeZone}`);
  lignes.push(
    `À l'instant où l'on parle, il est ${diag.heureMaroc} à Casablanca, le ${diag.dateMaroc} ` +
      `(écart UTC ${diag.decalageHeures >= 0 ? "+" : ""}${diag.decalageHeures} h, calculé par Intl).`
  );
  lignes.push(`Dates proposées au formulaire ouvert maintenant : ${JSON.stringify(datesDefautNouvelleReservation(now))}`);
  lignes.push(
    `Un calcul en UTC donnerait ${diag.dateUtc}${diag.utcDerape ? " — un jour de décalage : c’est exactement ce que le fuseau explicite évite" : " — même jour, aucun risque à cette heure-ci"}.`
  );
  lignes.push(`Fuseau de la machine : ${diag.dateSysteme}${diag.systemeAligne ? " (aligné)" : " (différent du Maroc, normal hors Maroc)"}.\n`);

  if (!diag.intlSupporte) {
    echecs.push(
      `Intl ne connaît pas le fuseau « ${diag.fuseau} » : la date calculée ici serait la date UTC. ` +
        "Runtime Node sans ICU/IANA complet — vérifier la build (voir FULL_ICU / icu-data-structures)."
    );
  }

  lignes.push("Contrôles de la règle (date de départ = jour civil marocain, retour = +1 jour) :");
  lignes.push("  Écart UTC affiché = celui constaté par Intl pour chaque date.");
  for (const [libelle, iso, jourAttendu, lendemainAttendu] of CONTROLES) {
    const instant = new Date(iso);
    const dates = datesDefautNouvelleReservation(instant);
    const detail = diagnosticFuseauMaroc(instant);
    const ok = dates.depart.slice(0, 10) === jourAttendu && dates.retour.slice(0, 10) === lendemainAttendu;
    lignes.push(
      `  ${ok ? "✓" : "✗"} ${libelle.padEnd(42)} locale ${detail.heureMaroc} (UTC${detail.decalageHeures >= 0 ? "+" : ""}${detail.decalageHeures}) ` +
        `→ ${dates.depart} / ${dates.retour}`
    );
    if (!ok) {
      echecs.push(
        `${libelle} : attendu ${jourAttendu}T12:00 → ${lendemainAttendu}T12:00, obtenu ${dates.depart} → ${dates.retour}`
      );
    }
    if (detail.utcDerape) {
      lignes.push(`      (un calcul en UTC aurait proposé ${detail.dateUtc} : c'est exactement le piège évité)`);
    }
  }

  return { lignes, echecs };
}

const { lignes, echecs } = rapportFuseau();
for (const ligne of lignes) console.log(ligne);
if (echecs.length === 0) {
  console.log("\n✔ Fuseau Africa/Casablanca correct dans cet environnement.");
} else {
  console.error("\n✘ Vérification du fuseau ÉCHOUÉE :");
  for (const echec of echecs) console.error(`  • ${echec}`);
  process.exitCode = 1;
}
