import { describe, expect, it } from "vitest";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MobileFleetPlanning } from "@/components/cockpit/mobile-fleet-planning";
import { projectMobileDay } from "@/lib/cockpit/mobile-planning";
import { GANTT_LEGEND_ORDER, layoutFleetPlanning, planningWindow, type PlanningCalendar, type PlanningVehicle } from "@/lib/cockpit/fleet-planning";

const vehicle: PlanningVehicle = { id: "a", brand: "Dacia", model: "Logan", plate: "123-A-1", status: "available" };
const now = new Date("2026-12-29T12:00:00Z");
const { keys } = planningWindow(now, 0);
const event = (id: string, status: string, from: string, to: string): PlanningCalendar["events"][number] => ({ id, status, startDate: `${from}T12:00:00Z`, endDate: `${to}T12:00:00Z`, reference: id, vehicle, client: { name: "Test" } });

describe("aperçu mobile du planning", () => {
  const noop = () => {};
  const vehicles = [vehicle, { ...vehicle, id: "b", model: "Duster" }, { ...vehicle, id: "c", model: "Sandero" }];
  const rows = layoutFleetPlanning(vehicles, { events: [], blocks: [] }, keys, keys[0]);
  const props: ComponentProps<typeof MobileFleetPlanning> = {
    lang: "fr", keys, today: keys[0], selectedDay: 0, period: "29 déc. – 4 janv.",
    rows, filteredRows: rows, groups: [{ category: null, rows }],
    counts: {} as ComponentProps<typeof MobileFleetPlanning>["counts"], legendFilter: null,
    labels: Object.fromEntries(GANTT_LEGEND_ORDER.map(key => [key, { fr: key, ar: key }])) as ComponentProps<typeof MobileFleetPlanning>["labels"],
    search: "", expanded: false, remaining: 0, collapsed: new Set(),
    loading: false, restricted: false, failed: false, revalidating: false, mode: "day",
    onMode: noop, onSelectDay: noop, onWeek: noop, week: 0, onPickDate: noop,
    onSearch: noop, onStatus: noop, onReset: noop, onExpanded: noop, onCategory: noop,
    onOpen: noop, onGrid: noop, onExport: noop, onRetry: noop, onSegment: noop,
    eventFor: () => undefined, segmentStatus: () => "", segmentLabel: () => "",
    range: () => "", categoryLabel: () => "Sans catégorie",
  };

  it("shows at most two real vehicles and hides the full agenda initially", () => {
    const html = renderToStaticMarkup(createElement(MobileFleetPlanning, props));
    expect(html.match(/class="mobile-planning-preview-row"/g)).toHaveLength(2);
    expect(html).toContain("Logan");
    expect(html).toContain("Duster");
    expect(html.match(/class="mobile-timeline-days"/g)).toHaveLength(1);
    expect(html).toContain("Libre");
    expect(html).not.toContain("véhicules chargés");
    expect(html).toMatch(/class="mobile-planning-disclosure" aria-expanded="false"/);
    expect(html).toMatch(/class="mobile-planning-details" hidden=""/);
  });

  it("does not expose the preview when planning access is restricted", () => {
    const html = renderToStaticMarkup(createElement(MobileFleetPlanning, { ...props, restricted: true }));
    expect(html).not.toContain("mobile-planning-preview-row");
    expect(html).toContain("réservé aux personnes autorisées");
  });

  it("handles an empty fleet or a single vehicle without inventing rows", () => {
    const empty = renderToStaticMarkup(createElement(MobileFleetPlanning, { ...props, rows: [], filteredRows: [], groups: [] }));
    expect(empty).not.toContain("mobile-planning-preview-row");
    expect(empty).toContain("Aucun véhicule à afficher");
    const one = renderToStaticMarkup(createElement(MobileFleetPlanning, { ...props, rows: rows.slice(0, 1), filteredRows: rows.slice(0, 1), groups: [{ category: null, rows: rows.slice(0, 1) }] }));
    expect(one.match(/class="mobile-planning-preview-row"/g)).toHaveLength(1);
  });
});

describe("projection mobile du planning", () => {
  it("conserve les chevauchements et distingue départs, retours et locations en cours", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", keys[0], keys[3]), event("B", "confirmed", keys[1], keys[1])], blocks: [] }, keys, keys[0]);
    const day = projectMobileDay(rows, keys, 1);
    expect(day.departures.map(x => x.segment.id)).toContain("B");
    expect(day.returns.map(x => x.segment.id)).toContain("B");
    expect(day.ongoing.map(x => x.segment.id)).toContain("A");
    expect(rows[0].overlap).toBe(true);
  });
  it("ne transforme pas une réservation antérieure en nouveau départ", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", "2026-12-28", keys[2])], blocks: [] }, keys, keys[0]);
    expect(projectMobileDay(rows, keys, 0).departures).toHaveLength(0);
    expect(projectMobileDay(rows, keys, 2).returns.map(x => x.segment.id)).toEqual(["A"]);
  });
  it("conserve une immobilisation sans annoncer une disponibilité", () => {
    const rows = layoutFleetPlanning([{ ...vehicle, status: "maintenance" }], { events: [], blocks: [{ id: "X", reference: "X", vehicle, startDate: `${keys[1]}T12:00:00Z`, endDate: `${keys[6]}T12:00:00Z`, openEnded: true }] }, keys, keys[0]);
    expect(projectMobileDay(rows, keys, 2).unavailable.some(x => x.segment.id === "block-X")).toBe(true);
    expect(projectMobileDay(rows, keys, 7).unavailable).toHaveLength(0);
  });
  it("ne présente pas les cases libres comme des événements ou une preuve de disponibilité", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [], blocks: [] }, keys, keys[0]);
    expect(Object.values(projectMobileDay(rows, keys, 0)).flat()).toEqual([]);
    expect(Object.values(projectMobileDay([], keys, 0)).flat()).toEqual([]);
  });
  it("conserve un retour en retard sans le présenter comme un nouveau retour du jour", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", "2026-12-20", "2026-12-28")], blocks: [] }, keys, keys[0]);
    const day = projectMobileDay(rows, keys, 0);
    expect(day.late.some(x => x.segment.id === "late-A")).toBe(true);
    expect(day.returns).toHaveLength(0);
  });
});
