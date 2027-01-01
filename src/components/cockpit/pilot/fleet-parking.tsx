import type { FleetSlice } from "@/lib/cockpit/dashboard-types";

/** Au-delà, les places deviennent illisibles : la barre proportionnelle prend le relais. */
export const PARKING_LIMIT = 28;

/** Le parc vu du ciel : une place par véhicule. Une voiture louée laisse sa place vide. */
export function FleetParking({ fleet }: { fleet: readonly FleetSlice[] }) {
  const bays = fleet.flatMap(slice => Array.from({ length: slice.count }, () => slice.id));
  return <span className="fleet-parking" aria-hidden="true"
    style={{ "--bays": bays.length > 14 ? Math.ceil(bays.length / 2) : Math.max(bays.length, 7) } as React.CSSProperties}>
    {bays.map((id, index) => <span key={index} className="fleet-bay" data-fleet={id} style={{ "--i": index } as React.CSSProperties}>
      <svg viewBox="0 0 22 40">
        <path className="car-mirror" d="M2.2 13.6 L.6 15 V16.6 H2.6 Z M19.8 13.6 L21.4 15 V16.6 H19.4 Z" />
        <path className="car-body" d="M6.2 1.6 H15.8 C18.4 1.6 19.6 3.6 19.7 6.4 L20 13 V33.4 C20 36.8 18.2 38.4 15.4 38.4 H6.6 C3.8 38.4 2 36.8 2 33.4 V13 L2.3 6.4 C2.4 3.6 3.6 1.6 6.2 1.6 Z" />
        <path className="car-glass" d="M4.4 14.6 C7.6 12 14.4 12 17.6 14.6 L16.2 18.8 C13.4 17.8 8.6 17.8 5.8 18.8 Z M5.9 29.6 C8.8 30.5 13.2 30.5 16.1 29.6 L17 33 C13.6 34.4 8.4 34.4 5 33 Z" />
        <path className="car-light" d="M4.4 4.6 L6.6 3.4 M17.6 4.6 L15.4 3.4" />
      </svg>
    </span>)}
  </span>;
}
