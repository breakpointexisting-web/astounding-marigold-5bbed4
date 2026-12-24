import { describe, expect, it } from "vitest";
import { shouldOpenDemoPreview } from "@/lib/preview-access";

describe("accès à la démo dans les aperçus", () => {
  it("autorise le développement local et les déploiements Vercel preview", () => {
    expect(shouldOpenDemoPreview({ NODE_ENV: "development" })).toBe(true);
    expect(shouldOpenDemoPreview({ VERCEL_ENV: "development", NODE_ENV: "production" })).toBe(true);
    expect(shouldOpenDemoPreview({ VERCEL_ENV: "preview", NODE_ENV: "production" })).toBe(true);
  });

  it("refuse la redirection en production, y compris sur Vercel", () => {
    expect(shouldOpenDemoPreview({ NODE_ENV: "production" })).toBe(false);
    expect(shouldOpenDemoPreview({ VERCEL_ENV: "production", NODE_ENV: "production" })).toBe(false);
  });
});
