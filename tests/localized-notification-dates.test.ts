import { describe, expect, it } from "vitest";
import { localizedCreatedAt, localizedTimeAgo } from "@/lib/localized-notification-dates";
import { createdAtLabel, timeAgoLabel } from "@/lib/notifications";

describe("dates localisées des réservations", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("conserve les libellés français existants", () => {
    const value = "2026-12-07T11:00:00Z";
    expect(localizedTimeAgo(value, "fr", now)).toBe(timeAgoLabel(value, now));
    expect(localizedCreatedAt(value, "fr", now)).toBe(createdAtLabel(value, now));
  });
  it("présente les dates relatives en arabe avec des chiffres latins", () => {
    expect(localizedTimeAgo("2026-12-07T09:00:00Z", "ar", now)).toMatch(/3/);
    expect(localizedTimeAgo("2026-12-07T09:00:00Z", "ar", now)).not.toMatch(/il y a/);
    expect(localizedCreatedAt("2026-12-07T09:00:00Z", "ar", now)).toContain("اليوم");
    expect(localizedTimeAgo("invalid", "ar", now)).toBe("—");
  });
});
