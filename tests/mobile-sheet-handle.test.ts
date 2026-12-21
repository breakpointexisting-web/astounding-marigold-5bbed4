import { describe, expect, it } from "vitest";
import { shouldDismissSheet } from "@/components/cockpit/mobile-sheet-handle";

describe("mobile sheet drag threshold", () => {
  it("requires a deliberate downward movement", () => {
    expect(shouldDismissSheet(-100, 100)).toBe(false);
    expect(shouldDismissSheet(40, 50)).toBe(false);
    expect(shouldDismissSheet(60, 400)).toBe(false);
    expect(shouldDismissSheet(100, 1000)).toBe(true);
    expect(shouldDismissSheet(60, 80)).toBe(true);
    expect(shouldDismissSheet(60, 0)).toBe(false);
  });
});
