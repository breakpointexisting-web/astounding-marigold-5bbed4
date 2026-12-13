import { NextRequest } from "next/server";
import { financeAccess, financeResponse } from "./access";
import { contributions, previousPeriod, readMonthly, readReport, reportInput, type SummaryRow } from "./report";

export async function handleFinance(req: NextRequest, kind: "summary" | "search" | "detail") {
  try {
    const access = await financeAccess(req);
    if (!access.ok) return access.response;
    const request = reportInput.safeParse(await req.json().catch(() => null));
    if (!request.success || (kind === "detail" && !request.data.vehicleId)) {
      return financeResponse({ error: "Filtres invalides." }, 400);
    }
    const input = { ...request.data, vehicleId: kind === "detail" ? request.data.vehicleId : undefined };
    if (!access.agencies.some(a => a.id === input.agencyId)) {
      return kind === "detail" ? financeResponse({ error: "Véhicule introuvable." }, 404) : financeResponse({ error: "Agence non autorisée." }, 403);
    }
    const data = await readReport(access.userId,input,kind);
    if (!data) return financeResponse({ error: "Véhicule introuvable." }, 404);
    if (kind === "summary") {
      const previous = await readReport(access.userId,{ ...input, period: previousPeriod(input.period) },kind);
      const current = data as SummaryRow;
      const prior = previous as SummaryRow | null;
      const { vehicles: _current, ...summary } = current;
      const { vehicles: _prior, ...comparison } = prior ?? {};
      void _current; void _prior;
      return financeResponse({ ...summary, previous: prior ? comparison : null, mode: input.mode,
        contributions: prior ? contributions(current,prior) : null });
    }
    if (kind === "detail" && input.page === 0) return financeResponse({ ...(data as object), monthly: await readMonthly(access.userId,input) });
    return financeResponse(data);
  } catch {
    return financeResponse({ error: "Rentabilité indisponible." }, 503);
  }
}
