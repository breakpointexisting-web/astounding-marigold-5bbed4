import { NextRequest } from "next/server";
import { financeAccess, financeResponse } from "@/lib/finance/access";
import { goalsInput, getGoals, saveGoal } from "@/lib/finance/goals";

export async function POST(req:NextRequest) {
  try {
    const parsed=goalsInput.safeParse(await req.json().catch(()=>null));
    if (!parsed.success) return financeResponse({error:"Objectif invalide."},400);
    const input=parsed.data;
    const access=await financeAccess(req,input.action==="save" ? "fleet-edit" : "report");
    if (!access.ok) return access.response;
    if (!access.agencies.some(a=>a.id===input.agencyId)) return financeResponse({error:"Accès refusé."},403);
    if (input.action==="read") return financeResponse(await getGoals(input.agencyId,input.month,access.userId));
    const version=await saveGoal(access.userId,input);
    return version===null ? financeResponse({error:"Accès refusé."},403) : financeResponse({ok:true,version},201);
  } catch { return financeResponse({error:"Objectifs indisponibles."},503); }
}
