import { NextRequest } from "next/server";
import { handleFinance } from "@/lib/finance/handlers";

export function POST(req: NextRequest) { return handleFinance(req, "summary"); }
