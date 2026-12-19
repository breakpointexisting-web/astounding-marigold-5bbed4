import { CarFront } from "lucide-react";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { PlateBadge } from "./ck-primitives";

export type DashboardVehiclePhoto = Parameters<typeof VehicleImage>[0]["vehicle"];

export function DashboardVehicle({ name, plate, photo, category, status }: {
  name: string;
  plate?: string;
  photo?: DashboardVehiclePhoto;
  category?: string;
  status?: string;
}) {
  const fallback = <CarFront size={17} strokeWidth={1.65} aria-hidden="true" />;
  return (
    <span className="dashboard-vehicle">
      <span className="dashboard-vehicle-photo" aria-hidden="true">
        {photo ? <VehicleImage key={`${photo.id}:${photo.updatedAt ?? ""}`} vehicle={photo} alt="" fallback={fallback} /> : fallback}
      </span>
      <span className="dashboard-vehicle-copy">
        <bdi className="dashboard-vehicle-name">{name}</bdi>
        {plate && <PlateBadge plate={plate} compact />}
        {category && <span>{category}</span>}
        {status && <span>{status}</span>}
      </span>
    </span>
  );
}
