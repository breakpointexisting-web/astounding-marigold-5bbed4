"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Car,
  CalendarCheck,
  Calendar,
  Wrench,
  Users,
  Menu,
  X,
  Bell,
  Search,
  Plus,
  Percent,
  ChevronRight,
  FileText,
  Ban,
  ShieldCheck,
  History,
  Gavel,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster } from "@/components/ui/sonner";
import { DashboardView } from "@/components/views/dashboard-view";
import { VehiclesView } from "@/components/views/vehicles-view";
import { ReservationsView } from "@/components/views/reservations-view";
import { MaintenanceView } from "@/components/views/maintenance-view";
import { ClientsView } from "@/components/views/clients-view";
import { InvoicesView } from "@/components/views/invoices-view";
import { BlacklistView } from "@/components/views/blacklist-view";
import { SettingsView } from "@/components/views/settings-view";
import { CalendarView } from "@/components/views/calendar-view";
import { AuditView } from "@/components/views/audit-view";
import { InfractionsView } from "@/components/views/infractions-view";
import { LanguageToggle } from "@/components/shared/language-toggle";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { useI18n } from "@/lib/i18n";
import { PERMISSIONS, type Role } from "@/lib/permissions";

type Tab = "dashboard" | "vehicles" | "reservations" | "calendar" | "maintenance" | "clients" | "invoices" | "blacklist" | "settings" | "audit" | "infractions";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  agency: string;
}

const ALL_NAV_ITEMS: { id: Tab; labelKey: string; icon: typeof LayoutDashboard; roles?: Role[]; groupKey: string }[] = [
  { id: "dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard, groupKey: "nav.group.overview" },
  { id: "vehicles", labelKey: "nav.vehicles", icon: Car, roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "reservations", labelKey: "nav.reservations", icon: CalendarCheck, roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "calendar", labelKey: "nav.calendar", icon: Calendar, roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "clients", labelKey: "nav.clients", icon: Users, groupKey: "nav.group.operations" },
  { id: "blacklist", labelKey: "nav.blacklist", icon: Ban, roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "invoices", labelKey: "nav.invoices", icon: FileText, roles: ["admin", "comptable"], groupKey: "nav.group.finance" },
  { id: "maintenance", labelKey: "nav.maintenance", icon: Wrench, roles: ["admin", "agent"], groupKey: "nav.group.management" },
  { id: "infractions", labelKey: "nav.infractions", icon: Gavel, roles: ["admin", "agent", "comptable"], groupKey: "nav.group.management" },
  { id: "settings", labelKey: "nav.settings", icon: ShieldCheck, roles: ["admin"], groupKey: "nav.group.management" },
  { id: "audit", labelKey: "nav.audit", icon: History, roles: ["admin"], groupKey: "nav.group.management" },
];

export default function Home() {
  const { t } = useI18n();
  // Utilisateur réel de la session (vérifiée par le middleware).
  // Le repli n'est utilisé que le temps du chargement.
  const [user, setUser] = useState<SessionUser>({
    id: "",
    email: "",
    name: "Administrateur",
    role: "admin",
    agency: "Casablanca",
  });

  // Charge l'utilisateur connecté ; redirige vers /login si la session a expiré.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.user) setUser(data.user);
      } catch {
        /* réseau indisponible : on garde le repli */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsCount, setAlertsCount] = useState(0);
  const [infractionsCount, setInfractionsCount] = useState(0);

  const userRole = user?.role as Role | undefined;
  const perms = userRole ? PERMISSIONS[userRole] : null;

  const NAV_ITEMS = ALL_NAV_ITEMS.filter(item => {
    if (!perms) return true;
    return perms.canView.includes(item.id);
  });

  const effectiveTab = perms && !perms.canView.includes(activeTab) ? "dashboard" : activeTab;

  // Charger les alertes au démarrage
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/dashboard", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setAlertsCount(data.maintenanceDue?.length || 0);
            // Badge Infractions : dossiers nécessitant une action (données DB).
            setInfractionsCount(data.infractions?.needsAction || 0);
          }
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const handleNavigate = (tab: Tab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const userInitials = (user.name || "AD")
    .split(" ")
    .map(w => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const activeLabel = t(NAV_ITEMS.find((i) => i.id === effectiveTab)?.labelKey || "nav.dashboard");

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar mobile overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar — panneau clair (blanc chaud) : texte graphite, actif rouge */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-[272px] flex-col border-r border-sidebar-border bg-sidebar transition-transform duration-300 lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Logo */}
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-white shadow-[0_1px_2px_rgba(23,23,23,0.08)] ring-1 ring-border">
              <img src="/logo-agence.png" alt="AHMED RED CARS" className="h-full w-full object-cover" />
            </div>
            <div>
              <h1 className="text-[13px] font-extrabold leading-tight tracking-tight text-sidebar-primary-foreground">
                AHMED<span className="text-brand"> RED </span>CARS
              </h1>
              <p className="text-[9.5px] font-medium tracking-wide text-sidebar-foreground/70">Agence de location · Maroc</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="h-px shrink-0 bg-sidebar-border" />

        {/* Navigation — grouped premium */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
          {(() => {
            const groups: string[] = [];
            NAV_ITEMS.forEach((item) => { if (!groups.includes(item.groupKey)) groups.push(item.groupKey); });
            return groups.map((group) => (
              <div key={group} className="mb-1">
                <p className="h-eyebrow px-3 pb-1.5 pt-3 text-muted-foreground/70">{t(group)}</p>
                {NAV_ITEMS.filter((i) => i.groupKey === group).map((item) => {
                  const Icon = item.icon;
                  const isActive = effectiveTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all duration-200",
                        isActive
                          ? // Actif : rouge signature sur fond rouge extrêmement léger
                            "bg-brand/[0.07] font-semibold text-brand"
                          : // Inactif : gris moyen, hover neutre
                            "font-medium text-ink-mute hover:bg-sidebar-accent hover:text-ink"
                      )}
                    >
                      {/* Liseré rouge — marqueur de position, signature de la marque */}
                      <span
                        className={cn(
                          "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-brand transition-all duration-200",
                          isActive ? "opacity-100" : "opacity-0"
                        )}
                      />
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0 transition-colors",
                          isActive ? "text-brand" : "text-muted-foreground/80 group-hover:text-ink-soft"
                        )}
                      />
                      <span className="flex-1 truncate text-left">{t(item.labelKey)}</span>
                      {item.id === "maintenance" && alertsCount > 0 && (
                        <span className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          "bg-brand/10 text-brand"
                        )}>{alertsCount}</span>
                      )}
                      {item.id === "infractions" && infractionsCount > 0 && (
                        <span className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          "bg-brand/10 text-brand"
                        )}>{infractionsCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ));
          })()}
        </nav>

        {/* Bandeau réglementaire — contexte discret, jamais une alerte */}
        <div className="border-t border-sidebar-border p-4">
          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-3">
            <div className="flex items-center gap-2">
              <Percent className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
              <span className="h-eyebrow">TVA Maroc 20%</span>
            </div>
            <p className="h-meta mt-1.5 leading-relaxed">
              Conformité fiscale appliquée automatiquement sur toutes les facturations.
            </p>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex min-h-screen flex-1 flex-col overflow-hidden lg:overflow-visible lg:pl-[272px]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/80 bg-card/90 px-4 backdrop-blur-md lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>

          {/* Fil d'ariane discret — desktop uniquement */}
          <div className="hidden items-center gap-1.5 text-sm text-muted-foreground lg:flex">
            <span className="font-medium text-foreground/70">AHMED RED CARS</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-foreground">{activeLabel}</span>
          </div>

          <div className="relative hidden max-w-md flex-1 md:block lg:ml-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher véhicule, client, réservation..."
              className="pl-9 bg-muted/50"
            />
          </div>

          <div className="flex flex-1 items-center justify-end gap-1.5 md:flex-none">
            {perms?.canView.includes("maintenance") && (
              <Button variant="ghost" size="icon" className="relative" onClick={() => handleNavigate("maintenance")}>
                <Bell className="h-4 w-4" />
                {alertsCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-brand-foreground">
                    {alertsCount}
                  </span>
                )}
              </Button>
            )}

            {/* Langue */}
            <LanguageToggle />

            {/* Thème clair / sombre */}
            <ThemeToggle />

            {/* Menu utilisateur */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 transition-colors hover:bg-accent">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-xs font-bold text-primary-foreground">
                    {userInitials}
                  </div>
                  <div className="hidden sm:block text-left">
                    <p className="text-xs font-semibold leading-tight">{user.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {perms?.label} · {user.agency || "Casablanca"}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold">{user.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">{user.email}</span>
                    <span className={cn("mt-1 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", perms?.color)}>
                      <ShieldCheck className="h-3 w-3" />
                      {perms?.label}
                    </span>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 pb-24 lg:p-8 lg:pb-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={effectiveTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              {effectiveTab === "dashboard" && <DashboardView onNavigate={handleNavigate} />}
              {effectiveTab === "vehicles" && <VehiclesView />}
              {effectiveTab === "reservations" && <ReservationsView />}
              {effectiveTab === "calendar" && <CalendarView />}
              {effectiveTab === "maintenance" && <MaintenanceView />}
              {effectiveTab === "clients" && <ClientsView />}
              {effectiveTab === "invoices" && <InvoicesView />}
              {effectiveTab === "blacklist" && <BlacklistView />}
              {effectiveTab === "settings" && <SettingsView />}
              {effectiveTab === "audit" && <AuditView />}
              {effectiveTab === "infractions" && <InfractionsView onNavigate={handleNavigate} />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Footer — desktop only */}
        <footer className="hidden lg:block border-t border-border bg-card/50 px-6 py-4 text-center text-xs text-muted-foreground">
          AHMED RED CARS · {t("nav.tva")}
        </footer>
      </div>

      {/* === Bottom Navigation — Mobile only ===
          Barre claire (blanc chaud), éléments neutres ; seul l'élément actif
          passe au rouge signature, légèrement plus fort. Le « + » central reste
          le point rouge de l'interface. */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex h-16 items-center justify-around border-t border-border bg-card/95 backdrop-blur-md lg:hidden">
        <button
          onClick={() => handleNavigate("dashboard")}
          aria-current={effectiveTab === "dashboard" ? "page" : undefined}
          className={cn("flex flex-col items-center gap-0.5 px-2 transition-colors", effectiveTab === "dashboard" ? "text-brand" : "text-muted-foreground")}
        >
          <LayoutDashboard className="h-5 w-5" />
          <span className={cn("text-[9px]", effectiveTab === "dashboard" ? "font-semibold" : "font-medium")}>{t("nav.dashboard")}</span>
        </button>
        {perms?.canView.includes("vehicles") && (
          <button
            onClick={() => handleNavigate("vehicles")}
            aria-current={effectiveTab === "vehicles" ? "page" : undefined}
            className={cn("flex flex-col items-center gap-0.5 px-2 transition-colors", effectiveTab === "vehicles" ? "text-brand" : "text-muted-foreground")}
          >
            <Car className="h-5 w-5" />
            <span className={cn("text-[9px]", effectiveTab === "vehicles" ? "font-semibold" : "font-medium")}>{t("nav.fleet")}</span>
          </button>
        )}
        {/* Central + button — véritable action principale */}
        {perms?.canView.includes("reservations") && (
          <button
            onClick={() => handleNavigate("reservations")}
            aria-label={t("nav.reservations")}
            className="flex h-12 w-12 -mt-4 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-[0_4px_12px_-2px_rgba(194,33,33,0.5)]"
          >
            <Plus className="h-6 w-6" />
          </button>
        )}
        {perms?.canView.includes("reservations") && (
          <button
            onClick={() => handleNavigate("reservations")}
            aria-current={effectiveTab === "reservations" ? "page" : undefined}
            className={cn("flex flex-col items-center gap-0.5 px-2 transition-colors", effectiveTab === "reservations" ? "text-brand" : "text-muted-foreground")}
          >
            <CalendarCheck className="h-5 w-5" />
            <span className={cn("text-[9px]", effectiveTab === "reservations" ? "font-semibold" : "font-medium")}>{t("nav.reservations")}</span>
          </button>
        )}
        {/* More menu */}
        <button
          onClick={() => setSidebarOpen(true)}
          className="flex flex-col items-center gap-0.5 px-2 text-muted-foreground transition-colors"
        >
          <Menu className="h-5 w-5" />
          <span className="text-[9px] font-medium">{t("nav.more")}</span>
        </button>
      </nav>

      <Toaster />
    </div>
  );
}
