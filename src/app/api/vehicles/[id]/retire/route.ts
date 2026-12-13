import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { dateDuJourMaroc, jourCivilMaroc, instantEnMaroc } from "@/lib/date-maroc";
import { FleetAgencyError } from "@/lib/finance/fleet";
import { logAction } from "@/lib/audit";
import { notifySitePublic } from "@/lib/site-revalidate";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const now = new Date();
  const today = dateDuJourMaroc(now);
  if (body?.effectiveOn !== today) return NextResponse.json({ error: "La sortie de flotte doit prendre effet aujourd’hui." }, { status: 400 });
  try {
    await db.$transaction(async tx => {
      const [vehicle] = await tx.$queryRaw<{ agencyId:string | null }[]>`
        SELECT "agencyId" FROM public."Vehicle" WHERE id=${id} FOR UPDATE
      `;
      if (!vehicle?.agencyId || !await tx.agencyAccess.findUnique({ where:{ userId_agencyId:{
        userId:auth.user.id, agencyId:vehicle.agencyId,
      } }, select:{agencyId:true} })) throw new FleetAgencyError(404,"Véhicule introuvable.");
      const conflicting = await tx.reservation.findFirst({ where:{
        vehicleId:id, OR:[{status:"active"},{status:{in:["confirmed","pending"]},endDate:{gte:instantEnMaroc(jourCivilMaroc(now))}}],
      }, select:{id:true} });
      if (conflicting) throw new FleetAgencyError(409,"Traitez les réservations en cours ou à venir avant la sortie de flotte.");
      const closed = await tx.$executeRaw`UPDATE finance.fleet_period SET ends_before=${today}::date
        WHERE vehicle_id=${id} AND agency_id=${vehicle.agencyId} AND ends_before IS NULL
          AND starts_on<${today}::date`;
      if (closed !== 1) throw new FleetAgencyError(409,"Aucune période ouverte antérieure à aujourd’hui.");
      await tx.vehicle.update({where:{id},data:{status:"out_of_service"}});
    });
    await logAction({ action:"update", entity:"vehicle", entityId:id, details:"Sortie de flotte" });
    notifySitePublic("vehicle.update");
    return NextResponse.json({ ok:true });
  } catch (e) {
    if (e instanceof FleetAgencyError) return NextResponse.json({error:e.message},{status:e.status});
    return NextResponse.json({error:"Sortie de flotte indisponible."},{status:503});
  }
}
