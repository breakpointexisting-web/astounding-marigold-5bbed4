/**
 * Centre de notifications — logique pure (aucun accès base de données).
 *
 * Le bouton cloche de l'en-tête n'affichait qu'un compteur de maintenances :
 * aucune nouvelle réservation, aucun retour en retard, aucun impayé n'y
 * apparaissait. Ce module construit la liste réelle des événements à partir
 * des données brutes (réservations, maintenances, impayés, infractions) :
 *
 *   - il est utilisé côté serveur par /api/notifications (données Prisma) ;
 *   - il est réutilisable côté client (aperçu /demo, tests unitaires).
 *
 * Règle de tri demandée : **les nouvelles réservations d'abord**, de la plus
 * récente à la plus ancienne, chacune datée (date de création + période de
 * location) afin de pouvoir les distinguer d'un coup d'œil. Viennent ensuite
 * les alertes, classées par gravité puis par échéance.
 */

import { formatMAD, formatDate, formatDateTime } from "@/lib/format";
import { MAINTENANCE_TYPES } from "@/lib/constants";
import { PERMISSIONS, type Role } from "@/lib/permissions";
import { evaluerDelai, REGLE_DELAIS } from "@/lib/sinistres/delais";
import { formatSecondDriverLine, parseStoredSecondDriver } from "@/lib/second-driver";
import { creditPosition, type CreditSnapshot } from "@/lib/vehicle-finance";

// ============ Fenêtres temporelles ============
/** Une réservation est considérée « nouvelle » pendant 7 jours après sa création. */
export const NEW_RESERVATION_WINDOW_DAYS = 7;
/** Une réservation créée il y a moins de 48 h porte la pastille « Nouveau ». */
export const FRESH_RESERVATION_WINDOW_HOURS = 48;
/** Départ / retour signalé comme imminent dans les 24 h. */
export const IMMINENT_HOURS = 24;
/** Maintenance signalée comme proche dans les 7 jours. */
export const MAINTENANCE_SOON_DAYS = 7;
/** Nombre maximal d'éléments renvoyés (le panneau reste lisible). */
export const MAX_NOTIFICATIONS = 40;
/**
 * Ancienneté donnée à une alerte « délai de déclaration » : elle devient
 * active `REGLE_DELAIS.seuilAlerteJours` (cf. delais.ts) avant l'échéance.
 */
const REGLE_ALERTE_SINISTRE_MS = REGLE_DELAIS.seuilAlerteJours * 24 * 60 * 60 * 1000;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// ============ Types ============
export type NotificationTone = "danger" | "warning" | "info" | "success" | "neutral";
export type NotificationGroup = "new" | "alert";

export type NotificationKind =
  | "reservation_new"
  | "reservation_pending"
  | "departure_soon"
  | "return_overdue"
  | "return_soon"
  | "signature_missing"
  | "maintenance_overdue"
  | "maintenance_soon"
  | "payment_unpaid"
  | "infraction_action"
  | "sinistre_deadline"
  | "credit_due";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  /** "new" = nouvelles réservations (toujours en tête) · "alert" = à traiter. */
  group: NotificationGroup;
  tone: NotificationTone;
  /** Ligne 1 — nature de l'événement. */
  title: string;
  /** Ligne 2 — véhicule / dossier concerné. */
  subject: string;
  /** Ligne 3 — client, montant, contexte. */
  detail: string;
  /**
   * Ligne 3 bis — « Deuxième conducteur : … » quand l'option est renseignée.
   * Absente / null pour toutes les réservations sans deuxième conducteur.
   */
  secondDriverLabel?: string | null;
  /** Ligne 4 — datation de l'événement (« Créée aujourd'hui à 14:22 »). */
  dateLabel: string;
  /** Ligne 4 bis — période de location ou échéance, si pertinente. */
  periodLabel: string | null;
  /** Horodatage d'entrée dans le système : sert au calcul du « non lu ». */
  occurredAt: string;
  /** Date métier affichée (départ, retour, échéance). */
  eventDate: string | null;
  reference: string | null;
  /** Onglet ouvert au clic. */
  target: string;
  /** Vue nécessaire pour voir la notification (contrôle des rôles). */
  view: string;
  entityId: string | null;
}

// ---- Entrées brutes (compatibles Prisma comme JSON) ----
export interface NotifVehicle {
  brand?: string | null;
  model?: string | null;
  plate?: string | null;
}

export interface NotifClient {
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  phone?: string | null;
}

export interface NotifReservation {
  id: string;
  reference?: string | null;
  status: string;
  paymentStatus?: string | null;
  createdAt: string | Date;
  startDate: string | Date;
  endDate: string | Date;
  days?: number | null;
  totalTTC?: number | null;
  signedAt?: string | Date | null;
  /** Champ JSONB optionnel : absent des anciennes réservations. */
  secondDriver?: unknown;
  vehicle?: NotifVehicle | null;
  client?: NotifClient | null;
}

export interface NotifMaintenance {
  id: string;
  type: string;
  title?: string | null;
  status: string;
  scheduledDate: string | Date;
  createdAt?: string | Date | null;
  vehicle?: NotifVehicle | null;
}

export interface NotifAggregate {
  count: number;
  total?: number | null;
  lastCreatedAt?: string | Date | null;
}

/**
 * Sinistre non encore déclaré à l'assureur. L'échéance n'est PAS transmise :
 * elle est recalculée ici par `evaluerDelai` (src/lib/sinistres/delais.ts),
 * seul endroit où la règle des jours ouvrables est décrite.
 */
export interface NotifSinistre {
  id: string;
  reference?: string | null;
  type: string;
  statut?: string | null;
  dateHeure: string | Date;
  dateDeclaration?: string | Date | null;
  createdAt?: string | Date | null;
  ville?: string | null;
  vehicle?: NotifVehicle | null;
}

export interface NotificationsInput {
  reservations?: NotifReservation[];
  maintenance?: NotifMaintenance[];
  unpaid?: NotifAggregate | null;
  infractions?: NotifAggregate | null;
  sinistres?: NotifSinistre[];
  credits?: (CreditSnapshot & { id: string; createdAt: Date | string; vehicle: NotifVehicle })[];
}

// ============ Utilitaires de date ============
function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function iso(value: string | Date | null | undefined): string | null {
  const d = toDate(value);
  return d ? d.toISOString() : null;
}

/** Horodatage du moment où l'alerte est devenue active (jamais dans le futur). */
function activationDate(candidate: Date, fallback: Date | null, now: Date): string {
  const base = fallback && fallback > candidate ? fallback : candidate;
  return new Date(Math.min(base.getTime(), now.getTime())).toISOString();
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function timeOf(d: Date): string {
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Datation relative lisible : « il y a 5 min », « il y a 3 h », « hier »,
 * « il y a 4 j », puis date courte au-delà d'une semaine.
 */
export function timeAgoLabel(value: string | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(value);
  if (!d) return "—";
  const diff = now.getTime() - d.getTime();
  if (diff < 0) return `dans ${humanDuration(-diff)}`;
  if (diff < 60_000) return "à l'instant";
  if (diff < 7 * DAY) return `il y a ${humanDuration(diff)}`;
  return `le ${formatDate(d)}`;
}

function humanDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "moins d'une minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(ms / HOUR);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(ms / DAY);
  return `${days} j`;
}

/** « Créée aujourd'hui à 14:22 » / « Créée hier à 09:05 » / « Créée le 12/09/2026 à 09:05 ». */
export function createdAtLabel(
  value: string | Date | null | undefined,
  now: Date = new Date(),
  prefix = "Créée"
): string {
  const d = toDate(value);
  if (!d) return "—";
  const yesterday = new Date(now.getTime() - DAY);
  if (sameDay(d, now)) return `${prefix} aujourd'hui à ${timeOf(d)}`;
  if (sameDay(d, yesterday)) return `${prefix} hier à ${timeOf(d)}`;
  return `${prefix} le ${formatDate(d)} à ${timeOf(d)}`;
}

/** Période de location complète et datée : « Du 01/10/2026 au 05/10/2026 · 4 j ». */
export function periodLabelOf(r: NotifReservation): string | null {
  const start = toDate(r.startDate);
  const end = toDate(r.endDate);
  if (!start || !end) return null;
  const days = r.days ?? Math.max(1, Math.ceil((end.getTime() - start.getTime()) / DAY));
  return `Du ${formatDate(start)} au ${formatDate(end)} · ${days} j`;
}

/** Une réservation créée dans les dernières 48 h (pastille « Nouveau »). */
export function isFreshReservation(
  createdAt: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  const d = toDate(createdAt);
  if (!d) return false;
  return now.getTime() - d.getTime() <= FRESH_RESERVATION_WINDOW_HOURS * HOUR;
}

/** Une réservation entrée dans le système depuis moins de 7 jours. */
export function isNewReservation(
  createdAt: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  const d = toDate(createdAt);
  if (!d) return false;
  return now.getTime() - d.getTime() <= NEW_RESERVATION_WINDOW_DAYS * DAY;
}

// ============ Libellés ============
export function clientLabel(c?: NotifClient | null): string {
  if (!c) return "Client inconnu";
  const full = `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim();
  return c.companyName || full || "Client inconnu";
}

export function vehicleLabel(v?: NotifVehicle | null): string {
  if (!v) return "Véhicule";
  const label = `${v.brand ?? ""} ${v.model ?? ""}`.trim();
  return label || "Véhicule";
}

function vehicleSubject(v?: NotifVehicle | null): string {
  const label = vehicleLabel(v);
  return v?.plate ? `${label} · ${v.plate}` : label;
}

const RESERVATION_STATUS_TEXT: Record<string, string> = {
  pending: "À confirmer",
  confirmed: "Confirmée",
  active: "En cours",
  completed: "Terminée",
  cancelled: "Annulée",
  no_show: "No-show",
};

// ============ Construction ============
const TONE_RANK: Record<NotificationTone, number> = {
  danger: 0,
  warning: 1,
  info: 2,
  success: 3,
  neutral: 4,
};

/**
 * Construit la liste des notifications à partir des données brutes.
 * Les nouvelles réservations sont toujours placées en tête, datées et
 * triées de la plus récente à la plus ancienne.
 */
export function buildNotifications(
  input: NotificationsInput,
  now: Date = new Date()
): AppNotification[] {
  const items: AppNotification[] = [];
  const reservations = input.reservations ?? [];
  const seen = new Set<string>();

  for (const r of reservations) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);

    const created = toDate(r.createdAt);
    const start = toDate(r.startDate);
    const end = toDate(r.endDate);
    const cancelled = r.status === "cancelled";
    const subject = vehicleSubject(r.vehicle);
    const who = clientLabel(r.client);
    const amount = typeof r.totalTTC === "number" ? formatMAD(r.totalTTC) : null;
    const detail = amount ? `${who} · ${amount}` : who;
    // Option gratuite : la ligne n'apparaît que si un deuxième conducteur
    // existe. Aucune valeur n'est journalisée — uniquement affichée.
    const secondDriverLabel = formatSecondDriverLine(
      parseStoredSecondDriver(r.secondDriver),
      "fr"
    );
    const isNew = !cancelled && isNewReservation(created, now);

    // 1. Nouvelle réservation — priorité absolue dans le panneau.
    if (isNew && created) {
      items.push({
        id: `reservation_new:${r.id}`,
        kind: "reservation_new",
        group: "new",
        tone: r.status === "pending" ? "warning" : "info",
        title:
          r.status === "pending"
            ? "Nouvelle réservation à confirmer"
            : "Nouvelle réservation",
        subject,
        detail,
        secondDriverLabel,
        dateLabel: createdAtLabel(created, now),
        periodLabel: periodLabelOf(r),
        occurredAt: created.toISOString(),
        eventDate: iso(start),
        reference: r.reference ?? null,
        target: "reservations",
        view: "reservations",
        entityId: r.id,
      });
    } else if (r.status === "pending" && created) {
      // 2. Réservation en attente depuis plus longtemps — action requise.
      items.push({
        id: `reservation_pending:${r.id}`,
        kind: "reservation_pending",
        group: "alert",
        tone: "warning",
        title: "Réservation en attente de confirmation",
        subject,
        detail,
        secondDriverLabel,
        dateLabel: createdAtLabel(created, now),
        periodLabel: periodLabelOf(r),
        occurredAt: created.toISOString(),
        eventDate: iso(start),
        reference: r.reference ?? null,
        target: "reservations",
        view: "reservations",
        entityId: r.id,
      });
    }

    // 3. Départ imminent (réservation confirmée ou en attente).
    if (
      !cancelled &&
      start &&
      ["pending", "confirmed"].includes(r.status) &&
      start.getTime() >= now.getTime() - HOUR &&
      start.getTime() <= now.getTime() + IMMINENT_HOURS * HOUR
    ) {
      items.push({
        id: `departure_soon:${r.id}`,
        kind: "departure_soon",
        group: "alert",
        tone: "info",
        title: sameDay(start, now) ? "Départ aujourd'hui" : "Départ imminent",
        subject,
        detail: `${who} · ${RESERVATION_STATUS_TEXT[r.status] ?? r.status}`,
        secondDriverLabel,
        dateLabel: `Départ le ${formatDateTime(start)}`,
        periodLabel: periodLabelOf(r),
        occurredAt: activationDate(new Date(start.getTime() - IMMINENT_HOURS * HOUR), created, now),
        eventDate: start.toISOString(),
        reference: r.reference ?? null,
        target: "reservations",
        view: "reservations",
        entityId: r.id,
      });
    }

    // 4. Retour en retard / imminent (location en cours).
    if (r.status === "active" && end) {
      const diff = end.getTime() - now.getTime();
      if (diff < 0) {
        items.push({
          id: `return_overdue:${r.id}`,
          kind: "return_overdue",
          group: "alert",
          tone: "danger",
          title: `Retour en retard de ${humanDuration(-diff)}`,
          subject,
          detail: `${who}${r.client?.phone ? ` · ${r.client.phone}` : ""}`,
          secondDriverLabel,
          dateLabel: `Retour prévu le ${formatDateTime(end)}`,
          periodLabel: periodLabelOf(r),
          occurredAt: end.toISOString(),
          eventDate: end.toISOString(),
          reference: r.reference ?? null,
          target: "reservations",
          view: "reservations",
          entityId: r.id,
        });
      } else if (diff <= IMMINENT_HOURS * HOUR) {
        items.push({
          id: `return_soon:${r.id}`,
          kind: "return_soon",
          group: "alert",
          tone: "warning",
          title: `Retour dans ${humanDuration(diff)}`,
          subject,
          detail: `${who}${r.client?.phone ? ` · ${r.client.phone}` : ""}`,
          secondDriverLabel,
          dateLabel: `Retour prévu le ${formatDateTime(end)}`,
          periodLabel: periodLabelOf(r),
          occurredAt: activationDate(new Date(end.getTime() - IMMINENT_HOURS * HOUR), created, now),
          eventDate: end.toISOString(),
          reference: r.reference ?? null,
          target: "reservations",
          view: "reservations",
          entityId: r.id,
        });
      }
    }

    // 5. Contrat non signé alors que la location est en cours.
    if (r.status === "active" && !r.signedAt && start) {
      items.push({
        id: `signature_missing:${r.id}`,
        kind: "signature_missing",
        group: "alert",
        tone: "warning",
        title: "Contrat non signé",
        subject,
        detail: `${who} · location en cours`,
        secondDriverLabel,
        dateLabel: `Départ du ${formatDateTime(start)}`,
        periodLabel: periodLabelOf(r),
        occurredAt: activationDate(start, created, now),
        eventDate: iso(end),
        reference: r.reference ?? null,
        target: "reservations",
        view: "reservations",
        entityId: r.id,
      });
    }
  }

  // 6. Maintenances en retard / proches.
  for (const m of input.maintenance ?? []) {
    const scheduled = toDate(m.scheduledDate);
    if (!scheduled) continue;
    const created = toDate(m.createdAt ?? null);
    const diff = scheduled.getTime() - now.getTime();
    const typeLabel = MAINTENANCE_TYPES[m.type as keyof typeof MAINTENANCE_TYPES]?.label ?? m.type;
    const subject = vehicleSubject(m.vehicle);

    if (diff < 0) {
      items.push({
        id: `maintenance_overdue:${m.id}`,
        kind: "maintenance_overdue",
        group: "alert",
        tone: "danger",
        title:
          -diff < DAY
            ? "Maintenance à effectuer aujourd'hui"
            : `Maintenance en retard de ${humanDuration(-diff)}`,
        subject,
        detail: `${typeLabel}${m.title ? ` · ${m.title}` : ""}`,
        dateLabel: `Prévue le ${formatDate(scheduled)}`,
        periodLabel: null,
        occurredAt: scheduled.toISOString(),
        eventDate: scheduled.toISOString(),
        reference: null,
        target: "maintenance",
        view: "maintenance",
        entityId: m.id,
      });
    } else if (diff <= MAINTENANCE_SOON_DAYS * DAY) {
      items.push({
        id: `maintenance_soon:${m.id}`,
        kind: "maintenance_soon",
        group: "alert",
        tone: "warning",
        title: `Maintenance dans ${humanDuration(diff)}`,
        subject,
        detail: `${typeLabel}${m.title ? ` · ${m.title}` : ""}`,
        dateLabel: `Prévue le ${formatDate(scheduled)}`,
        periodLabel: null,
        occurredAt: activationDate(
          new Date(scheduled.getTime() - MAINTENANCE_SOON_DAYS * DAY),
          created,
          now
        ),
        eventDate: scheduled.toISOString(),
        reference: null,
        target: "maintenance",
        view: "maintenance",
        entityId: m.id,
      });
    }
  }

  // 7. Impayés (agrégé).
  if (input.unpaid && input.unpaid.count > 0) {
    const last = toDate(input.unpaid.lastCreatedAt ?? null) ?? now;
    items.push({
      id: "payment_unpaid",
      kind: "payment_unpaid",
      group: "alert",
      tone: "danger",
      title: `${input.unpaid.count} réservation${input.unpaid.count > 1 ? "s" : ""} impayée${input.unpaid.count > 1 ? "s" : ""}`,
      subject: "Encaissements en attente",
      detail: input.unpaid.total ? `Total dû ${formatMAD(input.unpaid.total)}` : "Montant à encaisser",
      dateLabel: `Dernière en date ${timeAgoLabel(last, now)}`,
      periodLabel: null,
      occurredAt: last.toISOString(),
      eventDate: null,
      reference: null,
      target: "invoices",
      view: "invoices",
      entityId: null,
    });
  }

  // 8. Infractions à traiter (agrégé).
  if (input.infractions && input.infractions.count > 0) {
    const last = toDate(input.infractions.lastCreatedAt ?? null) ?? now;
    items.push({
      id: "infraction_action",
      kind: "infraction_action",
      group: "alert",
      tone: "warning",
      title: `${input.infractions.count} infraction${input.infractions.count > 1 ? "s" : ""} à traiter`,
      subject: "Dossiers ouverts",
      detail: "Identification du conducteur, tasrih ou paiement en attente",
      dateLabel: `Dernier dossier ${timeAgoLabel(last, now)}`,
      periodLabel: null,
      occurredAt: last.toISOString(),
      eventDate: null,
      reference: null,
      target: "infractions",
      view: "infractions",
      entityId: null,
    });
  }

  // 9. Sinistres : délai de déclaration à l'assureur.
  // Un sinistre non déclaré dont l'échéance approche (J-2) ou est dépassée
  // remonte dans la cloche : passé ce délai, la loi 17-99 ouvre un risque de
  // déchéance du droit à indemnisation.
  for (const s of input.sinistres ?? []) {
    const occurred = toDate(s.dateHeure);
    if (!occurred) continue;

    const evaluation = evaluerDelai(
      { dateHeure: occurred, type: s.type, dateDeclaration: toDate(s.dateDeclaration ?? null) },
      now
    );
    if (evaluation.declare || evaluation.etat === "ok") continue;

    const vehicule = vehicleSubject(s.vehicle);
    const retard = evaluation.etat === "retard";
    // `joursRestants` n'est null que pour un sinistre déjà déclaré, cas
    // écarté juste au-dessus.
    const restants = evaluation.joursRestants ?? 0;
    const titre = retard
      ? evaluation.joursRetard > 0
        ? `Déclaration de sinistre en retard de ${evaluation.joursRetard} j`
        : "Déclaration de sinistre en retard"
      : evaluation.etat === "aujourdhui"
        ? "Déclaration de sinistre à envoyer aujourd'hui"
        : `Déclaration de sinistre sous ${restants} j ouvrable${restants > 1 ? "s" : ""}`;

    items.push({
      id: `sinistre_deadline:${s.id}`,
      kind: "sinistre_deadline",
      group: "alert",
      tone: retard ? "danger" : "warning",
      title: titre,
      subject: vehicule,
      detail: [s.ville, `Sinistre du ${formatDate(occurred)}`].filter(Boolean).join(" · "),
      dateLabel: `Échéance assureur le ${formatDate(evaluation.dateLimite)}`,
      periodLabel: null,
      // L'alerte « naît » au moment où l'on entre dans la fenêtre d'alerte,
      // jamais avant la saisie du sinistre ni dans le futur.
      occurredAt: activationDate(
        new Date(evaluation.dateLimite.getTime() - REGLE_ALERTE_SINISTRE_MS),
        toDate(s.createdAt ?? null),
        now
      ),
      eventDate: evaluation.dateLimite.toISOString(),
      reference: s.reference ?? null,
      target: "sinistres",
      view: "sinistres",
      entityId: s.id,
    });
  }

  for (const credit of input.credits ?? []) {
    const position = creditPosition(credit, now);
    if (!position.due || !position.dueDate) continue;
    const dueDate = new Date(`${position.dueDate}T12:00:00Z`);
    items.push({
      id: `credit_due:${credit.id}:${position.dueDate.slice(0, 7)}`,
      kind: "credit_due", group: "alert", tone: "warning",
      title: "Échéance de crédit à payer",
      subject: vehicleSubject(credit.vehicle),
      detail: `Montant à payer ${formatMAD(position.due)}`,
      dateLabel: `Échéance le ${formatDate(dueDate)}`,
      periodLabel: null,
      occurredAt: activationDate(new Date(dueDate.getTime() - 7 * DAY), toDate(credit.createdAt), now),
      eventDate: dueDate.toISOString(), reference: null,
      target: "vehicles", view: "vehicles", entityId: null,
    });
  }

  return sortNotifications(items).slice(0, MAX_NOTIFICATIONS);
}

/**
 * Tri : nouvelles réservations d'abord (plus récente en tête), puis les
 * alertes par gravité puis par échéance la plus proche.
 */
export function sortNotifications(items: AppNotification[]): AppNotification[] {
  return [...items].sort((a, b) => {
    if (a.group !== b.group) return a.group === "new" ? -1 : 1;
    if (a.group === "new") {
      return new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime();
    }
    const tone = TONE_RANK[a.tone] - TONE_RANK[b.tone];
    if (tone !== 0) return tone;
    const aDate = new Date(a.eventDate ?? a.occurredAt).getTime();
    const bDate = new Date(b.eventDate ?? b.occurredAt).getTime();
    return aDate - bDate;
  });
}

/** Retire les notifications que le rôle n'a pas le droit de consulter. */
export function filterNotificationsByRole(
  items: AppNotification[],
  role: string | null | undefined
): AppNotification[] {
  const perms = role ? PERMISSIONS[role as Role] : null;
  if (!perms) return items;
  return items.filter((n) => perms.canView.includes(n.view));
}

/**
 * Nombre de notifications non lues.
 *
 * Deux mécanismes de lecture se combinent :
 *  - `lastReadAt` : « Tout marquer comme lu » — tout ce qui est antérieur
 *    à cet horodatage est lu ;
 *  - `readIds` : lectures UNITAIRES — une notification cliquée est lue,
 *    même si elle est plus récente que `lastReadAt`.
 */
export function countUnread(
  items: AppNotification[],
  lastReadAt: string | null | undefined,
  readIds?: ReadonlySet<string> | readonly string[] | null
): number {
  return items.filter((n) => isUnread(n, lastReadAt, readIds)).length;
}

/** Une notification est-elle non lue ? (cf. countUnread pour les règles) */
export function isUnread(
  n: AppNotification,
  lastReadAt: string | null | undefined,
  readIds?: ReadonlySet<string> | readonly string[] | null
): boolean {
  if (readIds) {
    const read = Array.isArray(readIds) ? readIds.includes(n.id) : (readIds as ReadonlySet<string>).has(n.id);
    if (read) return false;
  }
  if (!lastReadAt) return true;
  const ts = new Date(lastReadAt).getTime();
  if (Number.isNaN(ts)) return true;
  return new Date(n.occurredAt).getTime() > ts;
}

export interface NotificationsPayload {
  notifications: AppNotification[];
  counts: { total: number; new: number; alerts: number };
  generatedAt: string;
}
