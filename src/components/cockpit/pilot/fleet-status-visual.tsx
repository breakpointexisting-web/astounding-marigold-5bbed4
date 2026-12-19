import type { FleetSlice } from "@/lib/cockpit/dashboard-types";
import { FLEET_STATUS_COLOR } from "@/lib/cockpit/fleet-rules";

export function fleetStatusColor(id: FleetSlice["id"]) {
  return id === "available" ? "var(--kpi-lime,#15966a)" : FLEET_STATUS_COLOR[id];
}

/** Visual-only slot. Keep exact counts and navigation in the surrounding summary. */
export function FleetStatusVisual({ fleet }: { fleet: readonly FleetSlice[] }) {
  return (
    <span className="pilot-fleet-visual" aria-hidden="true">
      {fleet.filter(({ count }) => count > 0).map(({ id, count }) => (
        <span key={id} data-fleet={id} style={{ flexGrow: count, backgroundColor: fleetStatusColor(id) }} />
      ))}
    </span>
  );
}
