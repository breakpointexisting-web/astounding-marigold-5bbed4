import { ajouterJours, instantEnMaroc, type JourCivil } from "@/lib/date-maroc";

export type ReservationSearchQuery =
  | { kind: "date"; day: JourCivil }
  | { kind: "invalid-date" }
  | { kind: "incomplete-date" }
  | { kind: "text"; text: string };

/** Une date saisie correspond au jour civil de Casablanca, pas au fuseau du navigateur. */
export function parseReservationSearch(query: string): ReservationSearchQuery {
  const text = query.trim();
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) {
    const jour = Number(match[1]), mois = Number(match[2]), annee = Number(match[3]);
    const date = new Date(Date.UTC(annee, mois - 1, jour));
    if (annee < 1000 || date.getUTCFullYear() !== annee || date.getUTCMonth() + 1 !== mois || date.getUTCDate() !== jour) {
      return { kind: "invalid-date" };
    }
    return { kind: "date", day: { annee, mois, jour } };
  }
  if (/^\d{1,2}\/\d{0,2}(?:\/\d{0,4})?$/.test(text)) return { kind: "incomplete-date" };
  return { kind: "text", text };
}

export function reservationSearchDay(day: JourCivil) {
  return { start: instantEnMaroc(day), end: instantEnMaroc(ajouterJours(day, 1)) };
}

/** La date de retour est comprise, même lorsqu'elle tombe à minuit. */
export function reservationOverlapsDay(start: string, end: string, day: JourCivil): boolean {
  const window = reservationSearchDay(day);
  const from = Date.parse(start), to = Date.parse(end);
  return Number.isFinite(from) && Number.isFinite(to) && from < +window.end && to >= +window.start;
}
