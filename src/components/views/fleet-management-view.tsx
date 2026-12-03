"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CalendarDays,
  CarFront,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Eye,
  Fuel,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  Tags,
  UsersRound,
  Wrench,
  X,
} from "lucide-react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { AppHeader } from "@/components/shared/app-header";
import { TypeIcon } from "@/components/shared/semantic-colors";
import { StatusBadge } from "@/components/shared/badges";
import type { StatusTone } from "@/components/shared/icon-tile";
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

const FLEET_CARD_GRID = "fleet-card-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

type FleetViewMode = "grid" | "table";
type MileageSort = "asc" | "desc" | null;
type FleetStatusFilter = string;

/* Statuts vehicule -> `StatusBadge` unique (phase 3) : le ton vient de
   `VEHICLE_STATUS` (`lib/constants.ts`), le libelle reste celui affiche
   historiquement par cet ecran — « Hors service » (et non « Immobilise »,
   libelle de `VEHICLE_STATUS`), textes affiches strictement identiques.
   L'ancien `STATUS_PRESENTATION` portait un champ `active` mort
   (`bg-success/info/warning` + `text-ck-on-ink`, 1,44-1,80:1 en sombre —
   audit P2-8) : il disparait avec lui. `slate` n'est pas membre du
   `StatusTone` partage (type hors perimetre) mais la classe
   `.tone-slate` existe (`globals.css`) : correspondance par cast documente. */
const FLEET_STATUS_BADGE: Record<string, { tone: StatusTone; label: string }> = {
  available: { tone: "success", label: "Disponible" },
  rented: { tone: "info", label: "Loué" },
  maintenance: { tone: "warning", label: "En maintenance" },
  reserved: { tone: "violet", label: "Réservé" },
  out_of_service: { tone: "slate" as StatusTone, label: "Hors service" },
};

/* Plaques : `PlateBadge` canonique (`cockpit/ck-primitives.tsx`, 3 cellules
   numéro | lettre | préfecture, toujours LTR) — phase 4, étape 1.
   L'ancienne pastille unique `PLATE_CHIP_CLASS` est supprimée. */

function effectivePrice(vehicle: Vehicle) {
  return vehicle.priceDay ?? vehicle.category?.basePriceDay ?? 0;
}

function activeRentalEnd(vehicle: Vehicle) {
  return vehicle.reservations?.find(r => r.status === "active" && r.endDate)?.endDate;
}

function availabilityLabel(vehicle: Vehicle) {
  if (vehicle.status === "rented") {
    const end = activeRentalEnd(vehicle);
    if (end) {
      const dayMonth = new Intl.DateTimeFormat("fr-MA", { day: "2-digit", month: "2-digit" }).format(new Date(end));
      return `Loué jusqu'au ${dayMonth}`;
    }
    return "Loué · retour non renseigné";
  }
  if (vehicle.status === "maintenance" || vehicle.status === "out_of_service") return "Indisponible";
  if (vehicle.status === "reserved") return "Réservation à venir";
  return "Disponible maintenant";
}

export function FleetManagementView({
  initialSearch,
  initialStatus,
  initialVehicleId,
  onCreateReservation,
  onScheduleMaintenance,
  createFormIntent,
  onCreateFormIntentHandled,
}: {
  initialStatus?: import("@/lib/cockpit/dashboard-types").FleetSlice["id"];
  initialSearch?: { query: string; nonce: number };
  initialVehicleId?: string;
  onCreateReservation?: (vehicleId: string) => void;
  onScheduleMaintenance?: (vehicleId: string) => void;
  /**
   * Ouverture directe du formulaire d'ajout de véhicule, demandée depuis
   * n'importe quelle section (bouton « + » de la barre de navigation mobile).
   * Appliquée une seule fois par `nonce`.
   */
  createFormIntent?: { nonce: number } | null;
  onCreateFormIntentHandled?: () => void;
} = {}) {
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
  const [viewMode, setViewMode] = useState<FleetViewMode>("grid");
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
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [deleteCounts, setDeleteCounts] = useState({ reservations: 0, maintenanceRecords: 0, expenses: 0 });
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
  const occupancy = vehicles.length ? Math.floor((statusCounts.rented / vehicles.length) * 100) : 0;

  const statCards = [
    { key: "all", label: "Total", count: vehicles.length },
    { key: "available", label: "Disponible", count: statusCounts.available },
    { key: "rented", label: "Loué", count: statusCounts.rented },
    { key: "maintenance", label: "En maintenance", count: statusCounts.maintenance },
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
      if (request === detailRequest.current) toast.error("Impossible de charger le détail du véhicule.");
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
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}`);
      if (response.ok) {
        const detail = await response.json();
        setDeleteCounts({
          reservations: detail._count?.reservations ?? detail.reservations?.length ?? 0,
          maintenanceRecords: detail._count?.maintenanceRecords ?? detail.maintenanceRecords?.length ?? 0,
          expenses: detail._count?.expenses ?? 0,
        });
      } else {
        setDeleteCounts({ reservations: 0, maintenanceRecords: 0, expenses: 0 });
      }
    } catch {
      setDeleteCounts({ reservations: 0, maintenanceRecords: 0, expenses: 0 });
    }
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
        toast.error(error?.error || "Erreur lors de la suppression.");
        return;
      }
      toast.success(linkedCount ? "Véhicule et historique supprimés." : "Véhicule supprimé.");
      setVehicleToDelete(null);
      setSelectedVehicle(null);
      void loadData();
    } catch {
      toast.error("Erreur réseau : la suppression n'a pas abouti.");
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
        toast.error(error?.error || "Le statut du véhicule n'a pas pu être modifié.");
        return;
      }
      toast.success("Véhicule mis en maintenance.");
      setDetailOpen(false);
      await loadData();
    } catch {
      toast.error("Erreur réseau lors de la mise à jour du véhicule.");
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
        toast.info("SITE_PUBLIC_URL / REVALIDATE_SECRET non configurés. Le site public reste à jour en continu.");
      } else {
        const successful = (result.results || []).filter((item: any) => item.ok).length;
        if (successful === (result.results || []).length && successful > 0) toast.success(`Site public synchronisé (${successful}/${result.results.length})`);
        else toast.error(`Synchronisation partielle : ${successful}/${result.results.length} cible(s) répondent.`);
      }
    } catch {
      toast.error("Erreur réseau pendant la synchronisation.");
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
      className="fleet-workspace min-h-full text-ck-ink lg:pb-3"
      header={
        <div className="contents">
        <AppHeader
          title="Flotte de véhicules"
          typeIcon="vehicle"
          subtitle={
            <>
              {/* Mobile : le compte seul — jamais tronqué. Desktop : le
                  sous-titre descriptif historique est conservé. */}
              <span className="lg:hidden">{vehicles.length} véhicule{vehicles.length === 1 ? "" : "s"}</span>
              <span className="hidden lg:inline">{vehicles.length} véhicule{vehicles.length === 1 ? "" : "s"} · Gérez votre parc automobile et les documents associés</span>
            </>
          }
          actions={<>
            <div className="hidden lg:block">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" aria-label="Actions de la flotte" aria-busy={syncing}>
                    <MoreHorizontal /> Actions
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setShowCategories(true)}><Tags /> Tarifs & catégories</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void syncPublicSite()} disabled={syncing}>
                    <RefreshCw /> {syncing ? "Synchronisation…" : "Synchroniser le site public"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Button type="button" variant="brand" onClick={addVehicle} className="hidden lg:inline-flex">
              <Plus className="size-4" /> Ajouter un véhicule
            </Button>
          </>}
        />
        </div>
      }
    >

      <DesktopFleetKpis loading={loading && !vehicles.length} stats={statCards} selectedStatus={statusFilter} occupancy={occupancy} rentedCount={statusCounts.rented} total={vehicles.length} onSelect={setStatusFilter} />

      {loadError && vehicles.length > 0 && (
        <div role="alert" className="dispatch-results-summary rounded-lg border border-ck-line bg-ck-surface px-3 py-2">
          Dernière flotte chargée affichée.
          <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>Réessayer</Button>
        </div>
      )}

      <section aria-label="Registre de flotte" className="fleet-register-tools">
        <div className="flex flex-wrap gap-2 lg:hidden" aria-label="Filtrer les véhicules par statut">
          {statCards.map(stat => {
            const active = statusFilter === stat.key;
            return (
              <Button key={stat.key} type="button" size="sm" variant="ghost" aria-pressed={active}
                onClick={() => setStatusFilter(active ? "all" : stat.key)}
                className={cn("border border-transparent px-2.5", active && "border-line bg-surface-selected text-ck-ink")}>
                <span aria-hidden="true" className={cn("size-1.5 rounded-full", statusChipDotClass(stat.key))} />
                {stat.key === "maintenance" ? "Maintenance" : stat.label}
                <span className="tabular-nums text-ck-muted">{loading && !vehicles.length ? "—" : stat.count}</span>
              </Button>
            );
          })}
        </div>

        <div className="fleet-toolbar">
          <div className="fleet-search relative min-w-0">
            <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ck-muted" />
            <Input type="search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Marque, modèle, immatriculation…" aria-label="Rechercher un véhicule" className="ps-9" />
          </div>
          <div className="fleet-selects hidden min-w-0 gap-2 lg:grid lg:grid-cols-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger aria-label="Filtrer par statut" className="w-full"><SelectValue placeholder="Tous les statuts" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                {Object.entries(VEHICLE_STATUS).map(([key, value]) => <SelectItem key={key} value={key}>{value.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filtrer par catégorie" className="w-full"><SelectValue placeholder="Toutes catégories" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes catégories</SelectItem>
                {categories.map(category => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button ref={filterTriggerRef} type="button" variant="outline" onClick={() => setFilterSheetOpen(true)} className="fleet-filters"
            aria-label="Ouvrir les filtres avancés" aria-haspopup="dialog">
            <SlidersHorizontal /> <span className="hidden sm:inline">Filtres</span>
            {activeFilterCount > 0 && <span className="rounded-md bg-brand-soft px-1.5 text-xs tabular-nums text-brand-text">{activeFilterCount}</span>}
          </Button>
          <Tabs value={viewMode} onValueChange={value => setViewMode(value as FleetViewMode)} className="fleet-views hidden lg:flex">
            <TabsList aria-label="Affichage de la flotte au bureau" className="h-(--control-h)">
              <TabsTrigger value="grid"><LayoutGrid /> Grille</TabsTrigger>
              <TabsTrigger value="table"><List /> Tableau</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-ck-muted">
            {openingVehicleId ? "Chargement de la fiche…" : loading ? "Chargement de la flotte…" :
              <><strong className="font-semibold text-ck-ink">{formatNumber(filteredVehicles.length)}</strong> véhicule{filteredVehicles.length === 1 ? "" : "s"}{filteredVehicles.length !== vehicles.length ? ` sur ${formatNumber(vehicles.length)}` : ""}</>}
          </p>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            {hasActiveFilterOrSearch && (
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><RotateCcw /> Réinitialiser</Button>
            )}
            <div role="group" aria-label="Affichage de la flotte" className="flex gap-1 rounded-lg bg-surface-hover p-1 lg:hidden">
              <Button type="button" variant="ghost" size="sm" aria-pressed={mobileViewMode === "list"} onClick={() => setMobileViewMode("list")}
                className={cn(mobileViewMode === "list" && "bg-surface-card text-ck-ink")}><List /> Liste</Button>
              <Button type="button" variant="ghost" size="sm" aria-pressed={mobileViewMode === "cards"} onClick={() => setMobileViewMode("cards")}
                className={cn(mobileViewMode === "cards" && "bg-surface-card text-ck-ink")}><LayoutGrid /> Cartes</Button>
            </div>
          </div>
        </div>
      </section>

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
          <EmptyState icon="alert" title="Flotte indisponible"
            description="Impossible de charger les véhicules. Vérifiez votre connexion puis réessayez."
            action={<Button type="button" variant="outline" onClick={() => void loadData()}>Réessayer</Button>} />
        </div>
      ) : filteredVehicles.length === 0 ? (
        <EmptyState
          icon="vehicle"
          title={vehicles.length === 0 ? "Votre flotte est prête à démarrer" : "Aucun véhicule trouvé"}
          description={vehicles.length === 0 ? "Ajoutez votre premier véhicule pour commencer à gérer votre parc." : "Essayez une autre recherche ou ajustez les filtres sélectionnés."}
          action={
            <Button type="button" onClick={vehicles.length === 0 ? addVehicle : clearFilters} className="gap-2">
              {vehicles.length === 0 ? <><Plus className="size-4" /> Ajouter un véhicule</> : <><RotateCcw className="size-4" /> Effacer les filtres</>}
            </Button>
          }
          className="fleet-empty"
        />
      ) : (
        <>
          {mobileViewMode === "list" && (
            <div className="fleet-mobile-list grid gap-3 lg:hidden">
              {filteredVehicles.map(vehicle => <FleetVehicleRow key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle.id)} />)}
            </div>
          )}
          {(mobileViewMode === "cards" || viewMode === "grid") && (
            <div className={cn(FLEET_CARD_GRID, mobileViewMode === "list" && "hidden lg:grid", viewMode === "table" && "lg:hidden")}>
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
              onDelete={(vehicle) => void requestDelete(vehicle)}
              onMaintenance={(vehicle) => void updateVehicleStatus(vehicle, "maintenance")}
            />
          )}
        </>
      )}

      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent side="bottom" className="fleet-filter-sheet max-h-[min(88dvh,44rem)] gap-0 rounded-t-card border-t border-line bg-ck-surface p-0" onCloseAutoFocus={event => { event.preventDefault(); filterTriggerRef.current?.focus(); }}>
          <SheetHeader className="fleet-filter-header border-b border-line text-start">
            <SheetTitle className="text-sm font-bold text-ck-ink">Filtres avancés</SheetTitle>
            <SheetDescription className="text-xs text-ck-muted">Affinez la flotte par statut, catégorie et caractéristiques.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FilterSelect label="Statut" value={statusFilter} onValueChange={setStatusFilter} placeholder="Tous les statuts">
                <SelectItem value="all">Tous les statuts</SelectItem>
                {Object.entries(VEHICLE_STATUS).map(([key, value]) => <SelectItem key={key} value={key}>{value.label}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label="Catégorie" value={categoryFilter} onValueChange={setCategoryFilter} placeholder="Toutes catégories">
                <SelectItem value="all">Toutes catégories</SelectItem>
                {categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label="Carburant" value={fuelFilter} onValueChange={setFuelFilter} placeholder="Tous les carburants">
                <SelectItem value="all">Tous les carburants</SelectItem>
                {Object.entries(FUEL_TYPES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </FilterSelect>
              <FilterSelect label="Transmission" value={transmissionFilter} onValueChange={setTransmissionFilter} placeholder="Toutes transmissions">
                <SelectItem value="all">Toutes transmissions</SelectItem>
                {Object.entries(TRANSMISSION_TYPES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </FilterSelect>
            </div>
            <RangeFilter title="Prix TTC / jour" suffix="MAD" min={0} max={1200} step={50} range={priceRange} onChange={(value) => setPriceRange(value as [number, number])} />
            <RangeFilter title="Kilométrage" suffix="km" min={0} max={100000} step={5000} range={mileageRange} onChange={(value) => setMileageRange(value as [number, number])} />
          </div>
          <SheetFooter className="border-t border-ck-line bg-ck-surface px-4 py-3">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={clearFilters}>Effacer</Button>
              <Button type="button" onClick={() => setFilterSheetOpen(false)} variant="brand">Afficher {filteredVehicles.length} résultat{filteredVehicles.length === 1 ? "" : "s"}</Button>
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
          onDelete={() => { const vehicle = selectedVehicle; setSelectedVehicle(null); void requestDelete(vehicle); }}
          onCreateReservation={onCreateReservation ? () => createReservation(selectedVehicle) : undefined}
          onScheduleMaintenance={onScheduleMaintenance ? () => onScheduleMaintenance(selectedVehicle.id) : undefined}
          onMarkMaintenance={() => void updateVehicleStatus(selectedVehicle, "maintenance")}
          savingStatus={savingStatus}
        />
      )}
      {vehicleToDelete && (
        <Dialog open onOpenChange={(open) => !open && setVehicleToDelete(null)}>
          <DialogContent className="w-[95vw] max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><X className="size-4 text-ck-danger" /> Supprimer le véhicule ?</DialogTitle>
              <DialogDescription>{vehicleToDelete.brand} {vehicleToDelete.model} · {vehicleToDelete.plate}</DialogDescription>
            </DialogHeader>
            <p className="text-sm text-ck-muted">Le véhicule sera retiré de l'application et du site public. Cette action est irréversible.</p>
            {(deleteCounts.reservations + deleteCounts.maintenanceRecords + deleteCounts.expenses > 0) && (
              <div className="rounded-xl bg-ck-warning-soft p-3 text-sm text-ck-warning">
                <p className="font-semibold text-ck-warning">Ce véhicule a un historique :</p>
                <ul className="mt-1.5 space-y-0.5 text-xs text-ck-warning">
                  {deleteCounts.reservations > 0 && <li>• {deleteCounts.reservations} réservation(s)</li>}
                  {deleteCounts.maintenanceRecords > 0 && <li>• {deleteCounts.maintenanceRecords} maintenance(s)</li>}
                  {deleteCounts.expenses > 0 && <li>• {deleteCounts.expenses} dépense(s)</li>}
                </ul>
                <p className="mt-2 text-xs text-ck-warning">L'historique lié sera également supprimé après confirmation.</p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setVehicleToDelete(null)}>Annuler</Button>
              <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>{deleting ? "Suppression…" : "Supprimer définitivement"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

function DesktopFleetKpis({
  stats, selectedStatus, occupancy, rentedCount, total, onSelect, loading,
}: {
  stats: ReadonlyArray<{ key: string; label: string; count: number }>;
  selectedStatus: string;
  occupancy: number;
  rentedCount: number;
  total: number;
  onSelect: (status: string) => void;
  loading: boolean;
}) {
  return (
    <section aria-label="Indicateurs de la flotte" aria-busy={loading} className="fleet-metrics hidden lg:grid">
      {stats.map(stat => (
        <button key={stat.key} type="button" aria-pressed={selectedStatus === stat.key}
          onClick={() => onSelect(selectedStatus === stat.key ? "all" : stat.key)}
          className="fleet-metric flex min-w-0 flex-col items-start gap-1 text-start">
          <span className="flex items-center gap-2 text-xs text-ck-muted">
            <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", statusChipDotClass(stat.key))} />
            {stat.label}
          </span>
          <strong className="text-2xl font-semibold leading-none tabular-nums text-ck-ink">{loading ? "—" : formatNumber(stat.count)}</strong>
        </button>
      ))}
      <div className="fleet-metric flex min-w-0 flex-col gap-1">
        <span className="text-xs text-ck-muted">Taux d’occupation</span>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-2xl font-semibold leading-none tabular-nums text-ck-ink">{loading ? "—" : `${occupancy} %`}</strong>
          {!loading && <small className="text-ck-muted">{rentedCount} sur {total}</small>}
        </div>
      </div>
    </section>
  );
}

function statusChipDotClass(key: string) {
  if (key === "available") return "bg-ck-success-solid";
  if (key === "rented") return "bg-ck-info-solid";
  if (key === "maintenance") return "bg-ck-warning-solid";
  return "bg-ck-text-disabled";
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
  return (
    <div className="space-y-3 rounded-card bg-ck-sunken p-4">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs font-semibold text-ck-ink">{title}</Label>
        <span className="text-xs font-semibold tabular-nums text-ck-ink">{formatNumber(range[0])} – {formatNumber(range[1])} {suffix}</span>
      </div>
      <Slider min={min} max={max} step={step} value={range} onValueChange={onChange} thumbLabels={[`${title} minimum`, `${title} maximum`]} />
    </div>
  );
}

function FleetStatusBadge({ status, className }: { status: string; className?: string }) {
  const badge = FLEET_STATUS_BADGE[status] ?? { tone: "neutral" as StatusTone, label: "Statut inconnu" };
  return <StatusBadge tone={badge.tone} label={badge.label} className={className} />;
}

function FleetPhotoPlaceholder() {
  return <div className="flex flex-col items-center gap-2 text-ck-muted">
    <CarFront aria-hidden="true" className="size-8 stroke-[1.25]" />
    <span className="text-xs">Photo non renseignée</span>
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
  const price = effectivePrice(vehicle);
  const name = `${vehicle.brand} ${vehicle.model}`;
  const rental = vehicle.status === "rented" ? activeRentalEnd(vehicle) : undefined;
  const specs = [
    { label: FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType, Icon: Fuel },
    { label: TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission, Icon: Settings2 },
    { label: `${vehicle.seats} places`, Icon: UsersRound },
    { label: `${vehicle.doors} portes`, Icon: DoorOpen },
  ];

  return (
    <Card className="fleet-vehicle-card group relative min-w-0 gap-0 overflow-hidden">
      <button type="button" onClick={onClick} aria-label={`Ouvrir la fiche ${name}, ${vehicle.plate}`}
        className="flex h-full w-full min-w-0 flex-col rounded-card text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
        <div className="fleet-card-image relative w-full shrink-0 overflow-hidden bg-ck-hover">
          <VehicleImage vehicle={vehicle} alt={name} className="absolute inset-0 h-full w-full object-cover" fallback={<FleetPhotoPlaceholder />} />
          <div className="absolute inset-x-2 top-2 flex flex-wrap items-start justify-between gap-1.5">
            <FleetStatusBadge status={vehicle.status} />
            <span className="max-w-full break-words rounded-md bg-surface-card px-1.5 py-0.5 text-xs font-medium text-ck-ink">{vehicle.category?.name ?? "Sans catégorie"}</span>
          </div>
        </div>
        <div className="fleet-card-body flex w-full flex-1 flex-col">
          <div>
            <h3 className="break-words text-base font-semibold leading-tight text-ck-ink">{name}</h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <PlateBadge compact plate={vehicle.plate} />
              <span className="text-xs text-ck-muted">{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ""}</span>
            </div>
            {rental && <p className="mt-1.5 text-xs text-ck-muted">{availabilityLabel(vehicle)}</p>}
          </div>
          <ul className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs text-ck-ink">
            {specs.map(({ label, Icon }) => (
              <li key={label} className="flex min-w-0 items-center gap-1.5">
                <Icon aria-hidden="true" className="size-3.5 shrink-0 text-ck-muted" />
                <span className="[overflow-wrap:anywhere]">{label}</span>
              </li>
            ))}
          </ul>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-ck-muted">
              <span>Kilométrage</span><span className="font-semibold tabular-nums text-ck-ink">{formatNumber(vehicle.mileage)} km</span>
            </div>
            {vehicle.mileage > 0 && vehicle.mileage < 100000 && <meter className="fleet-mileage-meter mt-1" aria-label="Kilométrage sur un repère de 100 000 km" max={100000} value={vehicle.mileage} />}
          </div>
          <div className="fleet-card-price mt-auto border-t border-line pe-12">
            <p className="text-base font-bold tabular-nums text-ck-ink">{formatNumber(price)} <span className="text-xs font-medium text-ck-muted">MAD / jour TTC</span></p>
            {price > 0 && <p className="text-xs text-ck-muted">TVA 20 % incluse</p>}
          </div>
        </div>
      </button>
      <Button type="button" size="icon" variant="ghost" onClick={onEdit} className="absolute bottom-2 end-2"
        aria-label={`Modifier ${name}`} title="Modifier le véhicule"><Pencil /></Button>
    </Card>
  );
}

/** Ligne unique de caractéristiques : carburant · boîte · places. */
function FleetSpecsLine({ vehicle }: { vehicle: Vehicle }) {
  const fuel = FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType;
  const transmission =
    TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission;
  return <>{`${fuel} · ${transmission} · ${vehicle.seats} places`}</>;
}

/** Prix journalier — la donnée financière domine son étiquette. */
function FleetMobilePrice({ vehicle }: { vehicle: Vehicle }) {
  return (
    <p className="flex min-w-0 items-baseline gap-1.5">
      <span className="text-sm font-bold tabular-nums text-ck-ink">{formatNumber(effectivePrice(vehicle))}</span>
      <span className="h-meta truncate">MAD / jour TTC</span>
    </p>
  );
}

/** Vue LISTE — miniature 16/9 à gauche, informations à droite (défaut). */
function FleetVehicleRow({ vehicle, onClick }: { vehicle: Vehicle; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Ouvrir la fiche ${vehicle.brand} ${vehicle.model}, ${vehicle.plate}`}
      className="group flex w-full items-stretch gap-3 rounded-card border border-line bg-ck-surface p-3 text-start transition-colors hover:bg-ck-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
    >
      <div className="relative aspect-[16/9] w-[38%] max-w-36 shrink-0 overflow-hidden rounded-lg bg-ck-hover max-lg:dark:ring-1 max-lg:dark:ring-white/10">
        <VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-cover" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1">
        <h3 className="min-w-0 truncate text-sm font-semibold text-ck-ink">{vehicle.brand} {vehicle.model}</h3>
        {/* Kilométrage discret sous le nom + plaque (jamais rognée). */}
        <p className="flex min-w-0 items-center gap-2">
          <span className="h-meta tabular-nums">{formatNumber(vehicle.mileage)} km</span>
          <PlateBadge plate={vehicle.plate} className="shrink-0" />
        </p>
        {/* UNE ligne de specs : carburant · boîte · places. */}
        <p className="h-meta truncate">
          <FleetSpecsLine vehicle={vehicle} />
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <FleetStatusBadge status={vehicle.status} className="shrink-0" />
          <FleetMobilePrice vehicle={vehicle} />
        </div>
      </div>
    </button>
  );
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
  onDelete: (vehicle: Vehicle) => void;
  onMaintenance: (vehicle: Vehicle) => void;
}) {
  return (
    <Card className="fleet-table hidden min-w-0 gap-0 lg:block">
      <Table stickyHeader className="min-w-[44rem] table-fixed" containerClassName="max-h-[65dvh] overflow-auto overscroll-contain" scrollRegionLabel="Tableau de la flotte">
        <colgroup>
          <col className="w-[30%]" /><col className="w-[20%]" /><col className="w-[19%]" />
          <col className="w-[13%]" /><col className="w-[13%]" /><col className="w-[5%]" />
        </colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Véhicule</TableHead>
            <TableHead>Disponibilité</TableHead>
            <TableHead>Caractéristiques</TableHead>
            <TableHead data-align="end" aria-sort={sortMileage === "asc" ? "ascending" : sortMileage === "desc" ? "descending" : "none"}>
              <button type="button" onClick={onSortMileage} className="inline-flex items-center gap-1.5" aria-label="Trier par kilométrage">
                Kilométrage {sortMileage === "asc" ? <ArrowUp className="size-3.5" /> : sortMileage === "desc" ? <ArrowDown className="size-3.5" /> : <ArrowDownUp className="size-3.5" />}
              </button>
            </TableHead>
            <TableHead data-align="end">MAD / j TTC</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {vehicles.map(vehicle => {
            const name = `${vehicle.brand} ${vehicle.model}`;
            return (
              <TableRow key={vehicle.id} onClick={() => onView(vehicle)} className="cursor-pointer">
                <TableCell className="py-2">
                  <button type="button" aria-label={`Ouvrir la fiche ${name}, ${vehicle.plate}`}
                    onClick={event => { event.stopPropagation(); onView(vehicle); }}
                    className="flex w-full min-w-0 items-center gap-2 rounded-lg text-start">
                    <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-ck-hover"><VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-cover" /></span>
                    <span className="min-w-0">
                      <strong className="block break-words text-sm font-semibold text-ck-ink">{name}</strong>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ck-muted">
                        <PlateBadge compact plate={vehicle.plate} />
                        <span>{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ""}</span>
                        {vehicle.category?.name && <span>{vehicle.category.name}</span>}
                      </span>
                    </span>
                  </button>
                </TableCell>
                <TableCell className="py-2">
                  <FleetStatusBadge status={vehicle.status} />
                  <p className="mt-1 text-xs text-ck-muted">{availabilityLabel(vehicle)}</p>
                </TableCell>
                <TableCell className="py-2">
                  <p>{FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType}</p>
                  <p className="text-xs text-ck-muted">{TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission}</p>
                </TableCell>
                <TableCell data-align="end" className="font-medium whitespace-nowrap">{formatNumber(vehicle.mileage)} km</TableCell>
                <TableCell data-align="end" className="font-semibold">{formatNumber(effectivePrice(vehicle))}</TableCell>
                <TableCell className="px-1" data-align="center" onClick={event => event.stopPropagation()}>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="table-icon" aria-label={`Actions pour ${name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onView(vehicle)}><Eye /> Voir la fiche</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onEdit(vehicle)}><Pencil /> Modifier</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onMaintenance(vehicle)}><Wrench /> Mettre en maintenance</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(vehicle)}><X /> Supprimer</DropdownMenuItem>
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
    // eslint-disable-next-line @next/next/no-img-element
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
  savingStatus,
}: {
  vehicle: Vehicle;
  open: boolean;
  onClose: () => void;
  onRestoreFocus: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCreateReservation?: () => void;
  onScheduleMaintenance?: () => void;
  onMarkMaintenance: () => void;
  savingStatus: boolean;
}) {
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
    ["Carburant", FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType],
    ["Transmission", TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission],
    ["Places", vehicle.seats], ["Portes", vehicle.doors], ["Kilométrage", `${formatNumber(vehicle.mileage)} km`],
    ["Année", vehicle.year], ["Couleur", vehicle.color || "Non renseignée"],
  ];
  const showPhoto = (step: number) => setPhotoIndex(index => (index + step + photoCount) % photoCount);
  const maintenanceDisabled = savingStatus || vehicle.status === "maintenance";

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent layout="sections" data-fleet-detail="" onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus(); }}
        onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus(); }}
        className="max-w-3xl">
        <DialogHeader className="fleet-detail-header border-b border-line text-start">
          <p className="dispatch-label">Fiche du véhicule</p>
          <DialogTitle ref={titleRef} tabIndex={-1} className="fleet-detail-title break-words text-xl font-bold tracking-tight text-ck-ink sm:text-2xl">{name}</DialogTitle>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <FleetStatusBadge status={vehicle.status} />
            <PlateBadge compact plate={vehicle.plate} />
          </div>
          <DialogDescription className="mt-0.5 text-xs text-ck-muted">
            {vehicle.year} · {vehicle.color || "Couleur non renseignée"} · {vehicle.category?.name ?? "Sans catégorie"}
          </DialogDescription>
        </DialogHeader>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="icon" variant="ghost" aria-label="Actions du véhicule" className="absolute end-15 top-3">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onMarkMaintenance} disabled={maintenanceDisabled}>
              <Wrench /> {savingStatus ? "Mise à jour…" : vehicle.status === "maintenance" ? "Déjà en maintenance" : "Mettre en maintenance"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}><X /> Supprimer le véhicule</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tabs defaultValue="overview" onValueChange={() => bodyRef.current?.scrollTo({ top: 0 })} className="min-h-0 flex-1 gap-0">
          <div className="shrink-0 border-b border-line px-4 py-2 sm:px-5">
            <TabsList aria-label="Sections de la fiche véhicule" className="grid w-full grid-cols-4">
              <TabsTrigger value="overview" className="min-w-0 px-1 text-[12px]">Aperçu</TabsTrigger>
              <TabsTrigger value="availability" aria-label="Disponibilité" className="min-w-0 px-1 text-[12px]">Planning</TabsTrigger>
              <TabsTrigger value="documents" className="min-w-0 px-1 text-[12px]">Documents</TabsTrigger>
              <TabsTrigger value="pricing" className="min-w-0 px-1 text-[12px]">Tarifs</TabsTrigger>
            </TabsList>
          </div>
          <DialogBody ref={bodyRef} className="flex-1 px-4 py-4 sm:px-5" data-fleet-detail-body="" tabIndex={0} role="region" aria-label="Contenu de la fiche véhicule">
            <TabsContent value="overview" className="grid gap-4 md:grid-cols-2">
              <figure className="relative overflow-hidden rounded-card bg-ck-hover">
                <div className="h-[clamp(8rem,25vw,13rem)]">
                  {photoIndex === 0 || !gallery[photoIndex - 1] ? (
                    <VehicleImage vehicle={vehicle} alt={name} className="h-full w-full object-contain" fallback={<FleetPhotoPlaceholder />} />
                  ) : (
                    <FleetGalleryPhoto key={photoIndex} src={gallery[photoIndex - 1]} alt={`${name} — photo ${photoIndex + 1}`} />
                  )}
                </div>
                {photoCount > 1 && (
                  <figcaption className="flex items-center justify-between gap-2 border-t border-line bg-surface-card px-2 py-1">
                    <span aria-live="polite" className="ps-2 text-xs text-ck-muted">Photo {photoIndex + 1} / {photoCount}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon" aria-label="Photo précédente" onClick={() => showPhoto(-1)}><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
                      <Button type="button" variant="ghost" size="icon" aria-label="Photo suivante" onClick={() => showPhoto(1)}><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
                    </div>
                  </figcaption>
                )}
              </figure>
              <section aria-labelledby="fleet-vehicle-specifications">
                <h3 id="fleet-vehicle-specifications" className="mb-3 text-sm font-semibold text-ck-ink">Caractéristiques</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-card border border-line p-3.5 sm:grid-cols-3">
                  {specs.map(([label, value]) => <div key={label} className="min-w-0">
                    <dt className="text-xs text-ck-muted">{label}</dt>
                    <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-ck-ink">{value}</dd>
                  </div>)}
                </dl>
              </section>
              <div className="md:col-span-2"><TasrihVehicleInfoBlock vehicle={vehicle} /></div>
            </TabsContent>

            <TabsContent value="availability" className="space-y-4">
              <section className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line p-3.5">
                <h3 className="text-sm font-semibold text-ck-ink">Disponibilité actuelle</h3>
                <span className="text-sm text-ck-muted">{availabilityLabel(vehicle)}</span>
              </section>
              <AvailabilityCalendar month={visibleMonth} onMonthChange={setVisibleMonth} reservations={reservations} status={vehicle.status} />
              <section className="rounded-card border border-line p-3.5" aria-labelledby="fleet-upcoming">
                <h3 id="fleet-upcoming" className="text-sm font-semibold text-ck-ink">Réservations à venir</h3>
                {upcoming.length ? <ul className="mt-2 divide-y divide-line">
                  {upcoming.map(r => <li className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm" key={r.id}>
                    <span className="font-medium text-ck-ink">{r.reference || "Réservation"}</span>
                    <span className="text-ck-muted">{formatDate(r.startDate)} — {formatDate(r.endDate)}</span>
                  </li>)}
                </ul> : <p className="mt-2 text-sm text-ck-muted">Aucun départ à venir dans les réservations chargées.</p>}
              </section>
            </TabsContent>

            <TabsContent value="documents">
              <div className="divide-y divide-line rounded-card border border-line">
                <DocumentTile icon="security" label="Assurance auto" date={vehicle.insuranceExpiry} />
                <div className="flex items-center gap-3 p-3">
                  <TypeIcon type="doc" />
                  <div><p className="h-data-2">Carte grise</p><p className="h-meta mt-0.5">{vehicle.carteGriseExpiry ? `Date enregistrée : ${formatDate(vehicle.carteGriseExpiry)}` : "Date non renseignée"}</p></div>
                </div>
                <DocumentTile icon="checklist-done" label="Visite technique (CTM)" date={vehicle.technicalInspection} critical />
                <DocumentTile icon="receipt" label="Vignette annuelle" date={vehicle.vignetteExpiry} />
              </div>
            </TabsContent>

            <TabsContent value="pricing" className="space-y-4">
              <section className="rounded-card border border-line p-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-sm font-semibold text-ck-ink">Tarif journalier</h3>
                  <p className="font-bold tabular-nums text-ck-ink">{formatMAD(rates.basePriceDay)} <span className="text-xs font-medium text-ck-muted">TTC</span></p>
                </div>
                <p className="mt-1 text-xs text-ck-muted">{vehicle.priceDay != null ? "Tarif spécifique au véhicule" : `Tarif de la catégorie ${vehicle.category?.name ?? ""}`}{rates.basePriceDay > 0 ? " · TVA 20 % incluse" : ""}</p>
                {(rates.price3to6Days != null || rates.price7plusDays != null) && <dl className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
                  {rates.price3to6Days != null && <div className="flex justify-between gap-2"><dt>3 à 6 jours</dt><dd>{formatMAD(rates.price3to6Days)} / jour</dd></div>}
                  {rates.price7plusDays != null && <div className="flex justify-between gap-2"><dt>7 jours et plus</dt><dd>{formatMAD(rates.price7plusDays)} / jour</dd></div>}
                </dl>}
              </section>
              <div className="rounded-card border border-line">
                <div className="border-b border-line px-4 py-3"><h3 className="text-sm font-semibold text-ck-ink">Tarifs enregistrés</h3><p className="mt-0.5 text-xs text-ck-muted">Montants journaliers issus des réservations chargées.</p></div>
                {priceRows.length ? <ul className="divide-y divide-line">{priceRows.map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><div><p className="text-sm font-medium text-ck-ink">{r.reference || "Location"}</p><p className="text-xs text-ck-muted">{formatDate(r.startDate)}</p></div><p className="text-sm font-semibold tabular-nums text-ck-ink">{formatMAD(r.dailyPriceHT)} TTC</p></li>)}</ul> : <p className="px-4 py-4 text-sm text-ck-muted">Aucune réservation avec un tarif enregistré.</p>}
              </div>
            </TabsContent>
          </DialogBody>
        </Tabs>

        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-5">
          <Button type="button" variant="outline" onClick={onEdit}><Pencil /> Modifier</Button>
          {onScheduleMaintenance && <Button type="button" variant="ghost" onClick={onScheduleMaintenance} aria-label="Planifier une maintenance"><Wrench /> Maintenance</Button>}
          {onCreateReservation && <Button type="button" onClick={onCreateReservation} className="col-span-2"><Plus /> Créer une réservation</Button>}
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
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const today = new Date();
  const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(month);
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
        <div><p className="text-xs font-bold text-ck-ink">Calendrier de disponibilité</p><p className="mt-0.5 text-ck-micro capitalize text-ck-muted">{monthLabel}</p></div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label="Mois précédent" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="size-10 rounded-lg"><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Mois suivant" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="size-10 rounded-lg"><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"].map((day) => <span key={day} className="py-1 text-ck-micro font-semibold text-ck-muted">{day}</span>)}
        {days.map(({ date, reserved }, index) => {
          if (!date) return <span aria-hidden="true" key={`blank-${index}`} />;
          const past = date < new Date(today.getFullYear(), today.getMonth(), today.getDate());
          const isToday = date.toDateString() === today.toDateString();
          return (
            <span
              key={date.toISOString()}
              title={reserved ? "Réservation" : unavailable ? "Véhicule indisponible" : past ? undefined : "Disponible"}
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
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-success-solid" />Disponible</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-reserved-solid" />Réservation</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ck-warning-solid" />Non disponible</span>
      </div>
      <div className="mt-3 rounded-lg bg-ck-sunken px-3 py-2.5 text-ck-micro text-ck-muted">
        Les créneaux réservés sont issus des réservations ouvertes chargées pour ce véhicule.
      </div>
    </div>
  );
}
