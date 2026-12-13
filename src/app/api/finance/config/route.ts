import { NextRequest } from "next/server";
import { financeAccess, financeResponse } from "@/lib/finance/access";
import { configInput, readConfig, saveConfig } from "@/lib/finance/config";

export async function POST(req:NextRequest) {
  try {
    const parsed=configInput.safeParse(await req.json().catch(()=>null));
    if (!parsed.success) return financeResponse({error:"Données invalides. Vérifiez les champs et la période."},400);
    const input=parsed.data;
    const access=await financeAccess(req,input.action==="read" ? "report" : "fleet-edit");
    if (!access.ok) return access.response;
    if (!access.agencies.some(a=>a.id===input.agencyId)) return financeResponse({error:"Accès refusé."},403);
    if (input.action==="read") {
      const data=await readConfig(input.agencyId,input.vehicleId,input.page);
      return data ? financeResponse(data) : financeResponse({error:"Véhicule introuvable."},404);
    }
    const saved=await saveConfig(access.userId,input);
    return saved ? financeResponse({ok:true},201) : financeResponse({error:"Véhicule, période ou dépense non disponible pour cette agence."},400);
  } catch {
    return financeResponse({error:"Enregistrement impossible. Vérifiez les périodes et les doublons."},409);
  }
}
