import { NextRequest } from "next/server";
import { financeAccess, financeResponse } from "@/lib/finance/access";
import { forecast, forecastInput } from "@/lib/finance/forecast";

export async function POST(req:NextRequest) {
  try {
    const parsed=forecastInput.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return financeResponse({error:"Période invalide."},400);
    const access=await financeAccess(req);
    if(!access.ok)return access.response;
    if(!access.agencies.some(a=>a.id===parsed.data.agencyId))return financeResponse({error:"Accès refusé."},403);
    return financeResponse(await forecast(access.userId,parsed.data));
  } catch { return financeResponse({error:"Prévisions indisponibles."},503); }
}
