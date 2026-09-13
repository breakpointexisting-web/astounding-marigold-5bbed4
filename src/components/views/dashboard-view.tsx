"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Car, CalendarCheck, Users, Wallet, Percent, CircleDot,
  ArrowUpRight, ArrowDownRight, Clock, AlertTriangle, ChevronRight,
  Wrench, CheckCircle2, FileText, CreditCard, Ban, TrendingUp, Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatMAD, formatNumber, formatDate, daysUntil, urgencyClass, urgencyLabel } from "@/lib/format";
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES } from "@/lib/constants";
import {
  Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
  CartesianGrid, PieChart, Pie, Cell,
} from "recharts";

interface DashboardData {
  kpis: {
    totalVehicles: number; availableVehicles: number; rentedVehicles: number;
    maintenanceVehicles: number; totalClients: number; activeReservations: number;
    pendingReservations: number; revenueThisMonth: number; tvaThisMonth: number;
    revenueDelta: number; occupancyRate: number; paymentsThisMonth: number;
    unpaidTotal: number; unpaidCount: number; signedContracts: number;
  };
  monthlyRevenue: { month: string; revenue: number; tva: number }[];
  byCategory: { name: string; count: number; color: string }[];
  maintenanceDue: Array<{
    id: string; type: string; title: string; scheduledDate: string; status: string;
    vehicle: { brand: string; model: string; plate: string };
  }>;
  activeRentals?: Array<{
    id: string; reference: string; endDate: string;
    vehicle: { brand: string; model: string; plate: string; imageUrl: string | null };
    client: { firstName: string; lastName: string; companyName: string | null; phone: string };
  }>;
}

type Tab = "dashboard" | "vehicles" | "reservations" | "maintenance" | "clients" | "invoices" | "blacklist";

export function DashboardView({ onNavigate }: { onNavigate?: (tab: Tab) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/dashboard");
        if (res.ok) { const json = await res.json(); if (!cancelled) setData(json); }
      } catch (e) { console.error(e); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-xl bg-muted lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  const { kpis } = data;
  const revenueUp = kpis.revenueDelta >= 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";

  // 4 KPI cards — Stripe-style flat premium
  const kpiCards = [
    {
      label: "Revenus du mois",
      value: formatMAD(kpis.revenueThisMonth),
      sub: `${revenueUp ? "+" : ""}${kpis.revenueDelta}% vs mois dernier`,
      icon: Wallet,
      accent: "text-success",
      bg: "bg-success/10",
      trend: revenueUp ? "up" : "down" as const,
      trendVal: `${Math.abs(kpis.revenueDelta)}%`,
    },
    {
      label: "Véhicules disponibles",
      value: formatNumber(kpis.availableVehicles),
      sub: `${kpis.totalVehicles} au total`,
      icon: CircleDot,
      accent: "text-info",
      bg: "bg-info/10",
    },
    {
      label: "Paiements reçus",
      value: formatMAD(kpis.paymentsThisMonth),
      sub: "Encaissé ce mois",
      icon: CreditCard,
      accent: "text-brass",
      bg: "bg-brass-soft",
    },
    {
      label: "Impayés",
      value: formatMAD(kpis.unpaidTotal),
      sub: `${kpis.unpaidCount} réservation(s)`,
      icon: Ban,
      accent: "text-brand",
      bg: "bg-brand-soft",
    },
  ];

  return (
    <div className="space-y-6">
      {/* === Hero header === */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{greeting}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Voici ce qui se passe avec votre flotte aujourd'hui · {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <Button onClick={() => onNavigate?.("reservations")} className="gap-2" size="lg">
          <Plus className="h-4 w-4" /> Nouvelle réservation
        </Button>
      </div>

      {/* === KPI cards — flat Stripe style === */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((kpi, idx) => (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.05 }}
          >
            <Card className="border-border/60 hover:border-border transition-colors hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", kpi.bg)}>
                    <kpi.icon className={cn("h-5 w-5", kpi.accent)} />
                  </div>
                  {kpi.trend && kpi.trendVal && (
                    <span className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold",
                      kpi.trend === "up" ? "bg-success/10 text-success" : "bg-brand-soft text-brand"
                    )}>
                      {kpi.trend === "up" ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                      {kpi.trendVal}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">{kpi.value}</p>
                <p className="mt-0.5 text-xs text-muted-foreground/80">{kpi.sub}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* === Retours prévus === */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-info/10">
              <Clock className="h-4 w-4 text-info" />
            </div>
            <div>
              <CardTitle className="text-base">Retours prévus</CardTitle>
              <CardDescription className="text-xs">Véhicules en location et temps restant</CardDescription>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => onNavigate?.("reservations")}>
            Voir tout <ChevronRight className="h-3 w-3" />
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {data.activeRentals && data.activeRentals.length > 0 ? (
            <div className="max-h-72 space-y-2 overflow-y-auto scrollbar-thin pr-1">
              {data.activeRentals.map((rental: any) => {
                const endDate = new Date(rental.endDate);
                const now = new Date();
                const diffMs = endDate.getTime() - now.getTime();
                const diffHours = Math.round(diffMs / (1000 * 60 * 60));
                const diffDays = Math.floor(diffHours / 24);
                const remainingHours = diffHours % 24;

                let timeLabel: string;
                let urgencyColor: string;
                let statusIcon: typeof Clock;

                if (diffMs < 0) {
                  timeLabel = `En retard de ${Math.abs(diffDays)}j ${Math.abs(remainingHours)}h`;
                  urgencyColor = "bg-brand-soft text-brand border-brand-border";
                  statusIcon = AlertTriangle;
                } else if (diffHours <= 6) {
                  timeLabel = `Dans ${diffHours}h`;
                  urgencyColor = "bg-warning/10 text-warning border-warning/25";
                  statusIcon = Clock;
                } else if (diffDays === 0) {
                  timeLabel = `Aujourd'hui dans ${remainingHours}h`;
                  urgencyColor = "bg-warning/10 text-warning border-warning/25";
                  statusIcon = Clock;
                } else {
                  timeLabel = `Dans ${diffDays}j ${remainingHours}h`;
                  urgencyColor = "bg-success/10 text-success border-success/25";
                  statusIcon = CheckCircle2;
                }

                const Icon = statusIcon;
                const clientName = rental.client.companyName || `${rental.client.firstName} ${rental.client.lastName}`;

                return (
                  <div key={rental.id} className="flex items-center gap-3 rounded-lg border border-border/50 p-3 transition-colors hover:bg-muted/40">
                    {/* Vehicle mini avatar */}
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {rental.vehicle.imageUrl ? (
                        <img src={rental.vehicle.imageUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Car className="h-5 w-5 text-muted-foreground/40" />
                      )}
                    </div>

                    {/* Vehicle + client info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-medium">
                          {rental.vehicle.brand} {rental.vehicle.model}
                        </p>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {rental.vehicle.plate}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {clientName} · {rental.client.phone}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Retour prévu : {formatDate(rental.endDate)} à {new Date(rental.endDate).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>

                    {/* Time remaining badge */}
                    <div className="shrink-0 text-right">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${urgencyColor}`}>
                        <Icon className="h-3 w-3" />
                        {timeLabel}
                      </span>
                      <p className="mt-1 text-[10px] text-muted-foreground">{rental.reference}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2 className="mb-2 h-8 w-8 text-success" />
              <p className="text-sm font-medium">Aucun véhicule en location</p>
              <p className="mt-1 text-xs text-muted-foreground">Tous les véhicules sont disponibles</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* === Charts row === */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
            <div>
              <CardTitle className="text-base">Évolution des revenus</CardTitle>
              <CardDescription className="text-xs">6 derniers mois — HT vs TVA (MAD)</CardDescription>
            </div>
            <Badge variant="secondary" className="gap-1">
              <Percent className="h-3 w-3" /> TVA 20%
            </Badge>
          </CardHeader>
          <CardContent className="pt-0">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.monthlyRevenue} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.12} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradTva" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.12} />
                    <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  formatter={(v: number) => formatMAD(v)}
                  contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "12px", fontSize: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}
                />
                <Area type="monotone" dataKey="revenue" name="Revenu HT" stroke="var(--chart-1)" strokeWidth={2} fill="url(#gradRev)" />
                <Area type="monotone" dataKey="tva" name="TVA collectée" stroke="var(--chart-2)" strokeWidth={2} fill="url(#gradTva)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Donut + légende */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Flotte par catégorie</CardTitle>
            <CardDescription className="text-xs">{kpis.totalVehicles} véhicules</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={data.byCategory} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} stroke="var(--card)" strokeWidth={2}>
                    {data.byCategory.map((_, i) => <Cell key={i} fill={data.byCategory[i].color} />)}
                  </Pie>
                  <Tooltip
                    formatter={(v: number, n: string) => { const pct = kpis.totalVehicles > 0 ? Math.round((v / kpis.totalVehicles) * 100) : 0; return [`${v} véhicule(s) · ${pct}%`, n]; }}
                    contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "12px", fontSize: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-2xl font-bold text-foreground">{kpis.totalVehicles}</p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Véhicules</p>
              </div>
            </div>
            <div className="mt-3 space-y-1.5">
              {data.byCategory.map((c) => {
                const pct = kpis.totalVehicles > 0 ? Math.round((c.count / kpis.totalVehicles) * 100) : 0;
                return (
                  <div key={c.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
                      <span className="text-muted-foreground">{c.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{c.count}</span>
                      <span className="text-[10px] text-muted-foreground/80 tabular-nums">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* === Bottom row: maintenance + fleet status === */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning/10">
                <AlertTriangle className="h-4 w-4 text-warning" />
              </div>
              <div>
                <CardTitle className="text-base">Maintenance à venir</CardTitle>
                <CardDescription className="text-xs">Échéances sous 30 jours</CardDescription>
              </div>
            </div>
            <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={() => onNavigate?.("maintenance")}>
              Voir tout <ChevronRight className="h-3 w-3" />
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="max-h-64 space-y-2 overflow-y-auto scrollbar-thin pr-1">
              {data.maintenanceDue.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Aucune maintenance à venir</p>
              ) : (
                data.maintenanceDue.map((m) => {
                  const days = daysUntil(m.scheduledDate);
                  const type = MAINTENANCE_TYPES[m.type as keyof typeof MAINTENANCE_TYPES];
                  const status = MAINTENANCE_STATUS[m.status as keyof typeof MAINTENANCE_STATUS];
                  return (
                    <div key={m.id} className="flex items-center gap-3 rounded-lg border border-border/50 p-3 transition-colors hover:bg-muted/40">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <Wrench className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium">{m.title}</p>
                          {status && <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium", status.color)}>{status.label}</span>}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{m.vehicle.brand} {m.vehicle.model} · {m.vehicle.plate} · {type?.label}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className={cn("inline-block rounded-full px-2 py-0.5 text-[10px] font-medium", urgencyClass(days))}>{urgencyLabel(days)}</span>
                        <p className="mt-1 text-[10px] text-muted-foreground/80">{formatDate(m.scheduledDate)}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">État de la flotte</CardTitle>
            <CardDescription className="text-xs">Répartition par statut</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="space-y-3">
              <FleetBar label="Disponibles" count={kpis.availableVehicles} total={kpis.totalVehicles} color="bg-success" />
              <FleetBar label="Loués" count={kpis.rentedVehicles} total={kpis.totalVehicles} color="bg-info" />
              <FleetBar label="En maintenance" count={kpis.maintenanceVehicles} total={kpis.totalVehicles} color="bg-warning" />
              <FleetBar label="Indisponibles" count={kpis.totalVehicles - kpis.availableVehicles - kpis.rentedVehicles - kpis.maintenanceVehicles} total={kpis.totalVehicles} color="bg-brand" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => onNavigate?.("vehicles")}>
                <Car className="h-3.5 w-3.5" /> Gérer flotte
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => onNavigate?.("clients")}>
                <Users className="h-3.5 w-3.5" /> {kpis.totalClients} clients
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* === Dépenses véhicules === */}
      <ExpensesSection />

      {/* Comptabilité */}
      <AccountingSection />
    </div>
  );
}

function FleetBar({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="flex items-center gap-2 text-muted-foreground"><span className={cn("h-2 w-2 rounded-full", color)} />{label}</span>
        <span className="font-semibold text-foreground">{count}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: "easeOut" }} className={cn("h-full rounded-full", color)} />
      </div>
    </div>
  );
}

// ============ Section Dépenses véhicules ============
function ExpensesSection() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/expenses/summary");
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) setData(json);
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  if (!data) {
    return <Card className="h-64 animate-pulse bg-muted" />;
  }

  const TYPE_COLORS: Record<string, string> = {
    fuel: "var(--warning)",
    insurance: "var(--chart-5)",
    maintenance: "var(--brass)",
    repair: "var(--brand)",
    registration: "var(--chart-5)",
    parking: "var(--success)",
    toll: "var(--brand-deep)",
    other: "var(--muted-foreground)",
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Dépenses par véhicule */}
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft">
              <Wallet className="h-4 w-4 text-brand" />
            </div>
            <div>
              <CardTitle className="text-base">Dépenses par véhicule</CardTitle>
              <CardDescription className="text-xs">{data.vehicleCount} véhicule(s) · {data.totalCount} dépense(s)</CardDescription>
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-brand">{formatMAD(data.grandTotalTTC)}</p>
            <p className="text-[10px] text-muted-foreground">Total TTC</p>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {data.byVehicle.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Aucune dépense enregistrée</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto scrollbar-thin pr-1">
              {data.byVehicle.map((item: any, idx: number) => {
                const pct = data.grandTotalTTC > 0 ? Math.round((item.totalTTC / data.grandTotalTTC) * 100) : 0;
                return (
                  <div key={idx} className="rounded-lg border border-border/50 p-3 hover:bg-muted/40 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <Car className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {item.vehicle?.brand} {item.vehicle?.model}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.vehicle?.plate} · {item.count} dépense(s) · {pct}% du total
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold text-brand">{formatMAD(item.totalTTC)}</p>
                        <p className="text-[10px] text-muted-foreground">HT {formatMAD(item.totalHT)}</p>
                      </div>
                    </div>
                    {/* Barre de progression */}
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-brand/70" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dépenses par type + stats */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Répartition par type</CardTitle>
          <CardDescription className="text-xs">Où va l'argent</CardDescription>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="space-y-2">
            {data.byType.map((t: any, idx: number) => {
              const pct = data.grandTotalTTC > 0 ? Math.round((t.totalTTC / data.grandTotalTTC) * 100) : 0;
              const color = TYPE_COLORS[t.type] || "var(--muted-foreground)";
              return (
                <div key={idx}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
                      {t.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{formatMAD(t.totalTTC)}</span>
                      <span className="text-[10px] text-muted-foreground">{pct}%</span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Total HT</p>
              <p className="text-sm font-bold">{formatMAD(data.grandTotalHT)}</p>
            </div>
            <div className="rounded-lg border border-brand-border bg-brand-soft p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Total TTC</p>
              <p className="text-sm font-bold text-brand">{formatMAD(data.grandTotalTTC)}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AccountingSection() {
  const [data, setData] = useState<any>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try { const res = await fetch("/api/accounting"); if (res.ok) { const j = await res.json(); if (!cancelled) setData(j); } } catch {}
    })();
    return () => { cancelled = true; };
  }, []);
  if (!data) return <Card className="h-64 animate-pulse bg-muted" />;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><Percent className="h-4 w-4 text-muted-foreground" />Comptabilité {data.year}</CardTitle>
              <CardDescription className="text-xs">TVA collectée et revenus par mois</CardDescription>
            </div>
            <Badge variant="secondary" className="gap-1"><TrendingUp className="h-3 w-3" /> {data.summary.invoiceCount} factures</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data.monthlyTVA} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gradTVA2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-4)" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="var(--chart-4)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradRev2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.12} />
                  <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => formatMAD(v)} contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "12px", fontSize: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.08)" }} />
              <Area type="monotone" dataKey="revenue" name="Revenu HT" stroke="var(--chart-1)" strokeWidth={2} fill="url(#gradRev2)" />
              <Area type="monotone" dataKey="tva" name="TVA collectée" stroke="var(--chart-4)" strokeWidth={2} fill="url(#gradTVA2)" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Synthèse fiscale</CardTitle>
          <CardDescription className="text-xs">Année {data.year}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-border p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Total HT</p>
              <p className="text-sm font-bold text-foreground">{formatMAD(data.summary.totalHT)}</p>
            </div>
            <div className="rounded-lg border border-success/25 bg-success/10 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">TVA 20%</p>
              <p className="text-sm font-bold text-success">{formatMAD(data.summary.totalTVA)}</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Total TTC</p>
              <p className="text-sm font-bold text-foreground">{formatMAD(data.summary.totalTTC)}</p>
            </div>
            <div className="rounded-lg border border-brand-border bg-brand-soft p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Impayés</p>
              <p className="text-sm font-bold text-brand">{formatMAD(data.summary.totalUnpaid)}</p>
            </div>
          </div>
          {data.topClients.length > 0 && (
            <div className="border-t border-border pt-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Top clients</p>
              <div className="space-y-1.5">
                {data.topClients.slice(0, 4).map((c: any, idx: number) => (
                  <div key={c.name} className="flex items-center gap-2 text-xs">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground">{idx + 1}</span>
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="font-semibold text-foreground">{formatMAD(c.totalTTC)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
