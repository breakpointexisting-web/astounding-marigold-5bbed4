import { describe, expect, it } from "vitest";
import { localizeNotification } from "@/lib/localized-notifications";
import type { AppNotification } from "@/lib/notifications";

const item: AppNotification = {
  id: "return_overdue:demo", kind: "return_overdue", group: "alert", tone: "danger",
  title: "Retour en retard de 25 j", subject: "Hyundai Tucson · 12345-A-6",
  detail: "عميل تجريبي · +212600000000", dateLabel: "Retour prévu le 01/12/2026 12:00",
  periodLabel: "Du 01/11/2026 au 01/12/2026 · 30 j",
  occurredAt: "2026-12-01T12:00:00Z", eventDate: "2026-12-01T12:00:00Z",
  reference: "RES-2026-0001", target: "reservations", view: "reservations", entityId: "demo",
  secondDriverLabel: "Deuxième conducteur : Alex Test (CIN/Passeport : AA0000, Permis : P-001)",
};

describe("notifications localisées", () => {
  it("conserve le message français et toutes les données métier", () => {
    expect(localizeNotification(item, "fr")).toBe(item);
    const localized = localizeNotification(item, "ar");
    expect(localized.title).toContain("25");
    expect(localized.title).toContain("تأخر");
    expect(localized.reference).toBe(item.reference);
    expect(localized.occurredAt).toBe(item.occurredAt);
    expect(localized.subject).toBe(item.subject);
    expect(localized.detail).toBe(item.detail);
    expect(localized.periodLabel).toContain("\u206801/11/2026\u2069");
    expect(localized.secondDriverLabel).toContain("\u2068AA0000\u2069");
  });
  it("traduit le type de maintenance sans modifier le titre saisi", () => {
    const localized = localizeNotification({ ...item, kind: "maintenance_soon", title: "Maintenance dans 3 j", detail: "Vidange · Titre libre" }, "ar");
    expect(localized.detail).toBe("تغيير الزيت · Titre libre");
    expect(localized.title).toContain("3");
  });
  it("préserve un événement et des libellés inconnus", () => {
    const custom = { ...item, title: "Libellé libre", detail: "Contenu libre", dateLabel: "Date libre", periodLabel: "Période libre" };
    const localized = localizeNotification(custom, "ar");
    expect(localized.title).toBe(custom.title);
    expect(localized.detail).toBe(custom.detail);
    expect(localized.dateLabel).toBe(custom.dateLabel);
    expect(localized.periodLabel).toBe(custom.periodLabel);
  });
});
