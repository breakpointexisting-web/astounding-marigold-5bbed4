import { Prisma } from "@prisma/client";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { isCivilDate } from "@/lib/vehicle-finance";

export class FleetAgencyError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function agencyAssignment(body: Record<string, unknown>) {
  if (typeof body.agencyId !== "string" || !body.agencyId.trim() ||
      typeof body.agencyEffectiveOn !== "string" || !isCivilDate(body.agencyEffectiveOn) ||
      body.agencyEffectiveOn > dateDuJourMaroc()) {
    throw new FleetAgencyError(400, "Choisissez une agence et une date d’effet valide.");
  }
  return { agencyId: body.agencyId, effectiveOn: body.agencyEffectiveOn };
}

export async function recordAgency(
  tx: Prisma.TransactionClient, vehicleId: string, previousAgencyId: string | null,
  assignment: ReturnType<typeof agencyAssignment>, userId: string,
) {
  const allowed = await tx.agencyAccess.findMany({ where: { userId, agencyId: {
    in: [assignment.agencyId, ...(previousAgencyId ? [previousAgencyId] : [])],
  } }, select: { agencyId: true } });
  if (!allowed.some(a => a.agencyId === assignment.agencyId) ||
      (previousAgencyId && !allowed.some(a => a.agencyId === previousAgencyId))) {
    throw new FleetAgencyError(403, "Agence non autorisée.");
  }
  const current = (await tx.$queryRaw<{ agency_id: string; starts_on: string }[]>`
    SELECT agency_id, starts_on::text FROM finance.fleet_period WHERE vehicle_id=${vehicleId} AND ends_before IS NULL
  `)[0];
  if (current) {
    if (current.agency_id !== previousAgencyId) throw new FleetAgencyError(409, "Historique d’agence incohérent.");
    if (current.agency_id === assignment.agencyId) return;
    if (assignment.effectiveOn <= current.starts_on) throw new FleetAgencyError(400, "La date du transfert doit suivre le début de la période actuelle.");
    await tx.$executeRaw`UPDATE finance.fleet_period SET ends_before=${assignment.effectiveOn}::date
      WHERE vehicle_id=${vehicleId} AND ends_before IS NULL`;
  } else if (previousAgencyId && previousAgencyId !== assignment.agencyId) {
    throw new FleetAgencyError(409, "Renseignez la période de l’agence actuelle avant de transférer le véhicule.");
  }
  await tx.$executeRaw`INSERT INTO finance.fleet_period (vehicle_id,agency_id,starts_on,created_by)
    VALUES (${vehicleId},${assignment.agencyId},${assignment.effectiveOn}::date,${userId})`;
}
