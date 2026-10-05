import { describe, it, expect } from "vitest";
import {
  buildNotifications,
  countUnread,
  createdAtLabel,
  filterNotificationsByRole,
  isFreshReservation,
  isNewReservation,
  periodLabelOf,
  sortNotifications,
  timeAgoLabel,
  type AppNotification,
  type NotifReservation,
} from "../src/lib/notifications";

const NOW = new Date("2026-09-30T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function reservation(overrides: Partial<NotifReservation> = {}): NotifReservation {
  return {
    id: "res-1",
    reference: "RES-2026-A1B2C3",
    status: "confirmed",
    paymentStatus: "unpaid",
    createdAt: new Date(NOW.getTime() - 2 * HOUR),
    startDate: new Date(NOW.getTime() + 5 * DAY),
    endDate: new Date(NOW.getTime() + 9 * DAY),
    days: 4,
    totalTTC: 1380,
    signedAt: null,
    vehicle: { brand: "Dacia", model: "Logan", plate: "12345-A-6" },
    client: { firstName: "Karim", lastName: "Tazi", companyName: null, phone: "+212 661-000000" },
    ...overrides,
  };
}

describe("Détection des nouvelles réservations", () => {
  it("considère comme nouvelle une réservation créée il y a moins de 7 jours", () => {
    expect(isNewReservation(new Date(NOW.getTime() - 6 * DAY), NOW)).toBe(true);
    expect(isNewReservation(new Date(NOW.getTime() - 8 * DAY), NOW)).toBe(false);
  });

  it("marque « Nouveau » uniquement les réservations de moins de 48 h", () => {
    expect(isFreshReservation(new Date(NOW.getTime() - 3 * HOUR), NOW)).toBe(true);
    expect(isFreshReservation(new Date(NOW.getTime() - 3 * DAY), NOW)).toBe(false);
  });

  it("date la création de façon lisible", () => {
    expect(createdAtLabel(new Date(NOW.getTime() - 2 * HOUR), NOW)).toMatch(/^Créée aujourd'hui à /);
    expect(createdAtLabel(new Date(NOW.getTime() - 26 * HOUR), NOW)).toMatch(/^Créée hier à /);
    expect(createdAtLabel(new Date(NOW.getTime() - 10 * DAY), NOW)).toMatch(/^Créée le \d{2}\/\d{2}\/\d{4} à /);
  });

  it("affiche la période de location avec ses deux dates", () => {
    expect(periodLabelOf(reservation())).toMatch(/^Du \d{2}\/\d{2}\/\d{4} au \d{2}\/\d{2}\/\d{4} · 4 j$/);
  });

  it("exprime l'ancienneté en clair", () => {
    expect(timeAgoLabel(new Date(NOW.getTime() - 30_000), NOW)).toBe("à l'instant");
    expect(timeAgoLabel(new Date(NOW.getTime() - 5 * 60_000), NOW)).toBe("il y a 5 min");
    expect(timeAgoLabel(new Date(NOW.getTime() - 3 * HOUR), NOW)).toBe("il y a 3 h");
    expect(timeAgoLabel(new Date(NOW.getTime() - 3 * DAY), NOW)).toBe("il y a 3 j");
  });
});

describe("Construction du fil de notifications", () => {
  it("place les nouvelles réservations en tête, de la plus récente à la plus ancienne", () => {
    const items = buildNotifications(
      {
        reservations: [
          reservation({ id: "a", createdAt: new Date(NOW.getTime() - 3 * DAY) }),
          reservation({ id: "b", createdAt: new Date(NOW.getTime() - 30 * 60_000) }),
          reservation({ id: "c", createdAt: new Date(NOW.getTime() - 2 * DAY) }),
        ],
        maintenance: [
          {
            id: "m1",
            type: "oil_change",
            title: "Vidange",
            status: "scheduled",
            scheduledDate: new Date(NOW.getTime() - 4 * DAY),
            vehicle: { brand: "Renault", model: "Clio", plate: "34567-C-8" },
          },
        ],
      },
      NOW
    );

    const groups = items.map((n) => n.group);
    expect(groups.indexOf("alert")).toBeGreaterThan(groups.lastIndexOf("new"));

    const newOnes = items.filter((n) => n.group === "new");
    expect(newOnes.map((n) => n.entityId)).toEqual(["b", "c", "a"]);
    expect(newOnes[0].kind).toBe("reservation_new");
  });

  it("date chaque nouvelle réservation (création + période)", () => {
    const [first] = buildNotifications({ reservations: [reservation()] }, NOW);
    expect(first.dateLabel).toMatch(/^Créée aujourd'hui à /);
    expect(first.periodLabel).toMatch(/^Du .+ au .+ · 4 j$/);
    expect(first.reference).toBe("RES-2026-A1B2C3");
  });

  it("signale un retour en retard en priorité parmi les alertes", () => {
    const items = buildNotifications(
      {
        reservations: [
          reservation({
            id: "late",
            status: "active",
            createdAt: new Date(NOW.getTime() - 30 * DAY),
            startDate: new Date(NOW.getTime() - 10 * DAY),
            endDate: new Date(NOW.getTime() - 2 * DAY),
            signedAt: new Date(NOW.getTime() - 10 * DAY),
          }),
        ],
        maintenance: [
          {
            id: "m2",
            type: "tires",
            status: "scheduled",
            scheduledDate: new Date(NOW.getTime() + 3 * DAY),
            vehicle: { brand: "Peugeot", model: "208", plate: "67890-F-2" },
          },
        ],
      },
      NOW
    );

    expect(items[0].kind).toBe("return_overdue");
    expect(items[0].tone).toBe("danger");
    expect(items.some((n) => n.kind === "maintenance_soon")).toBe(true);
  });

  it("n'émet pas de doublon « en attente » pour une réservation déjà nouvelle", () => {
    const items = buildNotifications(
      { reservations: [reservation({ status: "pending" })] },
      NOW
    );
    expect(items.filter((n) => n.entityId === "res-1" && n.kind === "reservation_new")).toHaveLength(1);
    expect(items.some((n) => n.kind === "reservation_pending")).toBe(false);
  });

  it("remonte une réservation en attente ancienne comme alerte", () => {
    const items = buildNotifications(
      {
        reservations: [
          reservation({ status: "pending", createdAt: new Date(NOW.getTime() - 20 * DAY) }),
        ],
      },
      NOW
    );
    expect(items.map((n) => n.kind)).toContain("reservation_pending");
  });

  it("agrège les impayés et les infractions", () => {
    const items = buildNotifications(
      {
        unpaid: { count: 2, total: 49392, lastCreatedAt: new Date(NOW.getTime() - DAY) },
        infractions: { count: 3, lastCreatedAt: new Date(NOW.getTime() - 2 * DAY) },
      },
      NOW
    );
    expect(items.find((n) => n.kind === "payment_unpaid")?.title).toContain("2 réservations impayées");
    expect(items.find((n) => n.kind === "infraction_action")?.title).toContain("3 infractions");
  });

  it("signale un contrat non signé sur une location en cours", () => {
    const items = buildNotifications(
      {
        reservations: [
          reservation({
            status: "active",
            createdAt: new Date(NOW.getTime() - 20 * DAY),
            startDate: new Date(NOW.getTime() - 2 * DAY),
            endDate: new Date(NOW.getTime() + 5 * DAY),
            signedAt: null,
          }),
        ],
      },
      NOW
    );
    expect(items.some((n) => n.kind === "signature_missing")).toBe(true);
  });

  it("ignore les réservations annulées", () => {
    const items = buildNotifications(
      { reservations: [reservation({ status: "cancelled" })] },
      NOW
    );
    expect(items).toHaveLength(0);
  });
});

describe("Rôles et compteur de non-lus", () => {
  const sample: AppNotification[] = [
    {
      id: "n1", kind: "reservation_new", group: "new", tone: "info", title: "", subject: "",
      detail: "", dateLabel: "", periodLabel: null, occurredAt: new Date(NOW.getTime() - HOUR).toISOString(),
      eventDate: null, reference: null, target: "reservations", view: "reservations", entityId: "a",
    },
    {
      id: "n2", kind: "maintenance_overdue", group: "alert", tone: "danger", title: "", subject: "",
      detail: "", dateLabel: "", periodLabel: null, occurredAt: new Date(NOW.getTime() - 5 * DAY).toISOString(),
      eventDate: null, reference: null, target: "maintenance", view: "maintenance", entityId: "m",
    },
  ];

  it("masque les notifications hors périmètre du rôle", () => {
    const comptable = filterNotificationsByRole(sample, "comptable");
    expect(comptable).toHaveLength(0);

    const agent = filterNotificationsByRole(sample, "agent");
    expect(agent).toHaveLength(2);
  });

  it("compte tout comme non lu à la première ouverture", () => {
    expect(countUnread(sample, null)).toBe(2);
  });

  it("ne compte que les événements postérieurs à la dernière lecture", () => {
    const lastRead = new Date(NOW.getTime() - 2 * DAY).toISOString();
    expect(countUnread(sample, lastRead)).toBe(1);
  });

  it("une notification cliquée (lecture unitaire) n'est plus comptée", () => {
    // n1 est plus récente que lastRead → non lue… sauf si cliquée.
    const lastRead = new Date(NOW.getTime() - 2 * DAY).toISOString();
    expect(countUnread(sample, lastRead, new Set(["n1"]))).toBe(0);
    expect(countUnread(sample, lastRead, ["n1"])).toBe(0);
  });

  it("les lectures unitaires valent aussi sans « Tout lu » préalable", () => {
    expect(countUnread(sample, null, new Set(["n1"]))).toBe(1);
    expect(countUnread(sample, null, new Set(["n1", "n2"]))).toBe(0);
  });

  it("garde un tri stable entre nouveautés et alertes", () => {
    const sorted = sortNotifications([...sample].reverse());
    expect(sorted[0].group).toBe("new");
  });
});

// ---------------------------------------------------------------------------
// Sinistres — délai de déclaration à l'assureur (phase 2)
// ---------------------------------------------------------------------------
describe("Alerte de délai de déclaration d'un sinistre", () => {
  // Sinistre du vendredi 2026-09-25 : 5 jours ouvrables → échéance le
  // jeudi 2026-10-01 (dimanche 27 exclu).
  function sinistre(overrides: Record<string, unknown> = {}) {
    return {
      id: "sin-1",
      reference: "SIN-2026-0007",
      type: "collision",
      statut: "brouillon",
      dateHeure: new Date("2026-09-25T10:00:00.000Z"),
      dateDeclaration: null,
      createdAt: new Date("2026-09-25T11:00:00.000Z"),
      ville: "Casablanca",
      vehicle: { brand: "Dacia", model: "Logan", plate: "12345-A-6" },
      ...overrides,
    };
  }

  it("ne remonte rien tant que l'échéance est lointaine", () => {
    const items = buildNotifications(
      { sinistres: [sinistre()] },
      new Date("2026-09-26T09:00:00.000Z")
    );
    expect(items.filter((n) => n.kind === "sinistre_deadline")).toHaveLength(0);
  });

  it("alerte en jaune à l'approche de l'échéance", () => {
    const items = buildNotifications({ sinistres: [sinistre()] }, NOW);
    const alerte = items.find((n) => n.kind === "sinistre_deadline");
    expect(alerte).toBeDefined();
    expect(alerte?.tone).toBe("warning");
    expect(alerte?.group).toBe("alert");
    expect(alerte?.view).toBe("sinistres");
    expect(alerte?.target).toBe("sinistres");
    expect(alerte?.entityId).toBe("sin-1");
    expect(alerte?.reference).toBe("SIN-2026-0007");
    expect(alerte?.subject).toContain("12345-A-6");
  });

  it("passe en rouge une fois le délai dépassé", () => {
    const items = buildNotifications(
      { sinistres: [sinistre()] },
      new Date("2026-10-06T09:00:00.000Z")
    );
    const alerte = items.find((n) => n.kind === "sinistre_deadline");
    expect(alerte?.tone).toBe("danger");
    expect(alerte?.title).toMatch(/retard/i);
  });

  it("disparaît dès que la déclaration est partie", () => {
    const items = buildNotifications(
      { sinistres: [sinistre({ dateDeclaration: new Date("2026-09-28T09:00:00.000Z") })] },
      new Date("2026-10-06T09:00:00.000Z")
    );
    expect(items.filter((n) => n.kind === "sinistre_deadline")).toHaveLength(0);
  });

  it("reste visible par tous les rôles qui accèdent au module Sinistres", () => {
    const items = buildNotifications({ sinistres: [sinistre()] }, NOW);
    for (const role of ["admin", "agent", "comptable"]) {
      expect(filterNotificationsByRole(items, role)).toHaveLength(1);
    }
  });

  it("ne datera jamais l'alerte dans le futur", () => {
    const items = buildNotifications({ sinistres: [sinistre()] }, NOW);
    const alerte = items.find((n) => n.kind === "sinistre_deadline");
    expect(new Date(alerte!.occurredAt).getTime()).toBeLessThanOrEqual(NOW.getTime());
  });
});
