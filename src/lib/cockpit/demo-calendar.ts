import { buildDemoPlanning, DEMO_VEHICLES } from "./dashboard-demo";

/**
 * Construit la réponse fictive de `/api/calendar` à partir du planning de démo.
 * Cette fonction ne touche ni à la base de données ni aux réservations réelles.
 */
export function buildDemoCalendarPayload(now: Date = new Date()) {
  const { calendar } = buildDemoPlanning(now);
  const vehicles = new Map(DEMO_VEHICLES.map(vehicle => [vehicle.plate, vehicle]));
  const vehicleFor = (plate: string) => {
    const vehicle = vehicles.get(plate);
    return {
      brand: vehicle?.brand ?? "Véhicule",
      model: vehicle?.model ?? "Démo",
      plate,
    };
  };

  return {
    events: calendar.events.map(event => ({
      id: event.id,
      reference: event.reference,
      status: event.status,
      startDate: event.startDate,
      endDate: event.endDate,
      days: Math.max(1, Math.round((Date.parse(event.endDate) - Date.parse(event.startDate)) / 86_400_000)),
      totalTTC: event.totalTTC ?? 0,
      paymentStatus: event.paymentStatus ?? "unpaid",
      vehicle: vehicleFor(event.vehicle.plate),
      client: event.client,
    })),
    blocks: calendar.blocks.map(block => ({
      id: block.id,
      reference: block.reference,
      startDate: block.startDate,
      endDate: block.endDate,
      openEnded: block.openEnded,
      active: true,
      vehicle: vehicleFor(block.vehicle.plate),
    })),
  };
}
