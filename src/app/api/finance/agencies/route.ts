import { NextRequest } from "next/server";
import { financeAccess, financeResponse } from "@/lib/finance/access";

export async function GET(req: NextRequest) {
  try {
    const purpose = req.nextUrl.searchParams.get("purpose");
    const access = await financeAccess(req, purpose === "fleet" || purpose === "fleet-edit" ? purpose : "report");
    return access.ok ? financeResponse({ items: access.agencies }) : access.response;
  } catch {
    return financeResponse({ error: "Agences indisponibles." }, 503);
  }
}
