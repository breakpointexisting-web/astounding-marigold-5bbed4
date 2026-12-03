import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const signature = read("src/app/signature-surfaces.css");
const vivid = read("src/app/vivid.css");
const dashboardComponents = read("src/components/cockpit/dashboard-components.tsx");
const invoicesView = read("src/components/views/invoices-view.tsx");

describe("dashboard component surface identities", () => {
  it("keeps the requested operational and finance roles in both light editions", () => {
    for (const role of [".dispatch-action-panel", ".fleet-planning", ".dispatch-movement-panel", ".dispatch-performance"]) {
      expect(signature).toContain(role);
      expect(vivid).toContain(role);
    }
    expect(signature).toContain("--signature-amber");
    expect(signature).toContain("--signature-sage");
    expect(signature).toContain("--signature-journal");
    expect(signature).toContain("--signature-ledger");
    expect(vivid).toContain("--vivid-priority-tone: var(--ds-warning-soft)");
    expect(vivid).toContain("--vivid-fleet-tone: var(--ds-forest-soft)");
    expect(vivid).toContain("--vivid-journal-tone: var(--ds-info-soft)");
    expect(vivid).toContain("--vivid-ledger-tone: var(--ds-success-soft)");
    expect(signature).toContain(".signature:not(.dark)");
    expect(vivid).toContain(".vivid:not(.dark)");
  });

  it("maps KPI surfaces and invoice figures using existing semantic data", () => {
    expect(dashboardComponents).toContain("data-kpi={kpi.id}");
    expect(invoicesView).toContain('<Card data-tone={tone} className="p-3">');
    for (const tone of ["revenue", "occupancy", "available", "unpaid", "active"]) {
      expect(signature).toContain(`[data-kpi=${tone}]`);
      expect(vivid).toContain(`[data-kpi=${tone}]`);
    }
    for (const tone of ["neutral", "success", "warning", "danger"]) {
      expect(signature).toContain(`[data-tone=${tone}] .h-amount-lg`);
      expect(vivid).toContain(`[data-tone=${tone}] .h-amount-lg`);
    }
  });
});
