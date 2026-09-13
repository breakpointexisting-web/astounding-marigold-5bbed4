"use client";

import { useState } from "react";
import { DashboardView } from "@/components/views/dashboard-view";
import { VehiclesView } from "@/components/views/vehicles-view";
import { ReservationsView } from "@/components/views/reservations-view";
import { ClientsView } from "@/components/views/clients-view";
import { InvoicesView } from "@/components/views/invoices-view";
import { MaintenanceView } from "@/components/views/maintenance-view";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import * as M from "./mock-data";

/* ============================================================
   Aperçu de conception — page de démonstration hors base de données.
   Les composants réels sont rendus, alimentés par db/export/*.json
   via un stub de fetch. À retirer avant la mise en production.
   ============================================================ */

type Resp = { ok: boolean; status: number; json: () => Promise<unknown> };
const okJson = (data: unknown, status = 200): Resp => ({ ok: status < 400, status, json: async () => data });

const sum = (arr: Array<Record<string, unknown>>, key: string) =>
  arr.reduce((s, e) => s + (Number(e[key]) || 0), 0);
function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Resp> {
  const url = typeof input === "string" ? input : (input as { url: string }).url;
  const u = new URL(url, "http://localhost");
  const p = u.pathname;
  const q = (k: string) => u.searchParams.get(k);

  // Toute mutation : on simule un succès (l'aperçu est en lecture seule).
  if (init?.method && init.method !== "GET") {
    return Promise.resolve(okJson({ ok: true }));
  }

  if (p === "/api/dashboard") return Promise.resolve(okJson(M.DASHBOARD));
  if (p === "/api/expenses/summary") return Promise.resolve(okJson(M.EXPENSES_SUMMARY));
  if (p === "/api/accounting") return Promise.resolve(okJson(M.ACCOUNTING));
  if (p === "/api/categories") return Promise.resolve(okJson(M.CATEGORIES));

  if (p === "/api/vehicles") {
    const cat = q("categoryId");
    const list = cat && cat !== "all" ? M.VEHICLES.filter((v) => v.categoryId === cat) : M.VEHICLES;
    return Promise.resolve(okJson(list));
  }
  let m = p.match(/^\/api\/vehicles\/([^/]+)$/);
  if (m) return Promise.resolve(okJson(M.VEHICLES.find((v) => v.id === m![1]) || null));
  m = p.match(/^\/api\/vehicles\/([^/]+)\/expenses$/);
  if (m) {
    const list = M.EXPENSES.filter((e) => e.vehicleId === m![1]);
    return Promise.resolve(okJson({
      expenses: list,
      totalHT: sum(list, "amountHT"),
      totalTTC: sum(list, "amountTTC"),
      count: list.length,
    }));
  }

  if (p === "/api/reservations") {
    let list = M.RESERVATIONS;
    const clientId = q("clientId");
    const vehicleId = q("vehicleId");
    const status = q("status");
    const search = q("search")?.toLowerCase();
    if (clientId) list = list.filter((r) => r.clientId === clientId);
    if (vehicleId) list = list.filter((r) => r.vehicleId === vehicleId);
    if (status && status !== "all") list = list.filter((r) => r.status === status);
    if (search) list = list.filter((r) =>
      `${r.reference} ${r.client?.firstName ?? ""} ${r.client?.lastName ?? ""} ${r.vehicle?.plate ?? ""}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson(list));
  }
  m = p.match(/^\/api\/reservations\/([^/]+)$/);
  if (m) return Promise.resolve(okJson(M.RESERVATIONS.find((r) => r.id === m![1]) || null));

  if (p === "/api/clients") {
    let list = M.CLIENTS;
    const search = q("search")?.toLowerCase();
    if (search) list = list.filter((c) =>
      `${c.firstName} ${c.lastName} ${c.companyName ?? ""} ${c.email ?? ""}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson(list));
  }
  if (p === "/api/clients/blacklisted") return Promise.resolve(okJson(M.CLIENTS.filter((c) => c.blacklisted)));

  if (p === "/api/invoices") {
    let list = M.INVOICES;
    const status = q("status");
    if (status && status !== "all") list = list.filter((i) => i.status === status);
    return Promise.resolve(okJson(list));
  }

  if (p === "/api/maintenance") {
    let list = M.MAINTENANCE;
    const status = q("status");
    if (status && status !== "all") list = list.filter((r) => r.status === status);
    return Promise.resolve(okJson(list));
  }

  return Promise.resolve(okJson({ error: `mock non implémenté: ${p}` }, 404));
}

if (typeof window !== "undefined") {
  window.fetch = mockFetch as unknown as typeof fetch;
}

const TABS = [
  { id: "dashboard", label: "Tableau de bord" },
  { id: "vehicles", label: "Flotte" },
  { id: "reservations", label: "Réservations" },
  { id: "clients", label: "Clients" },
  { id: "invoices", label: "Factures" },
  { id: "maintenance", label: "Maintenance" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function DemoPage() {
  const [tab, setTab] = useState<TabId>("dashboard");

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-ink/10 bg-[#fdfbf6]">
              <img src="/logo-agence.png" alt="logo" className="h-full w-full object-cover" />
            </div>
            <div className="leading-tight">
              <p className="font-serif text-sm font-semibold">Aperçu de conception</p>
              <p className="text-[10px] text-muted-foreground">Données de démonstration · hors base de données</p>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-end gap-2">
            <ThemeToggle />
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 scrollbar-thin lg:px-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "shrink-0 border-b-2 px-3.5 py-2 text-sm font-medium transition-colors",
                tab === t.id
                  ? "border-brand text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 lg:px-6 lg:py-8">
        {tab === "dashboard" && <DashboardView onNavigate={(t) => setTab(t as TabId)} />}
        {tab === "vehicles" && <VehiclesView />}
        {tab === "reservations" && <ReservationsView />}
        {tab === "clients" && <ClientsView />}
        {tab === "invoices" && <InvoicesView />}
        {tab === "maintenance" && <MaintenanceView />}
      </main>

      <Toaster />
    </div>
  );
}
