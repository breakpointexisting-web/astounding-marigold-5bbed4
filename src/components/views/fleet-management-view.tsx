"use client";

import "./fleet-mobile.css";
import { todayWindow } from "@/lib/cockpit/dashboard-period";
import { translate, useI18n, type Lang , localizeApiError } from "@/lib/i18n";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CalendarDays,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Eye,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Tags,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageShell } from "@/components/ui/PageShell";
import { WorkspaceCommandBar, WorkspaceMetricStrip, WorkspacePageHeader, WorkspaceSearch } from "@/components/shared/workspace-register";
import { TypeIcon } from "@/components/shared/semantic-colors";
import { StatusChip } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { occupancyRate } from "@/lib/cockpit/dashboard-cockpit";
import { cn } from "@/lib/utils";
import {
  FUEL_TYPES,
  TRANSMISSION_TYPES,
  VEHICLE_STATUS,
} from "@/lib/constants";
import { effectiveVehicleRates } from "@/lib/booking-price";
import { formatDate, formatMAD, formatNumber } from "@/lib/format";
import { toast } from "@/lib/sonner-util";
import {
  CategoriesDialog,
  DocumentTile,
  VehicleFormDialog,
  type Category,
  type Vehicle,
} from "@/components/views/vehicles-view";
import { TasrihVehicleInfoBlock } from "@/components/views/tasrih-vehicle-info";
import { VehicleFinance } from "@/components/views/vehicle-finance";

const FLEET_CARD_GRID = "fleet-card-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

type FleetViewMode = "grid" | "table";
type MileageSort = "asc" | "desc" | null;
type FleetStatusFilter = string;

/* Plaques : `PlateBadge` canonique (`cockpit/ck-primitives.tsx`, 3 cellules
   numéro | lettre | préfecture, toujours LTR) — phase 4, étape 1.
   L'ancienne pastille unique `PLATE_CHIP_CLASS` est supprimée. */

function effectivePrice(vehicle: Vehicle) {
  return vehicle.priceDay ?? vehicle.category?.basePriceDay ?? 0;
}

function activeRentalEnd(vehicle: Vehicle) {
  return vehicle.reservations?.find(r => r.status === "active" && r.endDate)?.endDate;
}

function availabilityLabel(vehicle: Vehicle, lang: Lang) {
  if (vehicle.status === "rented") {
    const end = activeRentalEnd(vehicle);
    if (end) {
      const dayMonth = new Intl.DateTimeFormat(lang === "ar" ? "ar-MA-u-nu-latn" : "fr-MA", { day: "2-digit", month: "2-digit" }).format(new Date(end));
      return translate("fleet.rented_until", lang).replace("{date}", dayMonth);
    }
    return translate("fleet.return_unknown", lang);
  }
  if (vehicle.status === "maintenance" || vehicle.status === "out_of_service") return translate("fleet.unavailable", lang);
  if (vehicle.status === "reserved") return translate("fleet.upcoming_reservation", lang);
  return translate("fleet.available_now", lang);
}

function fuelLabel(value: string, lang: Lang) {
  return Object.hasOwn(FUEL_TYPES, value) ? translate(`fuel.${value}`, lang) : value;
}

function transmissionLabel(value: string, lang: Lang) {
  return Object.hasOwn(TRANSMISSION_TYPES, value) ? translate(`transmission.${value}`, lang) : value;
}

function vehicleCount(count: number, lang: Lang) {
  return translate(count === 1 ? "fleet.count_one" : "fleet.count_many", lang).replace("{count}", formatNumber(count));
}

function vehicleLabel(key: string, name: string, plate: string, lang: Lang) {
  return translate(key, lang).replace("{name}", `\u2068${name}\u2069`).replace("{plate}", `\u2068${plate}\u2069`);
}

export function FleetManagementView({
  canDelete = false,
  initialSearch,
  initialStatus,
  initialVehicleId,
  onCreateReservation,
  onOpenReservation,
  onScheduleMaintenance,
  createFormIntent,
  onCreateFormIntentHandled,
}: {
  canDelete?: boolean;
  initialStatus?: import("@/lib/cockpit/dashboard-types").FleetSlice["id"];
  initialSearch?: { query: string; nonce: number };
  initialVehicleId?: string;
  onCreateReservation?: (vehicleId: string) => void;
  onOpenReservation?: (reservationId: string) => void;
  onScheduleMaintenance?: (vehicleId: string) => void;
  /**
   * Ouverture directe du formulaire d'ajout de véhicule, demandée depuis
   * n'importe quelle section (bouton « + » de la barre de navigation mobile).
   * Appliquée une seule fois par `nonce`.
   */
  createFormIntent?: { nonce: number } | null;
  onCreateFormIntentHandled?: () => void;
} = {}) {
  const { t: trUi, lang } = useI18n();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useNavigationReady(!loading);
  const [search, setSearch] = useInitialSearch(initialSearch);
  const [statusFilter, setStatusFilter] = useState<FleetStatusFilter>(initialStatus === "out" ? "out_of_service" : initialStatus ?? "all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [fuelFilter, setFuelFilter] = useState("all");
  const [transmissionFilter, setTransmissionFilter] = useState("all");
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 1200]);
  const [mileageRange, setMileageRange] = useState<[number, number]>([0, 100000]);
  const [viewMode, setViewMode] = useState<FleetViewMode>("table");
  const [mobileViewMode, setMobileViewMode] = useState<"list" | "cards">("list");
  const [sortMileage, setSortMileage] = useState<MileageSort>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterTriggerRef = useRef<HTMLButtonElement>(null);
  const detailRequest = useRef(0);
  const [openingVehicleId, setOpeningVehicleId] = useState<string | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const detailTriggerRef = useRef<HTMLElement | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const deleteRequestRef = useRef(0);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [deleteCounts, setDeleteCounts] = useState({ reservations: 0, maintenanceRecords: 0, expenses: 0, financialRecords: 0 });
  const [deleting, setDeleting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  // Garde-fou de l'intention « ouvrir le formulaire » (bouton « + » mobile) :
  // une même intention (nonce) n'est appliquée qu'une fois.
  const createFormHandledRef = useRef<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [vehiclesResponse, categoriesResponse] = await Promise.all([
        fetch("/api/vehicles"),
        fetch("/api/categories"),
      ]);
      if (!vehiclesResponse.ok) throw new Error("Chargement de la flotte impossible");
      const vehicleData = await vehiclesResponse.json();
      if (!Array.isArray(vehicleData)) throw new Error("Réponse flotte invalide");
      setVehicles(vehicleData);
      if (categoriesResponse.ok) {
        const categoryData = await categoriesResponse.json();
        setCategories(Array.isArray(categoryData) ? categoryData : []);
      }
    } catch (error) {
      console.error("Erreur de chargement de la flotte", error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; void loadData(); return; }
    const timer = window.setTimeout(() => { void loadData(); }, 80);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  // Demande d'ouverture du formulaire d'ajout (bouton « + » mobile) : même
  // chemin que le bouton desktop « Ajouter un véhicule » → `addVehicle()`.
  useEffect(() => {
    if (!createFormIntent || createFormHandledRef.current === createFormIntent.nonce) return;
    createFormHandledRef.current = createFormIntent.nonce;
    setEditingVehicle(null);
    setShowForm(true);
    onCreateFormIntentHandled?.();
  }, [createFormIntent, onCreateFormIntentHandled]);

  const statusCounts = useMemo(() => ({
    available: vehicles.filter((vehicle) => vehicle.status === "available").length,
    rented: vehicles.filter((vehicle) => vehicle.status === "rented").length,
    maintenance: vehicles.filter((vehicle) => vehicle.status === "maintenance").length,
    outOfService: vehicles.filter((vehicle) => vehicle.status === "out_of_service").length,
  }), [vehicles]);

  const filteredVehicles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr-MA");
    const result = vehicles.filter((vehicle) => {
      const searchText = [vehicle.brand, vehicle.model, vehicle.plate, vehicle.year, vehicle.color, vehicle.category?.name]
        .filter(Boolean).join(" ").toLocaleLowerCase("fr-MA");
      const price = effectivePrice(vehicle);
      return (
        (!query || searchText.includes(query)) &&
        (statusFilter === "all" || vehicle.status === statusFilter) &&
        (categoryFilter === "all" || vehicle.categoryId === categoryFilter) &&
        (fuelFilter === "all" || vehicle.fuelType === fuelFilter) &&
        (transmissionFilter === "all" || vehicle.transmission === transmissionFilter) &&
        price >= priceRange[0] && price <= priceRange[1] &&
        vehicle.mileage >= mileageRange[0] && vehicle.mileage <= mileageRange[1]
      );
    });
    if (sortMileage) result.sort((a, b) => sortMileage === "asc" ? a.mileage - b.mileage : b.mileage - a.mileage);
    return result;
  }, [vehicles, search, statusFilter, categoryFilter, fuelFilter, transmissionFilter, priceRange, mileageRange, sortMileage]);

  const activeAdvancedFilters = Number(fuelFilter !== "all") + Number(transmissionFilter !== "all") +
    Number(priceRange[0] > 0 || priceRange[1] < 1200) + Number(mileageRange[0] > 0 || mileageRange[1] < 100000);
  const activeFilterCount = Number(statusFilter !== "all") + Number(categoryFilter !== "all") + activeAdvancedFilters;
  const hasActiveFilterOrSearch = Boolean(search) || activeFilterCount > 0;
  // Même règle que le tableau de bord (occupancyRate) : loués / flotte hors
  // maintenance et hors service. Un seul calcul, pas de second dénominateur.
  const usableVehicles = vehicles.length - statusCounts.maintenance - statusCounts.outOfService;
  const occupancy = occupancyRate({ rented: statusCounts.rented, maintenance: statusCounts.maintenance, outOfService: statusCounts.outOfService, total: vehicles.length });

  const otherVehicleCount = vehicles.length - statusCounts.available - statusCounts.rented - statusCounts.maintenance;
  const statCards = [
    { key: "all", label: trUi("fleet.total"), count: vehicles.length, tone: "neutral" },
    { key: "available", label: trUi("status.available"), count: statusCounts.available, tone: "success" },
    { key: "rented", label: trUi("status.rented"), count: statusCounts.rented, tone: "info" },
    { key: "maintenance", label: trUi("status.maintenance"), count: statusCounts.maintenance, tone: "warning" },
  ] as const;

  const handleView = useCallback(async (vehicleId: string) => {
    const trigger = document.activeElement;
    const request = ++detailRequest.current;
    setOpeningVehicleId(vehicleId);
    try {
      const response = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}`);
      if (!response.ok) throw new Error("Fiche introuvable");
      const detail = await response.json();
      if (request !== detailRequest.current) return;
      detailTriggerRef.current = trigger instanceof HTMLElement ? trigger : null;
      setSelectedVehicle(detail);
      setDetailOpen(true);
    } catch {
      if (request === detailRequest.current) toast.error(trUi("message.impossible_de_charger_le_detail_du_vehicule_f29f4a"));
    } finally {
      if (request === detailRequest.current) setOpeningVehicleId(null);
    }
  }, []);

  useEffect(() => {
    if (!initialVehicleId) return;
    const frame = requestAnimationFrame(() => void handleView(initialVehicleId));
    return () => {
      cancelAnimationFrame(frame);
      detailRequest.current++;
    };
  }, [initialVehicleId, handleView]);

  const requestDelete = async (vehicle: Vehicle) => {
    const request = ++deleteRequestRef.current;
    deleteTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let counts = { reservations: 0, maintenanceRecords: 0, expenses: 0, financialRecords: 0 };
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}`);
      if (response.ok) {
        const detail = await response.json();
        counts = {
          reservations: detail._count?.reservations ?? detail.reservations?.length ?? 0,
          maintenanceRecords: detail._count?.maintenanceRecords ?? detail.maintenanceRecords?.length ?? 0,
          expenses: detail._count?.expenses ?? 0,
          financialRecords: (detail._count?.rentalPayments ?? 0) + (detail.credit ? 1 : 0),
        };
      }
    } catch {
      // The API still checks for linked records before an unforced deletion.
    }
    if (request !== deleteRequestRef.current) return;
    setDeleteCounts(counts);
    setVehicleToDelete(vehicle);
  };

  const confirmDelete = async () => {
    if (!vehicleToDelete) return;
    setDeleting(true);
    try {
      const linkedCount = deleteCounts.reservations + deleteCounts.maintenanceRecords + deleteCounts.expenses;
      const response = await fetch(`/api/vehicles/${vehicleToDelete.id}${linkedCount ? "?force=1" : ""}`, { method: "DELETE" });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        if (response.status === 409 && error?.code === "LINKED_RECORDS" && error.counts) {
          setDeleteCounts(error.counts);
        }
        toast.error(localizeApiError(error?.error, lang) || trUi("message.erreur_lors_de_la_suppression"));
        return;
      }
      toast.success(linkedCount ? trUi("message.vehicule_et_historique_supprimes") : trUi("message.vehicule_supprime"));
      setVehicleToDelete(null);
      setSelectedVehicle(null);
      void loadData();
    } catch {
      toast.error(trUi("message.erreur_reseau_la_suppression_n_a_pas_abouti"));
    } finally {
      setDeleting(false);
    }
  };

  const updateVehicleStatus = async (vehicle: Vehicle, status: string) => {
    setSavingStatus(true);
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        toast.error(localizeApiError(error?.error, lang) || trUi("message.le_statut_du_vehicule_n_a_pas_pu_etre_modifie"));
        return;
      }
      toast.success(trUi(status === "out_of_service" ? "fleet.immobilized" : "message.vehicule_mis_en_maintenance"));
      setDetailOpen(false);
      await loadData();
    } catch {
      toast.error(trUi("message.erreur_reseau_lors_de_la_mise_a_jour_du_vehicule"));
    } finally {
      setSavingStatus(false);
    }
  };

  const syncPublicSite = async () => {
    setSyncing(true);
    try {
      const response = await fetch("/api/site-public/sync", { method: "POST" });
      if (!response.ok) throw new Error("Synchronisation indisponible");
      const result = await response.json();
      if (!result.configured) {
        toast.info(trUi("action.sync_unconfigured"));
      } else {
        const successful = (result.results || []).filter((item: any) => item.ok).length;
        if (successful === (result.results || []).length && successful > 0) toast.success(trUi("action.sync_success").replace("{done}", String(successful)).replace("{total}", String(result.results.length)));
        else toast.error(trUi("action.sync_partial").replace("{done}", String(successful)).replace("{total}", String(result.results.length)));
      }
    } catch {
      toast.error(trUi("message.erreur_reseau_pendant_la_synchronisation_e1093a"));
    } finally {
      setSyncing(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setFuelFilter("all");
    setTransmissionFilter("all");
    setPriceRange([0, 1200]);
    setMileageRange([0, 100000]);
    setSortMileage(null);
  };

  const addVehicle = () => {
    setEditingVehicle(null);
    setShowForm(true);
  };

  const createReservation = (vehicle: Vehicle) => {
    setSelectedVehicle(null);
    if (onCreateReservation) onCreateReservation(vehicle.id);
    else toast.info("Ouvrez l'onglet Réservations pour poursuivre.");
  };

  return (
    <PageShell
      className="workspace-register fleet-workspace min-h-full text-ck-ink lg:pb-3"
      header={
        <WorkspacePageHeader
          className="fleet-desktop-header"
          title={<><span className="lg:hidden">{trUi("nav.vehicles")}</span><span className="hidden lg:inline">{trUi("ui.flotte_de_vehicules")}</span></>}
          category={trUi("workspace.category.fleet")}
          count={!loading && (!loadError || vehicles.length > 0) ? vehicleCount(vehicles.length, lang) : undefined}
          actions={<>
            <div className="hidden lg:block">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" aria-label={trUi("ui.actions_de_la_flotte")} aria-busy={syncing}>
                    <MoreHorizontal /> {trUi("ui.actions")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setShowCategories(true)}><Tags /> {trUi("ui.tarifs_categories")}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void syncPublicSite()} disabled={syncing}>
                    <RefreshCw /> {syncing ? "Synchronisation…" : "Synchroniser le site public"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Button type="button" variant="brand" onClick={addVehicle} aria-label={trUi("ui.ajouter_un_vehicule")}>
              <Plus className="size-4" />
              <span className="lg:hidden">{trUi("workspace.new_vehicle")}</span><span className="hidden lg:inline">{trUi("ui.ajouter_un_vehicule")}</span>
            </Button>
          </>}
        />
      }
    >

      <WorkspaceMetricStrip label={trUi("ui.indicateurs_de_la_flotte")} busy={loading} items={[
        ...statCards.map(stat => ({
          id: stat.key, label: stat.label, tone: stat.tone,
          value: (loading || loadError) && !vehicles.length ? "—" : formatNumber(stat.count),
          selected: statusFilter === stat.key,
          onSelect: () => setStatusFilter(statusFilter === stat.key ? "all" : stat.key),
        })),
        {
          id: "occupancy", label: trUi("ui.taux_d_occupation"),
          value: (loading || loadError) && !vehicles.length ? "—" : `${occupancy} %`,
          note: !loading && !loadError ? trUi("fleet.occupied_count").replace("{rented}", formatNumber(statusCounts.rented)).replace("{total}", formatNumber(usableVehicles)) : undefined,
        },
      ]} />

      {loadError && vehicles.length > 0 && (
        <div role="alert" className="dispatch-results-summary rounded-lg border border-ck-line bg-ck-surface px-3 py-2">
          {trUi("ui.derniere_flotte_chargee_affichee")}
          <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>{trUi("ui.reessayer")}</Button>
        </div>
      )}

      <WorkspaceCommandBar className="fleet-mobile-command" label={trUi("ui.commandes_du_registre")}>
        <div className="fleet-mobile-title">
          <h1>{trUi("nav.vehicles")}</h1>
          {(!loading && !loadError || vehicles.length > 0) && <p>{vehicleCount(vehicles.length, lang)} · {lang === "ar" ? "الإشغال" : "occupation"} <bdi>{occupancy} %</bdi></p>}
        </div>
        {vehicles.length > 0 && <div className="fleet-mobile-distribution" role="img"
          aria-label={statCards.slice(1).map(stat => `${stat.label} : ${formatNumber(stat.count)}`).concat(
            otherVehicleCount > 0
              ? [`${lang === "ar" ? "أخرى" : "Autres"} : ${formatNumber(otherVehicleCount)}`] : []
          ).join(" · ")}>
          {statCards.slice(1).map(stat => stat.count > 0 && <span key={stat.key} data-status={stat.key} style={{ flexGrow: stat.count }} />)}
          {otherVehicleCount > 0 &&
            <span data-status="other" style={{ flexGrow: otherVehicleCount }} />}
        </div>}
        <WorkspaceSearch value={search} onChange={setSearch} label={trUi("ui.rechercher_un_vehicule")}
          placeholder={trUi("workspace.search.fleet")} clearLabel={trUi("workspace.clear_search")} />
          <Button ref={filterTriggerRef} type="button" variant="outline" onClick={() => setFilterSheetOpen(true)} className="workspace-filter-trigger"
            aria-label={trUi("ui.ouvrir_les_filtres_avances")} aria-description={activeFilterCount ? `${trUi("ui.filtres")} : ${formatNumber(activeFilterCount)}` : undefined} aria-haspopup="dialog">
            <SlidersHorizontal /> <span className="fleet-filter-label">{trUi("ui.filtres")}</span>
            {activeFilterCount > 0 && <span className="workspace-filter-count">{formatNumber(activeFilterCount)}</span>}
          </Button>
          <div role="group" aria-label={trUi("ui.affichage_de_la_flotte_au_bureau")} className="workspace-view-switch hidden lg:flex"
            onKeyDown={event => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const next = viewMode === "grid" ? "table" : "grid";
              setViewMode(next);
              event.currentTarget.querySelector<HTMLButtonElement>(`[data-view="${next}"]`)?.focus();
            }}>
            <Button data-view="grid" type="button" variant="ghost" aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")} className={cn(viewMode === "grid" && "bg-surface-card text-ck-ink")}><LayoutGrid /> {trUi("fleet.showroom")}</Button>
            <Button data-view="table" type="button" variant="ghost" aria-pressed={viewMode === "table"} onClick={() => setViewMode("table")} className={cn(viewMode === "table" && "bg-surface-card text-ck-ink")}><List /> {trUi("ui.tableau")}</Button>
          </div>
          <div role="group" aria-label={trUi("ui.affichage_de_la_flotte")} className="workspace-view-switch workspace-mobile-switch flex lg:hidden">
            <Button aria-label={trUi("ui.liste")} type="button" variant="ghost" size="sm" aria-pressed={mobileViewMode === "list"} onClick={() => setMobileViewMode("list")}
              className={cn(mobileViewMode === "list" && "bg-surface-card text-ck-ink")}><List /> <span>{trUi("ui.liste")}</span></Button>
            <Button aria-label={trUi("fleet.showroom")} type="button" variant="ghost" size="sm" aria-pressed={mobileViewMode === "cards"} onClick={() => setMobileViewMode("cards")}
              className={cn(mobileViewMode === "cards" && "bg-surface-card text-ck-ink")}><LayoutGrid /> <span>{trUi("fleet.showroom")}</span></Button>
          </div>
      </WorkspaceCommandBar>
      {(!loading || vehicles.length > 0) && (!loadError || vehicles.length > 0) &&
        <div className="fleet-mobile-chips" role="group" aria-label={trUi("ui.indicateurs_de_la_flotte")}>
          {statCards.map(stat => <button key={stat.key} type="button" aria-pressed={statusFilter === stat.key}
            data-status={stat.key} onClick={() => setStatusFilter(statusFilter === stat.key ? "all" : stat.key)}>
            {stat.key === "all" ? (lang === "ar" ? "الكل" : "Tous") : stat.key === "available" ? (lang === "ar" ? stat.label : "Disponibles") : stat.key === "rented" ? (lang === "ar" ? stat.label : "Loués") : stat.label} <bdi>{formatNumber(stat.count)}</bdi>
          </button>)}
        </div>}

      <div className="workspace-result-note" data-fleet-quiet={!hasActiveFilterOrSearch && !loading && !openingVehicleId || undefined}>
        <p role="status">
          {openingVehicleId ? trUi("fleet.loading_detail") : loading ? trUi("fleet.loading_fleet") :
            <>{vehicleCount(filteredVehicles.length, lang)}{filteredVehicles.length !== vehicles.length ? ` ${trUi("fleet.of_total").replace("{count}", formatNumber(vehicles.length))}` : ""}</>}
        </p>
        {hasActiveFilterOrSearch && (
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><RotateCcw /> {trUi("ui.reinitialiser")}</Button>
        )}
      </div>


      {loading ? (
        <>
          <div className={cn(FLEET_CARD_GRID, mobileViewMode === "list" && "hidden lg:grid")}>
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="fleet-card-skeleton rounded-card" />)}
          </div>
          {mobileViewMode === "list" && <div className="grid gap-3 lg:hidden">
            {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-28 rounded-card" />)}
          </div>}
        </>
      ) : loadError && vehicles.length === 0 ? (
        <div role="alert">
          <EmptyState icon="alert" title={trUi("ui.flotte_indisponible")}
            description={trUi("ui.impossible_de_charger_les_vehicules_verifiez_votre_connexion")}
            action={<Button type="button" variant="outline" onClick={() => void loadData()}>{trUi("ui.reessayer")}</Button>} />
        </div>
      ) : filteredVehicles.length === 0 ? (
        <EmptyState
          icon="vehicle"
          title={vehicles.length === 0 ? trUi("fleet.empty_title") : trUi("fleet.no_results")}
          description={vehicles.length === 0 ? trUi("fleet.empty_description") : trUi("fleet.no_results_description")}
          action={
            <Button type="button" onClick={vehicles.length === 0 ? addVehicle : clearFilters} className="gap-2">
              {vehicles.length === 0 ? <><Plus className="size-4" /> {trUi("ui.ajouter_un_vehicule")}</> : <><RotateCcw className="size-4" /> {trUi("ui.effacer_les_filtres")}</>}
            </Button>
          }
          className="fleet-empty"
        />
      ) : (
        <>
          <div className="fleet-mobile-list lg:hidden" data-view={mobileViewMode}>
            {filteredVehicles.map(vehicle => <FleetVehicleRow key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle.id)}
              onEdit={() => { setEditingVehicle(vehicle); setShowForm(true); }} onDelete={canDelete ? () => void requestDelete(vehicle) : undefined}
              onReserve={onCreateReservation ? () => createReservation(vehicle) : undefined} onOpenReservation={onOpenReservation} />)}
          </div>
          {viewMode === "grid" && (
            <div className={cn(FLEET_CARD_GRID, "hidden lg:grid")}>
              {filteredVehicles.map(vehicle => <FleetVehicleCard key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle.id)}
                onEdit={() => { setEditingVehicle(vehicle); setShowForm(true); }} />)}
            </div>
          )}
          {viewMode === "table" && (
            <FleetVehicleTable
              vehicles={filteredVehicles}
              sortMileage={sortMileage}
              onSortMileage={() => setSortMileage((current) => current === "asc" ? "desc" : "asc")}
              onView={(vehicle) => void handleView(vehicle.id)}
              onEdit={(vehicle) => { setEditingVehicle(vehicle); setShowForm(true); }}
              onDelete={canDelete ? (vehicle) => void requestDelete(vehicle) : undefined}
              onMaintenance={(vehicle) => void updateVehicleStatus(vehicle, "maintenance")}
            />
          )}
        </>
      )}

      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent side="bottom" className="workspace-filter-drawer fleet-filter-sheet max-h-[min(88dvh,44rem)] gap-0 rounded-t-card border-t border-line bg-ck-surface p-0" onCloseAutoFocus={event => { event.preventDefault(); filterTriggerRef.current?.focus(); }}>
          <SheetHeader className="fleet-filter-header border-b border-line text-start">
            <SheetTitle className="text-sm font-bold text-ck-ink">{trUi("ui.filtres_avances")}</SheetTitle>
            <SheetDescription className="text-xs text-ck-muted">{trUi("ui.affinez_la_flotte_par_statut_categorie_et_caracteristiques")}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FilterSelect label={trUi("ui.statut")} value={statusFilter} onValueChange={setStatusFilter} placeholder={trUi("ui.tous_les_statuts")}>
                <SelectItem value="all">{trUi("ui.tous_les_statuts")}</SelectItem>
                {Object.entries(VEHICLE_STATUS).map(([key]) => <SelectItem key={key} value={key}>{trUi(`status.${key}`)}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label={trUi("ui.categorie")} value={categoryFilter} onValueChange={setCategoryFilter} placeholder={trUi("ui.toutes_categories")}>
                <SelectItem value="all">{trUi("ui.toutes_categories")}</SelectItem>
                {categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label={trUi("ui.carburant")} value={fuelFilter} onValueChange={setFuelFilter} placeholder={trUi("ui.tous_les_carburants")}>
                <SelectItem value="all">{trUi("ui.tous_les_carburants")}</SelectItem>
                {Object.entries(FUEL_TYPES).map(([key]) => <SelectItem key={key} value={key}>{fuelLabel(key, lang)}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label={trUi("ui.transmission")} value={transmissionFilter} onValueChange={setTransmissionFilter} placeholder={trUi("ui.toutes_transmissions")}>
                <SelectItem value="all">{trUi("ui.toutes_transmissions")}</SelectItem>
                {Object.entries(TRANSMISSION_TYPES).map(([key]) => <SelectItem key={key} value={key}>{transmissionLabel(key, lang)}</SelectItem>)}
              </FilterSelect>
            </div>
            <RangeFilter title={trUi("ui.prix_ttc_jour")} suffix="MAD" min={0} max={1200} step={50} range={priceRange} onChange={(value) => setPriceRange(value as [number, number])} />
            <RangeFilter title={trUi("ui.kilometrage")} suffix="km" min={0} max={100000} step={5000} range={mileageRange} onChange={(value) => setMileageRange(value as [number, number])} />
          </div>
          <SheetFooter className="border-t border-ck-line bg-ck-surface px-4 py-3">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={clearFilters}>{trUi("ui.effacer")}</Button>
              <Button type="button" onClick={() => setFilterSheetOpen(false)} variant="brand">{trUi(filteredVehicles.length === 1 ? "fleet.filter_result_one" : "fleet.filter_results").replace("{count}", String(filteredVehicles.length))}</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Le bouton flottant mobile « Ajouter » a été retiré : sur mobile,
          l'ajout passe par le menu de choix du « + » de la barre de navigation
          inférieure (cf. src/app/page.tsx). Le bouton desktop de l'en-tête
          (`hidden lg:inline-flex`) est inchangé. */}

      {showForm && <VehicleFormDialog vehicle={editingVehicle} categories={categories} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); void loadData(); }} />}
      {showCategories && <CategoriesDialog categories={categories} onClose={() => setShowCategories(false)} onChanged={() => { void loadData(); }} />}
      {selectedVehicle && (
        <VehicleDetailSheet
          key={selectedVehicle.id}
          vehicle={selectedVehicle}
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          onRestoreFocus={() => detailTriggerRef.current?.focus({ preventScroll: true })}
          onEdit={() => { setEditingVehicle(selectedVehicle); setSelectedVehicle(null); setShowForm(true); }}
          onDelete={canDelete ? () => { const vehicle = selectedVehicle; setSelectedVehicle(null); void requestDelete(vehicle); } : undefined}
          onCreateReservation={onCreateReservation ? () => createReservation(selectedVehicle) : undefined}
          onScheduleMaintenance={onScheduleMaintenance ? () => onScheduleMaintenance(selectedVehicle.id) : undefined}
          onMarkMaintenance={() => void updateVehicleStatus(selectedVehicle, "maintenance")}
          onImmobilize={selectedVehicle.status === "available" || selectedVehicle.status === "maintenance"
            ? () => { if (window.confirm(trUi("fleet.immobilize_confirm"))) void updateVehicleStatus(selectedVehicle, "out_of_service"); }
            : undefined}
          savingStatus={savingStatus}
        />
      )}
      {vehicleToDelete && (
        <Dialog open onOpenChange={(open) => !open && !deleting && setVehicleToDelete(null)}>
          <DialogContent className="w-[95vw] max-w-md" onCloseAutoFocus={event => {
            if (deleteTriggerRef.current?.isConnected) {
              event.preventDefault();
              deleteTriggerRef.current.focus({ preventScroll: true });
            }
          }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><X className="size-4 text-ck-danger" /> {trUi("ui.supprimer_le_vehicule_d5cdc1")}</DialogTitle>
              <DialogDescription>{vehicleToDelete.brand} {vehicleToDelete.model} · <PlateBadge compact plate={vehicleToDelete.plate} /></DialogDescription>
            </DialogHeader>
            <p className="text-sm text-ck-muted">{trUi("ui.le_vehicule_sera_retire_de_l_application_et_du_site_public_c")}</p>
            {deleteCounts.financialRecords > 0 ? (
              <p className="text-sm text-ck-warning">{lang === "ar" ? "لا يمكن حذف المركبة لارتباطها بائتمان أو مدفوعات." : "Ce véhicule est lié à un crédit ou à des encaissements à conserver."}</p>
            ) : (deleteCounts.reservations + deleteCounts.maintenanceRecords + deleteCounts.expenses > 0) && (
              <div className="rounded-xl bg-ck-warning-soft p-3 text-sm text-ck-warning">
                <p className="font-semibold text-ck-warning">{trUi("ui.ce_vehicule_a_un_historique")}</p>
                <ul className="mt-1.5 space-y-0.5 text-xs text-ck-warning">
                  {deleteCounts.reservations > 0 && <li>• {deleteCounts.reservations} réservation(s)</li>}
                  {deleteCounts.maintenanceRecords > 0 && <li>• {deleteCounts.maintenanceRecords} maintenance(s)</li>}
                  {deleteCounts.expenses > 0 && <li>• {deleteCounts.expenses} dépense(s)</li>}
                </ul>
                <p className="mt-2 text-xs text-ck-warning">{trUi("ui.l_historique_lie_sera_egalement_supprime_apres_confirmation")}</p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={deleting} onClick={() => setVehicleToDelete(null)}>{trUi("common.cancel")}</Button>
              <Button variant="destructive" onClick={confirmDelete} disabled={deleting || deleteCounts.financialRecords > 0}>{deleting ? "Suppression…" : "Supprimer définitivement"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

function FilterSelect({
  label,
  value,
  onValueChange,
  placeholder,
  children,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold text-ck-ink">{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-label={label} className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

function RangeFilter({
  title,
  suffix,
  min,
  max,
  step,
  range,
  onChange,
}: {
  title: string;
  suffix: string;
  min: number;
  max: number;
  step: number;
  range: [number, number];
  onChange: (value: number[]) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 rounded-card bg-ck-sunken p-4">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs font-semibold text-ck-ink">{title}</Label>
        <span className="text-xs font-semibold tabular-nums text-ck-ink">{formatNumber(range[0])} – {formatNumber(range[1])} {suffix}</span>
      </div>
      <Slider min={min} max={max} step={step} value={range} onValueChange={onChange} thumbLabels={[t("fleet.minimum").replace("{label}", title), t("fleet.maximum").replace("{label}", title)]} />
    </div>
  );
}

function FleetStatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useI18n();
  const badge = Object.hasOwn(VEHICLE_STATUS, status) ? VEHICLE_STATUS[status as keyof typeof VEHICLE_STATUS] : undefined;
  return <StatusChip tone={badge?.color ?? "tone-neutral"} label={status === "out_of_service" ? t("fleet.out_of_service") : badge ? t(`status.${status}`) : t("fleet.unknown_status")} className={className} />;
}

function FleetPhotoPlaceholder() {
  const { t: trUi } = useI18n();
  return <div className="fleet-photo-placeholder flex flex-col items-center gap-2 text-ck-muted">
    <CarFront aria-hidden="true" className="size-8 stroke-[1.25]" />
    <span className="text-xs">{trUi("ui.photo_non_renseignee")}</span>
  </div>;
}

function FleetVehicleCard({
  vehicle,
  onClick,
  onEdit,
}: {
  vehicle: Vehicle;
  onClick: () => void;
  onEdit: () => void;
}) {
  const { t: trUi, lang } = useI18n();
  const price = effectivePrice(vehicle);
  const name = `${vehicle.brand} ${vehicle.model}`;
  const rental = vehicle.status === "rented" ? activeRentalEnd(vehicle) : undefined;
  const specs = [
    fuelLabel(vehicle.fuelType, lang),
    transmissionLabel(vehicle.transmission, lang),
    trUi("fleet.seats").replace("{count}", String(vehicle.seats)),
    trUi("fleet.doors").replace("{count}", String(vehicle.doors)),
  ];

  return (
    <Card className="fleet-vehicle-card group relative min-w-0 gap-0 overflow-hidden">
      <button type="button" onClick={onClick} aria-label={vehicleLabel("fleet.open_detail", name, vehicle.plate, lang)}
        className="fleet-record-button rounded-card text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
        <div className="fleet-record-photo">
          <VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-contain" fallback={<CarFront aria-hidden="true" className="size-6 text-ck-muted" />} />
        </div>
        <div className="fleet-record-body">
          <h2><bdi>{name}</bdi></h2>
          <div className="fleet-record-identity">
            <PlateBadge compact plate={vehicle.plate} />
            <FleetStatusBadge status={vehicle.status} />
          </div>
          <p className="text-xs text-ck-muted">{vehicle.category?.name ?? trUi("fleet.no_category")} · {vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ""}</p>
          {rental && <p className="text-xs text-ck-muted">{availabilityLabel(vehicle, lang)}</p>}
          <ul className="fleet-record-specs">
            {specs.map((label, index) => <li key={index}>{label}</li>)}
          </ul>
        </div>
        <div className="fleet-record-footer">
          <div>
            <p className="text-xs text-ck-muted">{trUi("ui.kilometrage")}</p>
            <p className="text-sm font-semibold tabular-nums text-ck-ink">{formatNumber(vehicle.mileage)} {trUi("ui.km")}</p>
            {vehicle.mileage > 0 && vehicle.mileage < 100000 && <meter className="fleet-mileage-meter mt-1" aria-label={trUi("ui.kilometrage_sur_un_repere_de_100_000_km")} max={100000} value={vehicle.mileage} />}
          </div>
          <div>
            <p className="text-sm font-bold tabular-nums text-ck-ink"><bdi>{formatNumber(price)}</bdi> <span className="text-xs font-medium text-ck-muted">{trUi("fleet.price_per_day")}</span></p>
            {price > 0 && <p className="text-xs text-ck-muted">{trUi("ui.tva_20_incluse")}</p>}
          </div>
        </div>
      </button>
      <Button type="button" size="icon" variant="ghost" onClick={onEdit} className="absolute bottom-2 end-1"
        aria-label={vehicleLabel("fleet.edit_vehicle", name, vehicle.plate, lang)} title={trUi("ui.modifier_le_vehicule")}><Pencil /></Button>
    </Card>
  );
}

/** Ligne unique de caractéristiques : carburant · boîte · places. */
function FleetSpecsLine({ vehicle }: { vehicle: Vehicle }) {
  const { lang, t } = useI18n();
  const fuel = fuelLabel(vehicle.fuelType, lang);
  const transmission = transmissionLabel(vehicle.transmission, lang);
  return <>{`${fuel} · ${transmission} · ${t("fleet.seats").replace("{count}", String(vehicle.seats))}`}</>;
}

/** Prix journalier — la donnée financière domine son étiquette. */
function FleetMobilePrice({ vehicle }: { vehicle: Vehicle }) {
  const { t, lang } = useI18n();
  return (
    <p className="flex min-w-0 items-baseline gap-1.5">
      <span className="text-sm font-bold tabular-nums text-ck-ink">{formatNumber(effectivePrice(vehicle))}</span>
      <span className="h-meta" title={t("fleet.price_per_day")}><span aria-hidden="true">{lang === "ar" ? "MAD / يوم" : "MAD/j"}</span><span className="sr-only">{t("fleet.price_per_day")}</span></span>
    </p>
  );
}

function FleetVehicleRow({ vehicle, onClick, onDelete, onEdit, onReserve, onOpenReservation }: {
  vehicle: Vehicle; onClick: () => void; onDelete?: () => void; onEdit: () => void;
  onReserve?: () => void; onOpenReservation?: (id: string) => void;
}) {
  const { t: trUi, lang } = useI18n();
  const [opening, setOpening] = useState(false);
  const brand = /^(BMW|MG|BYD|GMC|DS|MINI)$/i.test(vehicle.brand) ? vehicle.brand.toUpperCase() :
    vehicle.brand.toLocaleLowerCase("fr").replace(/(^|[\s-])\p{L}/gu, letter => letter.toLocaleUpperCase("fr"));
  const name = `${brand} ${vehicle.model}`;
  const end = vehicle.status === "rented" ? activeRentalEnd(vehicle) : undefined;
  const late = end != null && Date.parse(end) < +todayWindow(new Date()).gte;
  const openRental = async () => {
    if (!onOpenReservation || opening) return;
    setOpening(true);
    try {
      // The vehicle summary publishes only the return date. Resolve the
      // reservation through its existing, permission-checked list endpoint.
      const params = new URLSearchParams({ vehicleId: vehicle.id, status: "active", sort: "end_asc" });
      const response = await fetch(`/api/reservations?${params}`);
      if (!response.ok) throw new Error();
      const rows: unknown = await response.json();
      const rental = Array.isArray(rows) ? rows.find(row => row?.status === "active" && row.vehicleId === vehicle.id && typeof row.id === "string") : undefined;
      if (!rental) throw new Error();
      onOpenReservation(rental.id);
    } catch {
      toast.error(lang === "ar" ? "تعذّر فتح الإيجار الجاري." : "Impossible d’ouvrir la location en cours.");
    } finally {
      setOpening(false);
    }
  };
  return <article className="fleet-mobile-card" data-status={vehicle.status}>
    <button type="button" className="fleet-mobile-open" onClick={onClick}
      aria-label={vehicleLabel("fleet.open_detail", name, vehicle.plate, lang)} />
    <div className="fleet-vehicle-row">
      <div className="fleet-vehicle-photo aspect-[4/3]">
        <VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="fleet-mobile-identity">
        <h2><bdi>{name}</bdi></h2>
        <PlateBadge plate={vehicle.plate} compact />
        <p><FleetSpecsLine vehicle={vehicle} /></p>
        <p>{formatNumber(vehicle.mileage)} {trUi("ui.km")}{late && <> · <strong className="fleet-mobile-late">{lang === "ar" ? "إرجاع متأخر" : "Retour en retard"}</strong></>}</p>
      </div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="fleet-mobile-more"
            aria-label={`${trUi("ui.actions")} : ${name}`}><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}><Pencil /> {trUi("common.edit")}</DropdownMenuItem>
          {onDelete && <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 /> {trUi("common.delete")}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div className="fleet-mobile-footer">
      <FleetStatusBadge status={vehicle.status} />
      <FleetMobilePrice vehicle={vehicle} />
      {vehicle.status === "available" && onReserve && <Button variant="outline" type="button" onClick={onReserve}>{lang === "ar" ? "حجز" : "Réserver"}</Button>}
      {end && onOpenReservation && <Button variant="outline" type="button" disabled={opening} onClick={() => void openRental()}>
        {lang === "ar" ? "عرض الإيجار" : "Voir la location"}
      </Button>}
    </div>
  </article>;
}

function FleetVehicleTable({
  vehicles,
  sortMileage,
  onSortMileage,
  onView,
  onEdit,
  onDelete,
  onMaintenance,
}: {
  vehicles: Vehicle[];
  sortMileage: MileageSort;
  onSortMileage: () => void;
  onView: (vehicle: Vehicle) => void;
  onEdit: (vehicle: Vehicle) => void;
  onDelete?: (vehicle: Vehicle) => void;
  onMaintenance: (vehicle: Vehicle) => void;
}) {
  const { t: trUi, lang } = useI18n();
  return (
    <Card className="fleet-table hidden min-w-0 gap-0 lg:block">
      <Table stickyHeader className="min-w-[44rem] table-fixed" containerClassName="max-h-[65dvh] overflow-auto overscroll-contain" scrollRegionLabel={trUi("ui.registre_de_flotte")}>
        <colgroup>
          <col className="w-[30%]" /><col className="w-[20%]" /><col className="w-[19%]" />
          <col className="w-[13%]" /><col className="w-[13%]" /><col className="w-[5%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>{trUi("ui.vehicule")}</TableHead>
            <TableHead>{trUi("ui.disponibilite")}</TableHead>
            <TableHead>{trUi("ui.caracteristiques")}</TableHead>
            <TableHead data-align="end" aria-sort={sortMileage === "asc" ? "ascending" : sortMileage === "desc" ? "descending" : "none"}>
              <button type="button" onClick={onSortMileage} className="inline-flex items-center gap-1.5" aria-label={trUi("ui.trier_par_kilometrage")}>
                {trUi("ui.kilometrage")} {sortMileage === "asc" ? <ArrowUp className="size-3.5" /> : sortMileage === "desc" ? <ArrowDown className="size-3.5" /> : <ArrowDownUp className="size-3.5" />}
              </button>
            </TableHead>
            <TableHead data-align="end">{trUi("fleet.price_per_day")}</TableHead>
            <TableHead><span className="sr-only">{trUi("ui.actions")}</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vehicles.map(vehicle => {
            const name = `${vehicle.brand} ${vehicle.model}`;
            return (
              <TableRow key={vehicle.id} onClick={() => onView(vehicle)} className="cursor-pointer">
                <TableCell className="py-2">
                  <button type="button" aria-label={vehicleLabel("fleet.open_detail", name, vehicle.plate, lang)}
                    onClick={event => { event.stopPropagation(); onView(vehicle); }}
                    className="flex w-full min-w-0 items-center gap-2 rounded-lg text-start">
                    <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-ck-hover"><VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-cover" /></span>
                    <span className="min-w-0">
                      <strong className="block break-words text-sm font-semibold text-ck-ink"><bdi>{name}</bdi></strong>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ck-muted">
                        <PlateBadge compact plate={vehicle.plate} />
                        <span>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ""}</span>
                        {vehicle.category?.name && <span>{vehicle.category.name}</span>}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="py-2">
                  <button type="button" className="fleet-table-status rounded-md"
                    aria-label={vehicleLabel("fleet.open_detail", name, vehicle.plate, lang)}
                    onClick={event => { event.stopPropagation(); onView(vehicle); }}>
                    <FleetStatusBadge status={vehicle.status} />
                  </button>
                  <p className="mt-1 text-xs text-ck-muted">{availabilityLabel(vehicle, lang)}</p>
                </TableCell>
                <TableCell className="py-2">
                  <p>{fuelLabel(vehicle.fuelType, lang)}</p>
                  <p className="text-xs text-ck-muted">{transmissionLabel(vehicle.transmission, lang)}</p>
                </TableCell>
                <TableCell data-align="end" className="font-medium whitespace-nowrap">{formatNumber(vehicle.mileage)} {trUi("ui.km")}</TableCell>
                <TableCell data-align="end" className="font-semibold">{formatNumber(effectivePrice(vehicle))}</TableCell>
                <TableCell className="px-1" data-align="center" onClick={event => event.stopPropagation()}>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="table-icon" aria-label={vehicleLabel("fleet.actions_for", name, vehicle.plate, lang)}><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onView(vehicle)}><Eye /> {trUi("ui.voir_la_fiche")}</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onEdit(vehicle)}><Pencil /> {trUi("common.edit")}</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onMaintenance(vehicle)}><Wrench /> {trUi("ui.mettre_en_maintenance")}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {onDelete && <DropdownMenuItem variant="destructive" onSelect={() => onDelete(vehicle)}><X /> {trUi("common.delete")}</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function FleetGalleryPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <FleetPhotoPlaceholder /> : (
    <img src={src} alt={alt} decoding="async" onError={() => setFailed(true)} className="h-full w-full object-contain" />
  );
}

function VehicleDetailSheet({
  vehicle,
  open,
  onClose,
  onRestoreFocus,
  onEdit,
  onDelete,
  onCreateReservation,
  onScheduleMaintenance,
  onMarkMaintenance,
  onImmobilize,
  savingStatus,
}: {
  vehicle: Vehicle;
  open: boolean;
  onClose: () => void;
  onRestoreFocus: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  onCreateReservation?: () => void;
  onScheduleMaintenance?: () => void;
  onMarkMaintenance: () => void;
  onImmobilize?: () => void;
  savingStatus: boolean;
}) {
  const { t: trUi, lang } = useI18n();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [photoIndex, setPhotoIndex] = useState(0);
  const gallery = Array.isArray(vehicle.galleryUrls) ? vehicle.galleryUrls.filter(url => typeof url === "string" && url.trim()) : [];
  const photoCount = 1 + gallery.length;
  const name = `${vehicle.brand} ${vehicle.model}`;
  const reservations = vehicle.reservations ?? [];
  const upcoming = reservations.filter(r => r.status === "confirmed" && Date.parse(r.startDate) > Date.now())
    .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
  const priceRows = reservations.filter(r => Number(r.dailyPriceHT) > 0).slice(0, 5);
  const rates = effectiveVehicleRates(vehicle);
  const specs = [
    [trUi("ui.carburant"), fuelLabel(vehicle.fuelType, lang)],
    [trUi("ui.transmission"), transmissionLabel(vehicle.transmission, lang)],
    [trUi("fleet.places"), vehicle.seats], [trUi("fleet.doors_label"), vehicle.doors], [trUi("ui.kilometrage"), `${formatNumber(vehicle.mileage)} ${trUi("ui.km")}`],
    [trUi("fleet.year"), vehicle.year], [trUi("fleet.color"), vehicle.color || trUi("fleet.not_provided")],
  ];
  const showPhoto = (step: number) => setPhotoIndex(index => (index + step + photoCount) % photoCount);
  const maintenanceDisabled = savingStatus || vehicle.status === "maintenance";

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent layout="sections" data-fleet-detail="" onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}
        className="fleet-vehicle-detail max-w-3xl">
        <DialogHeader className="fleet-detail-header border-b border-line text-start">
          <p className="dispatch-label">{trUi("ui.fiche_du_vehicule")}</p>
          <DialogTitle ref={titleRef} tabIndex={-1} className="fleet-detail-title break-words text-xl font-bold tracking-tight text-ck-ink sm:text-2xl"><bdi>{name}</bdi></DialogTitle>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <FleetStatusBadge status={vehicle.status} />
            <PlateBadge compact plate={vehicle.plate} />
          </div>
          <DialogDescription className="mt-0.5 text-xs text-ck-muted">
            {vehicle.year} · <bdi>{vehicle.color || trUi("fleet.color_missing")}</bdi> · <bdi>{vehicle.category?.name ?? trUi("fleet.no_category")}</bdi>
          </DialogDescription>
        </DialogHeader>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="icon" variant="ghost" aria-label={trUi("ui.actions_du_vehicule")} className="absolute end-15 top-3">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onMarkMaintenance} disabled={maintenanceDisabled}>
              <Wrench /> {savingStatus ? "Mise à jour…" : vehicle.status === "maintenance" ? "Déjà en maintenance" : "Mettre en maintenance"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {onDelete && <DropdownMenuItem variant="destructive" onSelect={onDelete}><X /> {trUi("ui.supprimer_le_vehicule")}</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>

        <Tabs defaultValue="overview" onValueChange={() => bodyRef.current?.scrollTo({ top: 0 })} className="min-h-0 flex-1 gap-0" dir={lang === "ar" ? "rtl" : "ltr"}>
          <div className="shrink-0 border-b border-line px-4 py-2 sm:px-5">
            <TabsList aria-label={trUi("ui.sections_de_la_fiche_vehicule")} className="flex w-full">
              <TabsTrigger value="overview" className="min-w-11 flex-[1_1_auto] px-0 text-[length:var(--type-label-size)]">{trUi("ui.apercu")}</TabsTrigger>
              <TabsTrigger value="availability" aria-label={trUi("ui.disponibilite")} className="min-w-11 flex-[1_1_auto] px-0 text-[length:var(--type-label-size)]">{trUi("ui.planning")}</TabsTrigger>
              <TabsTrigger value="documents" className="min-w-11 flex-[1_1_auto] px-0 text-[length:var(--type-label-size)]">{trUi("ui.documents")}</TabsTrigger>
              <TabsTrigger value="pricing" className="min-w-11 flex-[1_1_auto] px-0 text-[length:var(--type-label-size)]">{trUi("ui.tarifs")}</TabsTrigger>
              <TabsTrigger value="finance" className="min-w-11 flex-[1_1_auto] px-0 text-[length:var(--type-label-size)]">{lang === "ar" ? "المالية" : "Finances"}</TabsTrigger>
            </TabsList>
          </div>
          <DialogBody ref={bodyRef} className="flex-1 px-4 py-4 sm:px-5" data-fleet-detail-body="" tabIndex={0} role="region" aria-label={trUi("ui.contenu_de_la_fiche_vehicule")}>
            <TabsContent value="finance"><VehicleFinance vehicleId={vehicle.id} /></TabsContent>
            <TabsContent value="overview" className="fleet-vehicle-overview grid gap-4 md:grid-cols-2">
              <section className="fleet-detail-summary fleet-detail-essentials order-2" dir={lang === "ar" ? "rtl" : "ltr"} aria-label={lang === "ar" ? "ملخص الملف" : "Résumé du dossier"}>
                <h3>{lang === "ar" ? "ملخص الملف" : "Résumé du dossier"}</h3>
                <dl>{[
                  { label: trUi("ui.kilometrage"), value: `${formatNumber(vehicle.mileage)} ${trUi("ui.km")}` },
                  { label: trUi("ui.tarif_journalier"), value: formatMAD(rates.basePriceDay) },
                ].map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value ?? "—"}</dd></div>)}</dl>
              </section>
              <figure className="relative overflow-hidden rounded-card bg-ck-hover">
                <div className="fleet-detail-stage">
                  {photoIndex === 0 || !gallery[photoIndex - 1] ? (
                    <VehicleImage vehicle={vehicle} alt={name} className="h-full w-full object-contain" fallback={<FleetPhotoPlaceholder />} />
                  ) : (
                    <FleetGalleryPhoto key={photoIndex} src={gallery[photoIndex - 1]} alt={`${name} — photo ${photoIndex + 1}`} />
                  )}
                </div>
                {photoCount > 1 && (
                  <figcaption className="flex items-center justify-between gap-2 border-t border-line bg-surface-card px-2 py-1">
                    <span aria-live="polite" className="ps-2 text-xs text-ck-muted">{trUi("ui.photo")} {photoIndex + 1} / {photoCount}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon" aria-label={trUi("ui.photo_precedente")} onClick={() => showPhoto(-1)}><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
                      <Button type="button" variant="ghost" size="icon" aria-label={trUi("ui.photo_suivante")} onClick={() => showPhoto(1)}><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
                    </div>
                  </figcaption>
                )}
              </figure>
              <section className="order-3" aria-labelledby="fleet-vehicle-specifications">
                <h3 id="fleet-vehicle-specifications" className="mb-3 text-sm font-semibold text-ck-ink">{trUi("ui.caracteristiques")}</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-card border border-line p-3.5 sm:grid-cols-3">
                  {specs.map(([label, value]) => <div key={label} className="min-w-0">
                    <dt className="text-xs text-ck-muted">{label}</dt>
                    <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-ck-ink">{value}</dd>
                  </div>)}
                </dl>
              </section>
              <div className="order-4 md:col-span-2"><TasrihVehicleInfoBlock vehicle={vehicle} /></div>
            </TabsContent>

            <TabsContent value="availability" className="space-y-4">
              <section className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line p-3.5">
                <h3 className="text-sm font-semibold text-ck-ink">{trUi("ui.disponibilite_actuelle")}</h3>
                <span className="text-sm text-ck-muted">{availabilityLabel(vehicle, lang)}</span>
              </section>
              <AvailabilityCalendar month={visibleMonth} onMonthChange={setVisibleMonth} reservations={reservations} status={vehicle.status} />
              <section className="rounded-card border border-line p-3.5" aria-labelledby="fleet-upcoming">
                <h3 id="fleet-upcoming" className="text-sm font-semibold text-ck-ink">{trUi("ui.reservations_a_venir")}</h3>
                {upcoming.length ? <ul className="mt-2 divide-y divide-line">
                  {upcoming.map(r => <li className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm" key={r.id}>
                    <span className="font-medium text-ck-ink">{r.reference || "Réservation"}</span>
                    <span className="text-ck-muted">{formatDate(r.startDate)} — {formatDate(r.endDate)}</span>
                  </li>)}
                </ul> : <p className="mt-2 text-sm text-ck-muted">{trUi("ui.aucun_depart_a_venir_dans_les_reservations_chargees")}</p>}
              </section>
              <section className="fleet-history" aria-labelledby="fleet-rental-history">
                <h3 id="fleet-rental-history">{trUi("fleet.rental_history")}</h3>
                {reservations.length ? <ul>{reservations.map(r => {
                  const name = r.client?.companyName || [r.client?.firstName, r.client?.lastName].filter(Boolean).join(" ");
                  return <li key={r.id}>
                    <div><bdi className="font-semibold">{r.reference}</bdi>{name && <p><bdi>{name}</bdi></p>}</div>
                    <div className="text-end"><span>{trUi(`rstatus.${r.status}`)}</span><p>{formatDate(r.startDate)} – {formatDate(r.endDate)}</p></div>
                  </li>;
                })}</ul> : <p>{trUi("fleet.no_rental_history")}</p>}
              </section>
            </TabsContent>

            <TabsContent value="documents" className="space-y-4">
              <div className="divide-y divide-line rounded-card border border-line">
                <DocumentTile icon="security" label={trUi("ui.assurance_auto")} date={vehicle.insuranceExpiry} />
                <div className="flex items-center gap-3 p-3">
                  <TypeIcon type="doc" />
                  <div><p className="h-data-2">{trUi("ui.carte_grise")}</p><p className="h-meta mt-0.5">{vehicle.carteGriseExpiry ? `Date enregistrée : ${formatDate(vehicle.carteGriseExpiry)}` : "Date non renseignée"}</p></div>
                </div>
                <DocumentTile icon="checklist-done" label={trUi("ui.visite_technique_ctm")} date={vehicle.technicalInspection} critical />
                <DocumentTile icon="receipt" label={trUi("ui.vignette_annuelle")} date={vehicle.vignetteExpiry} />
              </div>
              <section className="fleet-history" aria-labelledby="fleet-maintenance-history">
                <h3 id="fleet-maintenance-history">{trUi("fleet.maintenance_history")}</h3>
                {vehicle.maintenanceRecords?.length ? <ul>{vehicle.maintenanceRecords.map(item => <li key={item.id}>
                  <div><bdi className="font-semibold">{item.title}</bdi>{item.providerName && <p><bdi>{item.providerName}</bdi></p>}</div>
                  <div className="text-end">
                    {item.status && <span>{trUi(`maintenance.status.${item.status}`)} · </span>}
                    <span>{formatDate(item.completedDate || item.scheduledDate)}</span>
                    {item.mileageAtService != null && <p>{formatNumber(item.mileageAtService)} {trUi("ui.km")}</p>}
                  </div>
                </li>)}</ul> : <p>{trUi("fleet.no_maintenance_history")}</p>}
              </section>
            </TabsContent>

            <TabsContent value="pricing" className="space-y-4">
              <section className="rounded-card border border-line p-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-sm font-semibold text-ck-ink">{trUi("ui.tarif_journalier")}</h3>
                  <p className="font-bold tabular-nums text-ck-ink">{formatMAD(rates.basePriceDay)} <span className="text-xs font-medium text-ck-muted">TTC</span></p>
                </div>
                <p className="mt-1 text-xs text-ck-muted">{vehicle.priceDay != null ? "Tarif spécifique au véhicule" : `Tarif de la catégorie ${vehicle.category?.name ?? ""}`}{rates.basePriceDay > 0 ? " · TVA 20 % incluse" : ""}</p>
                {(rates.price3to6Days != null || rates.price7plusDays != null) && <dl className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
                  {rates.price3to6Days != null && <div className="flex justify-between gap-2"><dt>{trUi("ui.3_a_6_jours")}</dt><dd>{formatMAD(rates.price3to6Days)} / jour</dd></div>}
                  {rates.price7plusDays != null && <div className="flex justify-between gap-2"><dt>{trUi("ui.7_jours_et_plus")}</dt><dd>{formatMAD(rates.price7plusDays)} / jour</dd></div>}
                </dl>}
              </section>
              <div className="rounded-card border border-line">
                <div className="border-b border-line px-4 py-3"><h3 className="text-sm font-semibold text-ck-ink">{trUi("ui.tarifs_enregistres")}</h3><p className="mt-0.5 text-xs text-ck-muted">{trUi("ui.montants_journaliers_issus_des_reservations_chargees")}</p></div>
                {priceRows.length ? <ul className="divide-y divide-line">{priceRows.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><div><p className="text-sm font-medium text-ck-ink">{r.reference || "Location"}</p><p className="text-xs text-ck-muted">{formatDate(r.startDate)}</p></div><p className="text-sm font-semibold tabular-nums text-ck-ink">{formatMAD(r.dailyPriceHT)} TTC</p></li>)}</ul> : <p className="px-4 py-4 text-sm text-ck-muted">{trUi("ui.aucune_reservation_avec_un_tarif_enregistre")}</p>}
              </div>
            </TabsContent>
          </DialogBody>
        </Tabs>

        <DialogFooter className="fleet-detail-actions flex flex-wrap gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5">
          <Button type="button" variant="outline" onClick={onEdit}><Pencil /> {trUi("common.edit")}</Button>
          {onImmobilize && <Button type="button" variant="outline" onClick={onImmobilize} disabled={savingStatus}><Wrench /> {trUi("fleet.immobilize")}</Button>}
          {onScheduleMaintenance && <Button type="button" variant="ghost" onClick={onScheduleMaintenance} aria-label={trUi("ui.planifier_une_maintenance")}><Wrench /> {trUi("nav.maintenance")}</Button>}
          {onCreateReservation && <Button type="button" onClick={onCreateReservation}><Plus /> {trUi("fleet.rent")}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AvailabilityCalendar({
  month,
  onMonthChange,
  reservations,
  status,
}: {
  month: Date;
  onMonthChange: (month: Date) => void;
  reservations: any[];
  status: string;
}) {
  const { t: trUi, lang } = useI18n();
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const today = new Date();
  const monthLabel = new Intl.DateTimeFormat(lang === "ar" ? "ar-MA-u-nu-latn" : "fr-FR", { month: "long", year: "numeric" }).format(month);
  const weekdays = lang === "ar" ? Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat("ar-MA", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + index)))) : ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];
  const unavailable = status === "maintenance" || status === "out_of_service";
  const activeReservations = reservations.filter((reservation) => !["cancelled", "no_show", "completed"].includes(reservation.status));
  const days: Array<{ date: Date | null; reserved: boolean }> = [];

  for (let blank = 0; blank < mondayOffset; blank += 1) days.push({ date: null, reserved: false });
  for (let day = 1; day <= lastDay.getDate(); day += 1) {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    const dayTime = date.getTime();
    const reserved = activeReservations.some((reservation) => {
      const start = new Date(reservation.startDate);
      const end = new Date(reservation.endDate);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      return dayTime >= start.getTime() && dayTime <= end.getTime();
    });
    days.push({ date, reserved });
  }

  return (
    <div className="rounded-xl border border-ck-line/60 bg-ck-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <div><p className="text-xs font-bold text-ck-ink">{trUi("ui.calendrier_de_disponibilite")}</p><p className="mt-0.5 text-ck-micro capitalize text-ck-muted">{monthLabel}</p></div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label={trUi("ui.mois_precedent")} onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="size-10 rounded-lg"><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={trUi("ui.mois_suivant")} onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="size-10 rounded-lg"><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {weekdays.map((day, index) => <span key={index} className="py-1 text-ck-micro font-semibold text-ck-muted">{day}</span>)}
        {days.map(({ date, reserved }, index) => {
          if (!date) return <span aria-hidden="true" key={`blank-${index}`} />;
          const past = date < new Date(today.getFullYear(), today.getMonth(), today.getDate());
          const isToday = date.toDateString() === today.toDateString();
          return (
            <span
              key={date.toISOString()}
              title={reserved ? trUi("ui.reservation") : unavailable ? trUi("fleet.unavailable") : past ? undefined : trUi("status.available")}
              className={cn(
                "mx-auto flex size-8 items-center justify-center rounded-full text-xs tabular-nums",
                reserved ? "bg-ck-reserved-soft font-bold text-ck-reserved" : past ? "text-ck-muted" : unavailable ? "bg-ck-warning-soft text-ck-warning" : "bg-ck-success-soft text-ck-success",
                isToday && "ring-2 ring-inset ring-ck-ink",
              )}
            >{date.getDate()}</span>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-ck-line pt-3 text-ck-meta font-medium text-ck-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-success-solid" />{trUi("status.available")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-reserved-solid" />{trUi("ui.reservation")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-warning-solid" />{trUi("ui.non_disponible")}</span>
      </div>
      <div className="mt-3 rounded-lg bg-ck-sunken px-3 py-2.5 text-ck-micro text-ck-muted">
        {trUi("fleet.reservation_slots")}
      </div>
    </div>
  );
}
