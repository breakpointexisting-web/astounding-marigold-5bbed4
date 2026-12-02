"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  CalendarDays,
  CalendarRange,
  CarFront,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  DoorOpen,
  Eye,
  FileText,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { Amount, TypeIcon } from "@/components/shared/semantic-colors";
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
import { formatDate, formatMAD, formatNumber } from "@/lib/format";
import { toast } from "@/lib/sonner-util";
import {
  CategoriesDialog,
  DocumentTile,
  InfoTile,
  VehicleFormDialog,
  type Category,
  type Vehicle,
} from "@/components/views/vehicles-view";
import { TasrihVehicleInfoBlock } from "@/components/views/tasrih-vehicle-info";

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

/**
 * Bordure de carte selon le statut — 1 px (le filet `border` de Card) :
 * on met en évidence les EXCEPTIONS (loué, maintenance, indisponible),
 * l'état normal reste neutre (border-ck-line). Le `!` suit le motif existant
 * de l'app : la règle non layerée « [data-slot="card"] » de globals.css
 * force sinon var(--ck-line) sur TOUTE carte, et écraserait la teinte.
 * Loué = bleu · Réservé = violet · Maintenance = warning (ambre) ·
 * Hors service = ardoise (neutre, jamais rouge : ce n'est pas un danger).
 */
const STATUS_BORDER_CLASS: Record<string, string> = {
  rented: "!border-ck-info-solid",
  reserved: "!border-ck-reserved-solid",
  maintenance: "!border-ck-warning-solid",
  out_of_service: "!border-ck-slate-solid",
};

/* Plaques : `PlateBadge` canonique (`cockpit/ck-primitives.tsx`, 3 cellules
   numéro | lettre | préfecture, toujours LTR) — phase 4, étape 1.
   L'ancienne pastille unique `PLATE_CHIP_CLASS` est supprimée. */

function effectivePrice(vehicle: Vehicle) {
  return vehicle.priceDay ?? vehicle.category?.basePriceDay ?? 0;
}

function availabilityLabel(vehicle: Vehicle) {
  if (vehicle.status === "rented") {
    const rental = vehicle.reservations?.find((reservation: any) => reservation.endDate);
    if (rental?.endDate) {
      const dayMonth = new Intl.DateTimeFormat("fr-MA", { day: "2-digit", month: "2-digit" }).format(new Date(rental.endDate));
      return `Loué jusqu'au ${dayMonth}`;
    }
    return "Loué jusqu'au 18/10";
  }
  if (vehicle.status === "maintenance" || vehicle.status === "out_of_service") return "Indisponible";
  if (vehicle.status === "reserved") return "Réservation à venir";
  return "Disponible maintenant";
}

export function FleetManagementView({
  initialSearch,
  initialStatus,
  onCreateReservation,
  createFormIntent,
  onCreateFormIntentHandled,
}: {
  initialStatus?: import("@/lib/cockpit/dashboard-types").FleetSlice["id"];
  initialSearch?: { query: string; nonce: number };
  onCreateReservation?: (vehicleId: string) => void;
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
  /* Affichage MOBILE de la flotte — présentation pure, aucun effet sur les
     données ni sur les filtres. La vue LISTE (miniature à gauche,
     informations à droite) est le défaut ; la vue CARTES montre la photo
     en 16/9 pleine largeur. Le desktop garde son propre mode (`viewMode`). */
  const [mobileViewMode, setMobileViewMode] = useState<"list" | "cards">("list");
  const [sortMileage, setSortMileage] = useState<MileageSort>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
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
  // Un filtre ou une recherche est-il actif ? Sert au bouton « Réinitialiser »
  // et, sur mobile, à masquer « N véhicules affichés » quand il n'y a rien à
  // filtrer (le compteur n'apporte alors aucune information).
  const hasActiveFilterOrSearch = Boolean(search) || statusFilter !== "all" || categoryFilter !== "all" || activeAdvancedFilters > 0;
  const occupancy = vehicles.length ? Math.floor((statusCounts.rented / vehicles.length) * 100) : 0;

  const statCards = [
    { key: "all", label: "Total", count: vehicles.length, Icon: CarFront, tone: "slate" },
    { key: "available", label: "Disponible", count: statusCounts.available, Icon: CheckCircle2, tone: "emerald" },
    { key: "rented", label: "Loué", count: statusCounts.rented, Icon: CalendarRange, tone: "blue" },
    { key: "maintenance", label: "En maintenance", count: statusCounts.maintenance, Icon: Wrench, tone: "amber" },
  ] as const;

  const handleView = async (vehicle: Vehicle) => {
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}`);
      if (!response.ok) throw new Error("Fiche introuvable");
      setSelectedVehicle(await response.json());
    } catch {
      toast.error("Impossible de charger le détail du véhicule.");
    }
  };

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
      setSelectedVehicle(null);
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
      /* Mobile : plus de fond propre à la vue — la page hérite du BLANC
         peint par la zone principale (main), identique derrière l'en-tête
         (transparent) et derrière le contenu. px-4 sur les côtés (le -m-3
         annule le p-3 de main) ; le double vide de bas (pb-28 de la vue +
         pb-28 de main) est supprimé — seul le dégagement de la barre du bas
         (main) reste. Desktop inchangé. */
      className="-m-3 min-h-full px-4 py-3 text-ck-ink gap-4 max-lg:bg-transparent lg:px-3 lg:gap-3 lg:pb-3"
      header={
        /* Conteneur `contents` : la barre sticky du haut doit être bornée par
           la PAGE entière (PageShell), pas par le seul bloc titre — sinon elle
           sort de l'écran au premier défilement. Le plein bord mobile (-mx-4,
           le px-4 de PageShell) est passé à la barre et au bloc titre. */
        <div className="contents">
        <AppHeader
          title="Flotte de véhicules"
          typeIcon="vehicle"
          className="max-lg:-mx-4"
          subtitle={
            <>
              {/* Mobile : le compte seul — jamais tronqué. Desktop : le
                  sous-titre descriptif historique est conservé. */}
              <span className="lg:hidden">{vehicles.length} véhicule{vehicles.length === 1 ? "" : "s"}</span>
              <span className="hidden lg:inline">{vehicles.length} véhicule{vehicles.length === 1 ? "" : "s"} · Gérez votre parc automobile et les documents associés</span>
            </>
          }
          actions={<>
            <Button type="button" variant="outline" onClick={syncPublicSite} disabled={syncing} title="Vérifier la liaison avec le site public et purger ses caches" className="hidden h-10 gap-2 px-4 lg:inline-flex">
              <RefreshCw className={cn("size-4", syncing && "animate-spin")} />{syncing ? "Synchronisation…" : "Synchro site public"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowCategories(true)} className="hidden h-10 gap-2 px-4 lg:inline-flex">
              <Tags className="size-4" /> Tarifs & catégories
            </Button>
            <Button type="button" variant="brand" onClick={addVehicle} className="hidden h-10 gap-2 px-4 lg:inline-flex">
              <Plus className="size-4" /> Ajouter un véhicule
            </Button>
          </>}
        />
        </div>
      }
    >

      <DesktopFleetKpis stats={statCards} selectedStatus={statusFilter} occupancy={occupancy} rentedCount={statusCounts.rented} total={vehicles.length} onSelect={setStatusFilter} />

      {loadError && vehicles.length > 0 && (
        <div role="alert" className="dispatch-results-summary rounded-lg border border-ck-line bg-ck-surface px-3 py-2">
          Dernière flotte chargée affichée.
          <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>Réessayer</Button>
        </div>
      )}

      {/* KPI mobiles : filtres instantanés, puis recherche collée SOUS la
          barre de l'en-tête (h-14 + safe-area) qui reste au-dessus (z-30).
          Le trait pleine largeur sous la recherche est supprimé ; le bandeau
          reprend le fond de page #FFFFFF (bg-ck-sunken) pour fondre avec le
          reste. Le -mb-3 compense le pb-3 du bandeau : sans filtre actif,
          le vide entre la recherche et la première carte tombe à 16 px
          (le gap-4 de PageShell), tout en gardant un tampon de défilement
          quand le bandeau est collé. */}
      <div className={cn("sticky top-[var(--app-header-h)] z-20 -mx-4 space-y-3 bg-ck-sunken px-4 pb-3 pt-2 lg:hidden", !hasActiveFilterOrSearch && "-mb-3")}>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 scrollbar-hide" aria-label="Filtrer les véhicules par statut">
          {statCards.map((stat) => {
            const active = statusFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() => setStatusFilter(active ? "all" : stat.key)}
                aria-pressed={active}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]",
                  active ? statusChipActiveClass(stat.key) : "border-ck-line/60 bg-ck-surface text-ck-ink",
                )}
              >
                <span className={cn("size-1.5 rounded-full", statusChipDotClass(stat.key))} />
                {stat.key === "maintenance" ? "Maintenance" : stat.label}
                <span className={cn("tabular-nums", "text-ck-muted")}>{stat.count}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ck-muted" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher un véhicule…"
              aria-label="Rechercher un véhicule"
              className="h-11 rounded-xl border border-ck-line/60 bg-ck-surface ps-10 text-sm shadow-ck-1  placeholder:text-ck-muted focus-visible:ring-brand/20"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Ouvrir les filtres"
            onClick={() => setFilterSheetOpen(true)}
            className="relative size-11 shrink-0 rounded-xl border border-ck-line/60 bg-ck-surface text-ck-ink shadow-ck-1  hover:bg-ck-hover"
          >
            <SlidersHorizontal className="size-4" />
            {activeAdvancedFilters > 0 && <span className="absolute -end-1 -top-1 flex size-5 items-center justify-center rounded-full bg-ck-ink text-ck-micro font-bold text-ck-on-ink">{activeAdvancedFilters}</span>}
          </Button>
        </div>
      </div>

      {/* Commande desktop : vue, recherche, filtres rapides et filtres avancés. */}
      <div className="hidden flex-wrap items-center gap-2 rounded-xl border border-ck-line/60 bg-ck-surface p-3 shadow-ck-1  lg:flex xl:flex-nowrap">
        <Tabs value={viewMode} onValueChange={(value) => setViewMode(value as FleetViewMode)} className="shrink-0">
          <TabsList className="h-10 rounded-xl bg-ck-hover p-1">
            <TabsTrigger value="grid" className="h-8 gap-1.5 rounded-lg px-3 text-xs data-[state=active]:bg-ck-surface data-[state=active]:shadow-ck-1 dark:data-[state=active]:shadow-none"><LayoutGrid className="size-3.5" /> Grille</TabsTrigger>
            <TabsTrigger value="table" className="h-8 gap-1.5 rounded-lg px-3 text-xs data-[state=active]:bg-ck-surface data-[state=active]:shadow-ck-1 dark:data-[state=active]:shadow-none"><List className="size-3.5" /> Tableau</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative min-w-47.5 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ck-muted" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher un véhicule…" aria-label="Rechercher un véhicule" className="h-10 rounded-xl border border-ck-line/60 bg-ck-surface ps-10 text-sm shadow-none placeholder:text-ck-muted focus-visible:ring-brand/20" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger aria-label="Filtrer par statut" className="h-10 w-39 shrink-0 rounded-xl border border-ck-line/60 bg-ck-surface text-xs shadow-none"><SelectValue placeholder="Tous les statuts" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tous les statuts</SelectItem>
            {Object.entries(VEHICLE_STATUS).map(([key, value]) => <SelectItem key={key} value={key}>{value.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger aria-label="Filtrer par catégorie" className="h-10 w-40 shrink-0 rounded-xl border border-ck-line/60 bg-ck-surface text-xs shadow-none"><SelectValue placeholder="Toutes catégories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toutes catégories</SelectItem>
            {categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" variant="outline" onClick={() => setFilterSheetOpen(true)} className="h-10 shrink-0 gap-2 rounded-xl border border-ck-line/60 bg-ck-surface px-3 text-xs text-ck-ink shadow-none hover:bg-ck-hover">
          <SlidersHorizontal className="size-4" /> Filtres avancés
          {activeAdvancedFilters > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-ck-ink text-ck-micro font-bold text-ck-on-ink">{activeAdvancedFilters}</span>}
        </Button>
      </div>

      {/* Compteur desktop — la ligne mobile équivalente (compteur + bascule
          liste/cartes) est rendue plus bas, dans le bloc mobile. */}
      <div className="hidden items-center justify-between gap-3 px-0.5 text-xs text-ck-muted lg:flex">
        <p aria-live="polite" className="text-ck-muted">
          {loading ? "Chargement de la flotte…" : `${filteredVehicles.length} véhicule${filteredVehicles.length === 1 ? "" : "s"} affiché${filteredVehicles.length === 1 ? "" : "s"}`}
          {!loading && filteredVehicles.length !== vehicles.length && <span> sur {vehicles.length}</span>}
        </p>
        {hasActiveFilterOrSearch && (
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters} className="gap-1.5 px-2 text-xs text-ck-muted hover:text-ck-ink"><RotateCcw className="size-3.5" /> Réinitialiser</Button>
        )}
      </div>

      {/* Bascule d'affichage MOBILE — en tête de liste, mobile uniquement.
          Vue LISTE par défaut (miniature à gauche, informations à droite) ;
          vue CARTES (photo 16/9 pleine largeur). Les deux segments sont des
          cibles de 48 px et exposent leur état (`aria-pressed`). */}
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <p aria-live="polite" className="h-meta min-w-0 truncate">
          {loading ? "Chargement…" : `${filteredVehicles.length} véhicule${filteredVehicles.length === 1 ? "" : "s"}`}
          {!loading && filteredVehicles.length !== vehicles.length && <span> sur {vehicles.length}</span>}
        </p>
        <div role="group" aria-label="Affichage de la flotte" className="flex shrink-0 items-center gap-1 rounded-xl bg-ck-hover p-1">
          <button
            type="button"
            aria-pressed={mobileViewMode === "list"}
            onClick={() => setMobileViewMode("list")}
            className={cn(
              "flex h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]",
              mobileViewMode === "list" ? "bg-ck-surface text-ck-ink shadow-ck-1 dark:bg-ck-raised dark:text-ck-ink" : "text-ck-muted dark:text-ck-muted",
            )}
          >
            <List className="size-4" /> Liste
          </button>
          <button
            type="button"
            aria-pressed={mobileViewMode === "cards"}
            onClick={() => setMobileViewMode("cards")}
            className={cn(
              "flex h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]",
              mobileViewMode === "cards" ? "bg-ck-surface text-ck-ink shadow-ck-1 dark:bg-ck-raised dark:text-ck-ink" : "text-ck-muted dark:text-ck-muted",
            )}
          >
            <LayoutGrid className="size-4" /> Cartes
          </button>
        </div>
      </div>

      {hasActiveFilterOrSearch && (
        <div className="dispatch-results-summary lg:hidden">
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}><RotateCcw className="size-3.5" /> Réinitialiser les filtres</Button>
        </div>
      )}

      {loading ? (
        <>
          {/* Mobile : lignes de liste (~112 px, fideles aux vraies lignes) ;
              desktop : cartes (~384 px). `Skeleton` unique (phase 3,
              audit P2-6 : l'ancien squelette montrait 8 cartes vierges
              de 390 px sur tous les viewports, mobile compris). */}
          <div className="flex flex-col gap-3 lg:hidden">
            {Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-28 rounded-xl" />)}
          </div>
          <div className="hidden gap-3 lg:grid lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-96 rounded-xl" />)}
          </div>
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
          className="min-h-80"
        />
      ) : (
        <>
          {/* La liste mobile reste mono-colonne quel que soit le mode
              desktop, et suit la bascule liste/cartes ci-dessus. La carte
              mobile est allégée : photo 16/9, badge de statut, nom, plaque,
              UNE ligne de specs et le prix / jour (le kilométrage reste en
              texte discret sous le nom ; ni barre de kilométrage ni ligne
              « portes »). Desktop inchangé : `FleetVehicleCard` ci-dessous. */}
          {mobileViewMode === "list" ? (
            <div className="flex flex-col gap-3 lg:hidden">
              {filteredVehicles.map((vehicle) => <FleetVehicleRow key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle)} />)}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:hidden">
              {filteredVehicles.map((vehicle) => <FleetVehicleMobileCard key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle)} />)}
            </div>
          )}
          {viewMode === "grid" && (
            <div className="hidden gap-3 lg:grid lg:grid-cols-3 xl:grid-cols-4">
              {filteredVehicles.map((vehicle) => <FleetVehicleCard key={vehicle.id} vehicle={vehicle} onClick={() => void handleView(vehicle)} onEdit={() => { setEditingVehicle(vehicle); setShowForm(true); }} />)}
            </div>
          )}
          {viewMode === "table" && (
            <FleetVehicleTable
              vehicles={filteredVehicles}
              sortMileage={sortMileage}
              onSortMileage={() => setSortMileage((current) => current === "asc" ? "desc" : "asc")}
              onView={(vehicle) => void handleView(vehicle)}
              onEdit={(vehicle) => { setEditingVehicle(vehicle); setShowForm(true); }}
              onDelete={(vehicle) => void requestDelete(vehicle)}
              onMaintenance={(vehicle) => void updateVehicleStatus(vehicle, "maintenance")}
            />
          )}
        </>
      )}

      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] gap-0 rounded-t-2xl border-t border-ck-line/60 bg-ck-surface p-0">
          <SheetHeader className="border-b border-ck-line px-4 py-3 pe-12 text-start">
            <SheetTitle className="text-sm font-bold text-ck-ink">Filtres avancés</SheetTitle>
            <SheetDescription className="text-xs text-ck-muted">Affinez la flotte par statut, catégorie et caractéristiques.</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 overflow-y-auto px-4 py-4">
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
            <RangeFilter title="Prix HT / jour" suffix="MAD" min={0} max={1200} step={50} range={priceRange} onChange={(value) => setPriceRange(value as [number, number])} />
            <RangeFilter title="Kilométrage" suffix="km" min={0} max={100000} step={5000} range={mileageRange} onChange={(value) => setMileageRange(value as [number, number])} />
          </div>
          <SheetFooter className="border-t border-ck-line bg-ck-surface px-4 py-3">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={clearFilters} className="h-11 rounded-xl border-ck-line/60 bg-ck-surface">Effacer</Button>
              <Button type="button" onClick={() => setFilterSheetOpen(false)} className="h-11 rounded-xl" variant="brand">Afficher {filteredVehicles.length} résultat{filteredVehicles.length === 1 ? "" : "s"}</Button>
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
          vehicle={selectedVehicle}
          onClose={() => setSelectedVehicle(null)}
          onEdit={() => { setEditingVehicle(selectedVehicle); setSelectedVehicle(null); setShowForm(true); }}
          onDelete={() => { const vehicle = selectedVehicle; setSelectedVehicle(null); void requestDelete(vehicle); }}
          onCreateReservation={() => createReservation(selectedVehicle)}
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
  stats,
  selectedStatus,
  occupancy,
  rentedCount,
  total,
  onSelect,
}: {
  stats: ReadonlyArray<{ key: string; label: string; count: number; Icon: React.ComponentType<{ className?: string }>; tone: string }>;
  selectedStatus: string;
  occupancy: number;
  rentedCount: number;
  total: number;
  onSelect: (status: string) => void;
}) {
  return (
    <section aria-label="Indicateurs de la flotte" className="dispatch-metrics dispatch-fleet-metrics hidden gap-3 lg:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(180px,0.95fr)]">
      {stats.map((stat) => {
        const active = selectedStatus === stat.key;
        const borderColor = stat.key === "available" ? "border-s-success-solid" : stat.key === "rented" ? "border-s-info-solid" : stat.key === "maintenance" ? "border-s-warning-solid" : "border-s-slate-solid";
        const Icon = stat.Icon;
        const iconColor = stat.tone === "emerald" ? "bg-ck-success-soft text-ck-success" : stat.tone === "blue" ? "bg-ck-info-soft text-ck-info" : stat.tone === "amber" ? "bg-ck-warning-soft text-ck-warning" : "bg-ck-hover text-ck-ink";
        return (
          <button
            key={stat.key}
            type="button"
            onClick={() => onSelect(active ? "all" : stat.key)}
            aria-pressed={active}
            className={cn(
              "flex min-w-0 items-center justify-between rounded-xl border border-ck-line/60 border-s-4 bg-ck-surface px-4 py-3.5 text-start shadow-ck-1 transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-ck-line-strong hover:bg-ck-hover/40 focus-visible:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30",
              active ? borderColor : "border-s-transparent",
              active && stat.key === "all" && "ring-1 ring-ck-line-strong",
            )}
          >
            <div className="min-w-0">
              <p className="truncate text-ck-meta font-normal text-ck-muted">{stat.label}</p>
              <p className="mt-1 ck-kpi">{stat.count}</p>
              <span aria-hidden="true" className="studio-fleet-meter"><i style={{ width: `${total ? stat.count * 100 / total : 0}%` }} /></span>
            </div>
            <span className={cn("ms-2 flex size-9 shrink-0 items-center justify-center rounded-xl", iconColor)}><Icon className="size-4" /></span>
          </button>
        );
      })}
      <div className="flex min-w-0 flex-col justify-center rounded-xl border border-ck-line/60 bg-ck-surface px-4 py-3 shadow-ck-1 ">
        <div className="flex items-center justify-between gap-2">
          <span className="text-ck-meta font-normal text-ck-muted">Taux d'occupation</span>
          <span className="ck-kpi">{occupancy}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ck-hover"><div className="h-full rounded-full bg-ck-info-strong" style={{ width: `${occupancy}%` }} /></div>
        <span className="mt-1.5 text-ck-meta text-ck-muted">{rentedCount} véhicule{rentedCount === 1 ? "" : "s"} sur {total}</span>
      </div>
    </section>
  );
}

function statusChipActiveClass(key: string) {
  // État actif neutre (convention cockpit : TabButton) : le statut reste
  // porté par le point coloré, jamais par un aplat de marque.
  return "border-ck-line-strong bg-ck-surface text-ck-ink shadow-ck-1";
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
        <SelectTrigger aria-label={label} className="h-11 w-full rounded-xl border-ck-line/60 bg-ck-surface"><SelectValue placeholder={placeholder} /></SelectTrigger>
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
    <div className="space-y-3 rounded-xl border border-ck-line bg-ck-sunken px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs font-semibold text-ck-ink">{title}</Label>
        <span className="text-xs font-semibold tabular-nums text-ck-ink">{formatNumber(range[0])} – {formatNumber(range[1])} {suffix}</span>
      </div>
      <Slider min={min} max={max} step={step} value={range} onValueChange={onChange} aria-label={title} />
    </div>
  );
}

function FleetStatusBadge({ status, className }: { status: string; className?: string }) {
  const badge = FLEET_STATUS_BADGE[status] ?? { tone: "neutral" as StatusTone, label: "Statut inconnu" };
  return <StatusBadge tone={badge.tone} label={badge.label} className={className} />;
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
  const mileageProgress = Math.min(100, Math.round((vehicle.mileage / 100000) * 100));
  const specs = [
    { label: FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType, Icon: Fuel },
    { label: TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission, Icon: Settings2 },
    { label: `${vehicle.seats} places`, Icon: UsersRound },
    { label: `${vehicle.doors} portes`, Icon: DoorOpen },
  ];
  /* Ligne d'état — construite UNIQUEMENT à partir des réservations déjà
     chargées par /api/vehicles (location active : statut + date de fin).
     Le nom du client n'est pas renvoyé par cette route : on n'ajoute
     AUCUNE requête, la ligne se limite à « jusqu'au JJ/MM ». */
  const activeRental = vehicle.reservations?.find((reservation: any) => reservation.endDate);
  const statusLine =
    vehicle.status === "rented" && activeRental?.endDate ? (
      <p className="mt-2 flex min-w-0 items-center gap-2 text-xs font-medium text-ck-ink">
        <TypeIcon type="date" />
        <span className="min-w-0">jusqu'au {new Intl.DateTimeFormat("fr-MA", { day: "2-digit", month: "2-digit" }).format(new Date(activeRental.endDate))}</span>
      </p>
    ) : null;

  return (
    <Card className={cn(
      "group relative gap-0 overflow-hidden rounded-xl border bg-ck-surface p-0 shadow-ck-1 transition-colors duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:border-ck-line-strong",
      STATUS_BORDER_CLASS[vehicle.status] ?? "border-ck-line dark:border-ck-line",
    )}>
      <button type="button" onClick={onClick} aria-label={`Ouvrir la fiche ${vehicle.brand} ${vehicle.model}, ${vehicle.plate}`} className="block w-full text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50">
        <div className="relative aspect-[16/10] overflow-hidden bg-ck-hover max-lg:dark:ring-1 max-lg:dark:ring-white/10">
          <VehicleImage
            vehicle={vehicle}
            alt={`${vehicle.brand} ${vehicle.model}`}
            className="h-full w-full object-cover"
            fallback={<div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-ck-raised text-ck-muted"><CarFront className="relative size-12 stroke-[1.2]" /><span className="relative mt-2 text-ck-micro font-bold">{vehicle.brand}</span></div>}
          />
          <div className="absolute start-3 top-3"><FleetStatusBadge status={vehicle.status} className="" /></div>
          <div className="absolute end-3 top-3 rounded-md bg-ck-ink/70 px-1.5 py-0.5 text-ck-micro font-semibold text-ck-on-ink">{vehicle.category?.name ?? "Sans catégorie"}</div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
        <div className="p-4">
          {/* Titre + plaque : la rangée passe à la ligne quand l'espace manque
              (zoom 200 %) — la plaque n'est jamais rognée. */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h3 className="min-w-0 text-base font-bold leading-5 tracking-tight text-ck-ink">{vehicle.brand} {vehicle.model}</h3>
            <PlateBadge plate={vehicle.plate} />
          </div>
          <p className="mt-1 text-ck-sm font-normal text-ck-muted">{vehicle.year}{vehicle.color ? ` · ${vehicle.color}` : ""}</p>
          {statusLine}
          {/* Spécifications : pastilles neutres en flex-wrap — elles passent
              à la ligne au lieu d'être coupées (« 4 portes » tronqué). */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-ck-micro font-medium lg:grid lg:grid-cols-2 lg:gap-x-2 lg:gap-y-2">
            {specs.map(({ label, Icon }) => (
              <div key={label} className="flex max-w-full items-center gap-1.5 rounded-lg bg-ck-raised px-2 py-1 text-ck-ink">
                <Icon className="size-3.5 shrink-0" /><span>{label}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t border-ck-line pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-xs text-ck-muted"><TypeIcon type="vehicle" name="mileage" /> Kilométrage</span>
              <span className="shrink-0 font-semibold tabular-nums text-ck-ink">{formatNumber(vehicle.mileage)} km</span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-ck-info-soft" aria-label={`Kilométrage : ${mileageProgress}% du repère de 100 000 km`}><div className="h-full rounded-full bg-ck-info-solid" style={{ width: `${mileageProgress}%` }} /></div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 border-t border-ck-line pt-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-ck-micro font-semibold text-ck-muted"><TypeIcon type="money" /> Tarif / jour TTC</p>
              <Amount variant="neutral" className="mt-0.5 block text-[20px] leading-none tracking-tight">{formatNumber(effectivePrice(vehicle))} <span className="text-xs font-semibold text-ck-muted">MAD</span></Amount>
            </div>
            {effectivePrice(vehicle) > 0 && (
              <span className="pb-0.5 text-ck-micro font-medium text-ck-muted">TVA 20 % incluse</span>
            )}
          </div>
        </div>
      </button>
      <div className="hidden items-center justify-between border-t border-ck-line bg-ck-surface/95 px-4 py-2.5 text-xs transition lg:flex lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
        <span className="font-medium text-ck-muted">Actions rapides</span>
        <div className="flex items-center gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={onClick} className="gap-1.5 px-2 text-ck-ink"><Eye className="size-3.5" /> Détails</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onEdit} className="gap-1.5 px-2 text-ck-ink"><Pencil className="size-3.5" /> Modifier</Button>
        </div>
      </div>
    </Card>
  );
}

/* ============================================================
   FLOTTE — MOBILE UNIQUEMENT (< 1024 px)
   ------------------------------------------------------------
   Deux présentations, UNE seule source de données (`filteredVehicles`) :
   aucune requête, aucun état métier, aucune règle de filtrage modifiée.
   Le desktop garde `FleetVehicleCard` (au-dessus), intact.

     · LISTE (défaut) — miniature 16/9 à gauche, informations à droite ;
     · CARTES         — photo 16/9 pleine largeur, informations dessous.

   Contenu conservé : photo, badge de statut, nom, plaque, UNE ligne de
   specs (carburant · boîte · places) et prix / jour. Le kilométrage reste
   en texte discret sous le nom — plus de barre de kilométrage, plus de
   ligne « portes ».
   ============================================================ */

/** Ligne unique de caractéristiques : carburant · boîte · places. */
function FleetSpecsLine({ vehicle }: { vehicle: Vehicle }) {
  const fuel = FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType;
  const transmission =
    TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission;
  return <>{`${fuel} · ${transmission} · ${vehicle.seats} places`}</>;
}

/** Photo 16/9 avec repli dégradé (aucune photo en base pour ce véhicule). */
function FleetMobilePhoto({ vehicle, compact = false }: { vehicle: Vehicle; compact?: boolean }) {
  return (
    <VehicleImage
      vehicle={vehicle}
      alt={`${vehicle.brand} ${vehicle.model}`}
      className="h-full w-full object-cover"
      fallback={
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-ck-raised text-ck-muted">
          
          <CarFront className={cn("relative stroke-[1.2]", compact ? "size-7" : "size-12")} />
          {!compact && <span className="h-eyebrow relative mt-2 font-bold">{vehicle.brand}</span>}
        </div>
      }
    />
  );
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
      className={cn(
        "group flex w-full items-stretch gap-3 rounded-xl border bg-ck-surface p-3 text-start shadow-ck-1  transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:bg-ck-surface-hover active:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50",
        STATUS_BORDER_CLASS[vehicle.status] ?? "border-ck-line dark:border-ck-line",
      )}
    >
      <div className="relative aspect-[16/9] w-[38%] max-w-36 shrink-0 overflow-hidden rounded-lg bg-ck-hover max-lg:dark:ring-1 max-lg:dark:ring-white/10">
        <FleetMobilePhoto vehicle={vehicle} compact />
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

/** Vue CARTES — photo 16/9 pleine largeur, informations en dessous. */
function FleetVehicleMobileCard({ vehicle, onClick }: { vehicle: Vehicle; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Ouvrir la fiche ${vehicle.brand} ${vehicle.model}, ${vehicle.plate}`}
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-xl border bg-ck-surface text-start shadow-ck-1  transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:bg-ck-surface-hover active:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50",
        STATUS_BORDER_CLASS[vehicle.status] ?? "border-ck-line dark:border-ck-line",
      )}
    >
      {/* Photo en 16/9 (le 16/10 reste la recette desktop). */}
      <div className="relative aspect-[16/9] overflow-hidden bg-ck-hover max-lg:dark:ring-1 max-lg:dark:ring-white/10">
        <FleetMobilePhoto vehicle={vehicle} />
        <div className="absolute start-3 top-3">
          <FleetStatusBadge status={vehicle.status} className="" />
        </div>
      </div>
      <div className="flex flex-col gap-1 p-3">
        {/* Nom + plaque : la rangée passe à la ligne si la place manque. */}
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h3 className="h-data-1 min-w-0 break-words">{vehicle.brand} {vehicle.model}</h3>
          <PlateBadge plate={vehicle.plate} />
        </div>
        {/* Kilométrage discret sous le nom. */}
        <p className="h-meta tabular-nums">{formatNumber(vehicle.mileage)} km</p>
        {/* UNE ligne de specs : carburant · boîte · places. */}
        <p className="h-meta truncate">
          <FleetSpecsLine vehicle={vehicle} />
        </p>
        <div className="mt-1 border-t border-ck-line pt-2">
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
    <div className="hidden overflow-hidden rounded-xl border border-ck-line/60 bg-ck-surface shadow-ck-1  lg:block">
      <div className="max-h-[68vh] overflow-auto" role="region" aria-label="Tableau de la flotte" tabIndex={0}>
        <Table containerClassName="overflow-visible" className="min-w-280">
          <TableHeader className="sticky top-0 z-20 bg-ck-surface shadow-ck-1 ">
            <TableRow className="h-11 hover:bg-ck-hover">
              <TableHead className="w-65 bg-ck-surface ps-4">Véhicule</TableHead>
              <TableHead className="bg-ck-surface">Plaque</TableHead>
              <TableHead className="bg-ck-surface">Catégorie</TableHead>
              <TableHead className="bg-ck-surface">Statut</TableHead>
              <TableHead className="bg-ck-surface text-end">
                <button type="button" onClick={onSortMileage} className="inline-flex items-center gap-1.5 font-semibold text-ck-muted hover:text-ck-ink" aria-label="Trier par kilométrage">
                  Kilométrage
                  {sortMileage === "asc" ? <ArrowUp className="size-3.5" /> : sortMileage === "desc" ? <ArrowDown className="size-3.5" /> : <ArrowDownUp className="size-3.5" />}
                </button>
              </TableHead>
              <TableHead className="bg-ck-surface">Carburant / Boîte</TableHead>
              <TableHead className="bg-ck-surface text-end">Tarif HT</TableHead>
              <TableHead className="bg-ck-surface">Disponibilité</TableHead>
              <TableHead className="w-12 bg-ck-surface pe-4"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {vehicles.map((vehicle) => (
              <TableRow
                key={vehicle.id}
                onClick={() => onView(vehicle)}
                onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) { event.preventDefault(); onView(vehicle); } }}
                tabIndex={0}
                className={cn("h-17 cursor-pointer border-b border-ck-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/30", vehicle.status === "rented" && "bg-ck-info-soft/50 hover:bg-ck-info-soft")}
              >
                <TableCell className="ps-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-ck-hover"><VehicleImage vehicle={vehicle} alt={`${vehicle.brand} ${vehicle.model}`} className="h-full w-full object-cover" /></div>
                    <div className="min-w-0"><p className="truncate text-sm font-semibold text-ck-ink">{vehicle.brand} {vehicle.model}</p><p className="mt-0.5 truncate text-ck-micro text-ck-muted">{vehicle.year} · {vehicle.color || "Couleur non renseignée"}</p></div>
                  </div>
                </TableCell>
                <TableCell><PlateBadge plate={vehicle.plate} /></TableCell>
                <TableCell><Badge variant="secondary" className="rounded-full bg-ck-hover px-2.5 text-ck-micro font-semibold text-ck-ink">{vehicle.category?.name ?? "—"}</Badge></TableCell>
                <TableCell><FleetStatusBadge status={vehicle.status} /></TableCell>
                <TableCell className="text-end"><span className="font-semibold tabular-nums text-ck-ink">{formatNumber(vehicle.mileage)} km</span></TableCell>
                <TableCell><span className="text-xs font-medium text-ck-ink">{FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType}</span><span className="mx-1.5 text-ck-muted">/</span><span className="text-xs text-ck-muted">{TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission}</span></TableCell>
                <TableCell className="text-end"><span className="font-semibold tabular-nums text-ck-ink">{formatNumber(effectivePrice(vehicle))} <span className="text-ck-meta font-medium text-ck-muted">MAD</span></span></TableCell>
                <TableCell><span className={cn("text-xs font-medium", vehicle.status === "rented" ? "text-ck-info" : vehicle.status === "available" ? "text-ck-success" : "text-ck-muted")}>{availabilityLabel(vehicle)}</span></TableCell>
                <TableCell className="pe-4" onClick={(event) => event.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="table-icon" aria-label={`Actions pour ${vehicle.brand} ${vehicle.model}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48 rounded-xl border border-ck-line/60 bg-ck-surface">
                      <DropdownMenuItem onSelect={() => onView(vehicle)}><Eye className="size-4" /> Voir la fiche</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onEdit(vehicle)}><Pencil className="size-4" /> Modifier</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onMaintenance(vehicle)}><Wrench className="size-4" /> Mettre en maintenance</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(vehicle)}><X className="size-4" /> Supprimer</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function VehicleDetailSheet({
  vehicle,
  onClose,
  onEdit,
  onDelete,
  onCreateReservation,
  onMarkMaintenance,
  savingStatus,
}: {
  vehicle: Vehicle;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCreateReservation: () => void;
  onMarkMaintenance: () => void;
  savingStatus: boolean;
}) {
  const [activeTab, setActiveTab] = useState("overview");
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [photoIndex, setPhotoIndex] = useState(0);
  const gallery = Array.isArray((vehicle as any).galleryUrls) ? (vehicle as any).galleryUrls as string[] : [];
  const photoCount = 1 + gallery.length;
  const priceRows = (vehicle.reservations || []).filter((reservation: any) => Number(reservation.dailyPriceHT) > 0).slice(0, 5);
  const price = effectivePrice(vehicle);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-hidden border-s border-ck-line/60 bg-ck-surface p-0 sm:max-w-xl">
        <SheetHeader className="border-b border-ck-line px-5 py-4 pe-12 text-start">
          <p className="text-ck-micro font-bold text-ck-muted">Fiche du véhicule</p>
          <div className="flex flex-wrap items-center gap-2"><SheetTitle className="text-xl font-bold tracking-tight text-ck-ink">{vehicle.brand} {vehicle.model}</SheetTitle><FleetStatusBadge status={vehicle.status} /></div>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs text-ck-muted">
            <PlateBadge plate={vehicle.plate} />
            <span>{vehicle.year} · {vehicle.color || "Couleur non renseignée"}</span><span>·</span><span>{vehicle.category?.name ?? "Sans catégorie"}</span>
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-xl bg-ck-hover">
            {photoIndex === 0 ? (
              <VehicleImage
                vehicle={vehicle}
                alt={`${vehicle.brand} ${vehicle.model}`}
                className="h-full w-full object-cover"
                fallback={<div className="flex h-full w-full flex-col items-center justify-center bg-ck-raised text-ck-muted"><CarFront className="size-16 stroke-[1.1]" /><span className="mt-2 text-xs font-semibold">{vehicle.brand} {vehicle.model}</span></div>}
              />
            ) : <img src={gallery[photoIndex - 1]} alt={`${vehicle.brand} ${vehicle.model} — photo ${photoIndex + 1}`} className="h-full w-full object-cover" />}
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-ink/80 to-transparent px-3 pb-3 pt-9 text-ck-on-ink">
              <span className="text-ck-micro font-medium">Photo {photoIndex + 1} / {photoCount}</span>
              <div className="flex items-center gap-1.5">
                <Button type="button" variant="ghost" size="icon" aria-label="Photo précédente" disabled={photoCount < 2} onClick={() => setPhotoIndex((index) => (index - 1 + photoCount) % photoCount)} className="size-10 rounded-full bg-white/15 text-ck-on-ink hover:bg-white/25 disabled:opacity-40"><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label="Photo suivante" disabled={photoCount < 2} onClick={() => setPhotoIndex((index) => (index + 1) % photoCount)} className="size-10 rounded-full bg-white/15 text-ck-on-ink hover:bg-white/25 disabled:opacity-40"><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
              </div>
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-4 w-full">
            <TabsList className="sticky top-0 z-10 grid h-10 w-full grid-cols-4 rounded-xl bg-ck-hover p-1">
              <TabsTrigger value="overview" className="rounded-lg px-1 text-ck-micro sm:text-xs">Aperçu</TabsTrigger>
              <TabsTrigger value="availability" className="rounded-lg px-1 text-ck-micro sm:text-xs">Disponibilité</TabsTrigger>
              <TabsTrigger value="documents" className="rounded-lg px-1 text-ck-micro sm:text-xs">Documents</TabsTrigger>
              <TabsTrigger value="pricing" className="rounded-lg px-1 text-ck-micro sm:text-xs">Tarifs</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4 pt-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <InfoTile icon="fuel" label="Carburant" value={FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType} />
                <InfoTile icon="settings" label="Boîte" value={TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission} />
                <InfoTile icon="seat" label="Places" value={String(vehicle.seats)} />
                <InfoTile icon="door" label="Portes" value={String(vehicle.doors)} />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <InfoTile icon="mileage" label="Kilométrage" value={`${formatNumber(vehicle.mileage)} km`} />
                <InfoTile icon="vehicle" label="Couleur" value={vehicle.color || "—"} />
                <InfoTile icon="calendar" label="Année" value={String(vehicle.year)} />
              </div>
              <TasrihVehicleInfoBlock vehicle={vehicle} />
              <Card className="rounded-xl border border-ck-line/60 bg-ck-sunken shadow-none">
                <CardContent className="p-4">
                  <p className="flex items-center gap-1.5 text-ck-micro font-bold text-ck-muted"><CircleDollarSign className="size-3.5" /> Tarif journalier TTC</p>
                  <div className="mt-1 flex items-baseline gap-2"><span className="text-3xl font-bold tabular-nums tracking-tight text-ck-ink">{formatNumber(price)} MAD</span>{price > 0 && <span className="text-xs font-medium text-ck-muted">TVA 20 % incluse</span>}</div>
                  <p className="mt-2 text-xs text-ck-muted">Tarif de catégorie {vehicle.category?.name}: {formatMAD(vehicle.category?.basePriceDay ?? price)}. Les montants affichés sont TTC.</p>
                </CardContent>
              </Card>
              <div className="rounded-xl border border-ck-line/60 bg-ck-surface p-4">
                <p className="text-xs font-semibold text-ck-ink">Disponibilité actuelle</p>
                <div className="mt-2 flex items-center gap-2 text-sm font-semibold text-ck-ink"><CalendarDays className="size-4 text-ck-muted" />{availabilityLabel(vehicle)}</div>
              </div>
            </TabsContent>

            <TabsContent value="availability" className="pt-2">
              <AvailabilityCalendar month={visibleMonth} onMonthChange={setVisibleMonth} reservations={vehicle.reservations || []} status={vehicle.status} />
            </TabsContent>

            <TabsContent value="documents" className="space-y-2 pt-2">
              <DocumentTile icon="security" label="Assurance auto" date={vehicle.insuranceExpiry} />
              <DocumentTile icon="checklist-done" label="Visite technique (CTM)" date={vehicle.technicalInspection} critical />
              <DocumentTile icon="receipt" label="Vignette annuelle" date={vehicle.vignetteExpiry} />
              <div className="flex items-start gap-2 rounded-xl border border-ck-line bg-ck-sunken p-3 text-xs text-ck-muted"><FileText className="mt-0.5 size-4 shrink-0 text-ck-muted" /><span>Les échéances documentaires sont calculées à partir des dates enregistrées pour ce véhicule.</span></div>
            </TabsContent>

            <TabsContent value="pricing" className="space-y-3 pt-2">
              <div className="rounded-xl border border-ck-line/60 bg-ck-surface p-4">
                <div className="flex items-center justify-between gap-2"><div><p className="text-xs font-semibold text-ck-ink">Tarif en vigueur</p><p className="mt-1 text-ck-micro text-ck-muted">{vehicle.priceDay != null ? "Tarif spécifique au véhicule" : `Tarif de la catégorie ${vehicle.category?.name ?? ""}`}</p></div><div className="text-end"><p className="text-lg font-bold tabular-nums text-ck-ink">{formatNumber(price)} MAD</p><p className="text-ck-meta text-ck-muted">HT / jour</p></div></div>
              </div>
              <div className="overflow-hidden rounded-xl border border-ck-line/60 bg-ck-surface">
                <div className="border-b border-ck-line px-4 py-3"><h3 className="text-xs font-bold text-ck-ink">Historique des tarifs appliqués</h3><p className="mt-0.5 text-ck-micro text-ck-muted">Tarifs journaliers TTC observés sur les locations précédentes.</p></div>
                {priceRows.length ? <div className="divide-y divide-line">{priceRows.map((reservation: any) => <div key={reservation.id} className="flex items-center justify-between gap-3 px-4 py-3"><div className="min-w-0"><p className="truncate text-xs font-semibold text-ck-ink">{reservation.reference || "Location"}</p><p className="mt-0.5 text-ck-micro text-ck-muted">{formatDate(reservation.startDate)}</p></div><p className="shrink-0 text-sm font-bold tabular-nums text-ck-ink">{formatNumber(reservation.dailyPriceHT)} MAD <span className="text-ck-meta font-medium text-ck-muted">HT</span></p></div>)}</div> : <p className="px-4 py-5 text-center text-xs text-ck-muted">Aucune location passée avec un tarif enregistré.</p>}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <SheetFooter className="border-t border-ck-line/60 bg-ck-surface px-4 py-3 sm:px-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Button type="button" variant="outline" onClick={onEdit} className="h-10 rounded-xl border-ck-line/60 bg-ck-surface text-ck-ink"><Pencil className="size-4" /> Modifier</Button>
            <Button type="button" onClick={onCreateReservation} className="h-10 rounded-xl"><Plus className="size-4" /> Créer une réservation</Button>
            <Button type="button" variant="outline" onClick={onMarkMaintenance} disabled={savingStatus || vehicle.status === "maintenance"} className="col-span-2 h-10 rounded-xl border-ck-warning-line bg-ck-warning-soft text-ck-warning hover:bg-ck-warning-soft sm:col-span-1"><Wrench className="size-4" /> {savingStatus ? "Mise à jour…" : vehicle.status === "maintenance" ? "En maintenance" : "Mettre en maintenance"}</Button>
            <Button type="button" variant="ghost" onClick={onDelete} className="col-span-2 h-10 text-xs text-ck-danger hover:bg-ck-danger-soft hover:text-ck-danger sm:col-span-3">Supprimer ce véhicule</Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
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
              title={reserved ? "Réservation" : status === "maintenance" ? "Véhicule en maintenance" : "Disponible"}
              className={cn(
                "mx-auto flex size-8 items-center justify-center rounded-full text-xs tabular-nums",
                reserved ? "bg-ck-reserved-soft font-bold text-ck-reserved" : past ? "text-ck-muted" : status === "maintenance" ? "bg-ck-warning-soft text-ck-warning" : "bg-ck-success-soft text-ck-success",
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
        Les créneaux réservés sont issus des réservations actives et confirmées de ce véhicule.
      </div>
    </div>
  );
}
