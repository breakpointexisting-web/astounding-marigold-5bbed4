// =============================================================================
// RÉSERVATIONS — PRÉ-REMPLISSAGE DES DATES DU FORMULAIRE « NOUVELLE RÉSERVATION »
//
// Ce module centralise la politique de saisie des deux champs de date du
// formulaire de création (`ReservationFormDialog`) : personne d'autre ne doit
// recompter « aujourd'hui » à la main.
//
//   • par défaut : départ aujourd'hui, retour demain, à la même heure ;
//   • depuis la disponibilité : dates choisies, heures proposées et modifiables ;
//   • uniquement à la CRÉATION : une réservation existante est rendue telle
//     quelle, ses dates ne sont jamais réécrites ;
//   • le champ reste libre : rien n'est verrouillé, rien n'est bloqué, une
//     heure déjà passée est seulement signalée en douceur.
//
// LA DATE DU JOUR VIENT DE `@/lib/date-maroc` (fuseau IANA
// « Africa/Casablanca ») : ni UTC, ni le fuseau du téléphone, et aucun
// décalage codé en dur.
//
// Un seul chemin de création dans l'application de gestion : le bouton desktop
// « Nouvelle réservation », la demande mobile et l'action « Réserver » de la
// flotte montent tous le même `ReservationFormDialog`. La disponibilité y
// transmet aussi les dates sélectionnées. Le site public a ses propres règles.
//
// PÉRIMÈTRE — cette logique ne pose QUE les valeurs initiales des deux champs.
// Le calcul de durée (`Math.max(1, Math.ceil((fin − début) / 24 h))`), le tarif
// dégressif, la TVA 20 %, la caution et le contrôle de disponibilité restent
// exactement où ils sont : `src/app/api/reservations/**` et l'aperçu du
// formulaire, non touchés.
// =============================================================================

import { champDateHeureMaroc, heureDejaPasseAuMaroc, heureMaroc } from "@/lib/date-maroc";
import type { AvailabilityDates } from "@/lib/rental-availability";

/**
 * Heure de départ proposée quand le formulaire s'ouvre.
 *
 * ⚠️ VALEUR À CONFIRMER AVEC LE CLIENT. 12 h est le milieu de journée de
 * l'agence : quelle que soit l'heure d'ouverture du formulaire, la durée
 * locative proposée reste exactement d'un jour. Modifier uniquement ici —
 * l'aperçu tarifaire, l'API et les tests suivent.
 */
export const HEURE_DEPART_PAR_DEFAUT = { heures: 12, minutes: 0 } as const;

/** Durée locative proposée par défaut, en jours calendaires (1 jour = 24 h). */
export const DUREE_PAR_DEFAUT_JOURS = 1;

/** Valeurs des deux champs `datetime-local` du formulaire. */
export interface ChampsDatesReservation {
  /** `startDate` — heure locale marocaine, « AAAA-MM-JJTHH:mm ». */
  depart: string;
  /** `endDate` — même convention. */
  retour: string;
}

/** Dates « aujourd'hui 12 h » → « demain 12 h », à l'horloge de Casablanca. */
export function datesDefautNouvelleReservation(instant: Date = new Date()): ChampsDatesReservation {
  const { heures, minutes } = HEURE_DEPART_PAR_DEFAUT;
  // UN SEUL `instant` de référence pour les DEUX champs : le retour est
  // décalé d'un jour CIVIL à partir du même relevé d'horloge. Calculés à deux
  // instants distincts, départ et retour pourraient tomber de part et d'autre
  // de minuit et proposer 2 jours — donc un autre palier tarifaire — sans que
  // l'agent y touche.
  return {
    depart: champDateHeureMaroc(instant, heures, minutes),
    retour: champDateHeureMaroc(instant, heures, minutes, DUREE_PAR_DEFAUT_JOURS),
  };
}

/** Dates choisies dans la recherche ; les heures proposées restent modifiables. */
export function datesDepuisDisponibilite(dates: AvailabilityDates): ChampsDatesReservation {
  const { heures, minutes } = HEURE_DEPART_PAR_DEFAUT;
  const time = `${String(heures).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const returnTime = dates.from === dates.to
    ? `${String(heures + 1).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
    : time;
  return { depart: `${dates.from}T${time}`, retour: `${dates.to}T${returnTime}` };
}

/**
 * Dates d'une réservation DÉJÀ ENREGISTRÉE : l'existant, à l'identique.
 *
 * Aucune normalisation, aucun recalage sur « aujourd'hui » : ouvrir la
 * modification d'une réservation ne doit jamais déplacer ses dates. Le
 * formatage `toISOString()` est celui en place depuis l'origine (il rend
 * l'instant stocké tel quel) ; y toucher changerait les dates affichées, donc
 * la durée et les montants — c'est hors périmètre.
 */
export function datesReservationExistante(
  reservation: { startDate: string; endDate: string } | null | undefined
): ChampsDatesReservation | null {
  if (!reservation) return null;
  return {
    depart: new Date(reservation.startDate).toISOString().slice(0, 16),
    retour: new Date(reservation.endDate).toISOString().slice(0, 16),
  };
}

/**
 * Point d'entrée du formulaire : valeurs initiales des deux champs de date.
 *
 * `reservation` absente → création → pré-remplissage.
 * `reservation` fournie → modification → dates conservées.
 */
export function champsDatesReservation(
  reservation: { startDate: string; endDate: string } | null | undefined,
  instant: Date = new Date()
): ChampsDatesReservation {
  return datesReservationExistante(reservation) ?? datesDefautNouvelleReservation(instant);
}

/**
 * Avertissement discret « le départ est déjà passé ».
 *
 * Jamais bloquant : on peut immobiliser un véhicule dès ce matin ou régulariser
 * une prise en charge convenue par téléphone. Renvoie l'heure courante de
 * Casablanca pour que le message soit concret, ou `null` quand il n'y a rien
 * à signaler (date future, champ vide, valeur partielle).
 */
export function alerteDepartDejaPasse(
  valeurDepart: string,
  instant: Date = new Date()
): { readonly horloge: string } | null {
  if (!heureDejaPasseAuMaroc(valeurDepart, instant)) return null;
  return { horloge: heureMaroc(instant) };
}
