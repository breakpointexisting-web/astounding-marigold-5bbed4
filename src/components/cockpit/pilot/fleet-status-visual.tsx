import type { FleetSlice } from "@/lib/cockpit/dashboard-types";
import { FLEET_STATUS_COLOR } from "@/lib/cockpit/fleet-rules";
import { KPI_MOTION, useInstrumentMotion } from "./instrument-motion";

export function fleetStatusColor(id: FleetSlice["id"]) {
  return id === "available" ? "var(--kpi-lime,#15966a)" : FLEET_STATUS_COLOR[id];
}

const ORDER = ["available", "rented", "maintenance", "reserved", "out"] as const;
const fleetMotion = {
  entry: KPI_MOTION.fleetEntry,
  delay: KPI_MOTION.fleetDelay,
  update: KPI_MOTION.fleetUpdate,
  empty: (position: number[]) => position.every(weight => weight === 0),
  origin: (target: number[]) => target,
  paint(element: HTMLSpanElement, position: number[], reveal: number) {
    position.forEach((weight, index) => {
      const segment = element.children[index] as HTMLSpanElement;
      segment.style.flexGrow = String(weight);
      segment.toggleAttribute("data-filled", weight > 0);
    });
    element.toggleAttribute("data-revealing", reveal < 1);
    if (reveal < 1) element.style.setProperty("--fleet-conceal", `${(1 - reveal) * 100}%`);
    else element.style.removeProperty("--fleet-conceal");
  },
};

/** Visual only: normalized weights fill the track throughout nonempty updates. */
export function FleetStatusVisual({ fleet, context }: { fleet: readonly FleetSlice[]; context: string }) {
  const counts = ORDER.map(id => fleet.find(slice => slice.id === id)?.count ?? 0);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const motionRef = useInstrumentMotion(counts.map(count => total > 0 ? count / total : 0).join(","), context, fleetMotion);
  return (
    <span ref={motionRef} className="pilot-fleet-visual" aria-hidden="true">
      {ORDER.map((id, index) => (
        <span key={id} data-fleet={id} data-filled={counts[index] > 0 ? "" : undefined}
          style={{ flexGrow: counts[index] || undefined, backgroundColor: fleetStatusColor(id) }} />
      ))}
    </span>
  );
}
