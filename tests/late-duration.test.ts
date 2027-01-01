import { describe, expect, it } from "vitest";
import { formatLateDuration, overdueSchedule } from "@/lib/cockpit/late-duration";

const now = "2026-12-19T12:00:00Z";
const late = (at: string) => formatLateDuration(Date.parse(at), Date.parse(now), "fr");

describe("durée d’un retard", () => {
  it("affiche heures et minutes, puis jours et heures", () => {
    expect(late("2026-12-19T11:55:00Z")).toBe("0 h 05");
    expect(late("2026-12-19T09:39:00Z")).toBe("2 h 21");
    expect(late("2026-12-18T12:00:00Z")).toBe("1 j");
    expect(late("2026-12-17T09:00:00Z")).toBe("2 j 3 h");
  });
  it("n’invente pas de retard pour une date future ou illisible", () => {
    expect(late("2026-12-19T13:00:00Z")).toBeNull();
    expect(overdueSchedule({ at: "" }, now, "fr")).toBeNull();
  });
  it("précise la date seulement si l’échéance n’est pas aujourd’hui", () => {
    expect(overdueSchedule({ at: "2026-12-19T09:39:00Z" }, now, "fr")?.date).toBeNull();
    expect(overdueSchedule({ at: "2026-12-17T09:39:00Z" }, now, "fr")?.date).toContain("17");
  });
});
