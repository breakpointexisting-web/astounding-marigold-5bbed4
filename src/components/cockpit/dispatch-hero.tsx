"use client";
import {LedgerSeal} from "./operations-instruments";
import { Plus, RefreshCw } from "lucide-react";
import { greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

export function DispatchHero({snapshot, lang, onNew, onRefresh, pending, stale}: {
  snapshot: DashboardSnapshot; lang: Locale; onNew?: () => void; onRefresh?: () => void; pending?: boolean; stale?: boolean;
}) {
  const now = new Date(snapshot.now), fr = lang === "fr";
  return <header className="command-hero"><LedgerSeal/>
    <div><p>{snapshot.user.agency} · {todayLabel(now, lang)}</p><h1>{greetingFirst(snapshot.user.firstName, now, lang)}</h1></div>
    <div className="command-controls">{stale && <small>{fr ? "Données à actualiser" : "يجب تحديث البيانات"}</small>}
    {onNew && <button onClick={onNew}><Plus size={18}/>{fr ? "Nouvelle réservation" : "حجز جديد"}</button>}
    {onRefresh && <button disabled={pending} onClick={onRefresh} aria-label={fr ? "Actualiser" : "تحديث"}><RefreshCw size={16}/></button>}</div>
  </header>;
}
