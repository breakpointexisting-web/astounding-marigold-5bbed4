"use client";

import { dateDuJourMaroc } from "@/lib/date-maroc";
import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatMAD, formatNumber, formatDate, daysUntil, urgencyClass, urgencyLabel } from "@/lib/format";
import { VEHICLE_STATUS, FUEL_TYPES, TRANSMISSION_TYPES, MAINTENANCE_STATUS, MAINTENANCE_TYPES } from "@/lib/constants";
import { VehicleCard } from "@/components/shared/vehicle-card";
import { IconTile, PeekList } from "@/components/shared/icon-tile";
import { VehicleImage, vehicleImageSrc } from "@/components/shared/vehicle-image";
import { BrandEmblem } from "@/components/shared/brand-emblem";
import { ReservationStatusBadge, PaymentStatusBadge, StatusBadge } from "@/components/shared/badges";
import { toast } from "@/lib/sonner-util";
import {
  readAndCompressVehiclePhoto,
  VehiclePhotoError,
  VEHICLE_PHOTO_MAX_INPUT_BYTES,
} from "@/lib/vehicle-photo";
import {
  TasrihVehicleFormBlock,
  emptyTasrihVehicleFormValue,
  tasrihFormValueFromVehicle,
  tasrihFormValueToPayload,
} from "@/components/views/tasrih-vehicle-form-block";
import { TasrihVehicleInfoBlock } from "@/components/views/tasrih-vehicle-info";
import { VehicleFinance } from "@/components/views/vehicle-finance";

import { AppIcon, AppIconPill, type AppIconName } from "@/components/shared/app-icon";
import type { StatusTone } from "@/components/shared/icon-tile";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { PageShell } from "@/components/ui/PageShell";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/empty-state";

export interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color?: string | null;
  vin?: string | null;
  categoryId: string;
  agencyId?: string | null;
  category: { id: string; name: string; basePriceDay: number; price3to6Days?: number | null; price7plusDays?: number | null };
  fuelType: string;
  transmission: string;
  seats: number;
  doors: number;
  mileage: number;
  status: string;
  imageUrl?: string | null;
  galleryUrls?: string[] | null;
  // Tarifs spécifiques au véhicule (null = hériter de la catégorie)
  priceDay?: number | null;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
  carteGriseExpiry?: Date | string | null;
  insuranceExpiry?: Date | string | null;
  technicalInspection?: Date | string | null;
  vignetteExpiry?: Date | string | null;
  hasAdBlue?: boolean;
  lastAdBlueFillMileage?: number | null;
  nextAdBlueMileage?: number | null;
  adBlueIntervalKm?: number | null;
  purchaseDate?: Date | string | null;
  purchasePrice?: number | null;
  // Champs Tasrih-Saeq (phase 2) — tous facultatifs.
  plateNumber?: string | null;
  plateLetterAr?: string | null;
  plateWilaya?: string | null;
  tasrihContractType?: string | null;
  firstRegistrationDate?: Date | string | null;
  mutationDate?: Date | string | null;
  tasrihPurchaseDate?: Date | string | null;
  contractStart?: Date | string | null;
  contractEnd?: Date | string | null;
  tasrihVehicleStatus?: string | null;
  tasrihRejectReason?: string | null;
  createdAt: string;
  // Sert de cache buster pour /api/vehicles/[id]/image (cf. VehicleImage)
  updatedAt?: Date | string | null;
  reservations?: any[];
  maintenanceRecords?: any[];
}

export interface Category {
  id: string;
  name: string;
  description?: string | null;
  basePriceDay: number;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
  icon?: string | null;
  _count?: { vehicles: number };
}

export function VehiclesView({ initialSearch }: { initialSearch?: { query: string; nonce: number } } = {}) {
  const { t: trUi , lang } = useI18n();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  // Pré-rempli par la recherche globale de l'en-tête (immatriculation choisie).
  const [search, setSearch] = useInitialSearch(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [deleteCounts, setDeleteCounts] = useState({ reservations: 0, maintenanceRecords: 0, expenses: 0, financialRecords: 0 });
  const [deleting, setDeleting] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (categoryFilter !== "all") params.set("categoryId", categoryFilter);

    try {
      const [vehiclesRes, catRes] = await Promise.all([
        fetch(`/api/vehicles?${params.toString()}`),
        fetch("/api/categories"),
      ]);
      if (vehiclesRes.ok) setVehicles(await vehiclesRes.json());
      if (catRes.ok) setCategories(await catRes.json());
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter]);

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; loadData(); return; }
    const timeout = setTimeout(loadData, 250);
    return () => clearTimeout(timeout);
  }, [loadData]);

  const handleView = async (vehicle: Vehicle) => {
    const res = await fetch(`/api/vehicles/${vehicle.id}`);
    if (res.ok) {
      setSelectedVehicle(await res.json());
    } else {
      toast.error(trUi("message.impossible_de_charger_le_detail_du_vehicule"));
    }
  };

  /**
   * Suppression d'un véhicule.
   * 1er appel sans `force` : l'API renvoie 409 + décompte si le véhicule a un
   * historique (réservations, maintenances, dépenses) → on affiche une
   * confirmation détaillée. Confirmé → `force=1` supprime véhicule + historique.
   */
  const requestDelete = async (vehicle: Vehicle) => {
    try {
      const res = await fetch(`/api/vehicles/${vehicle.id}`);
      if (res.ok) {
        const detail = await res.json();
        setDeleteCounts({
          reservations: detail._count?.reservations ?? detail.reservations?.length ?? 0,
          maintenanceRecords: detail._count?.maintenanceRecords ?? detail.maintenanceRecords?.length ?? 0,
          expenses: detail._count?.expenses ?? 0,
          financialRecords: (detail._count?.rentalPayments ?? 0) + (detail.credit ? 1 : 0),
        });
      } else {
        setDeleteCounts({ reservations: 0, maintenanceRecords: 0, expenses: 0, financialRecords: 0 });
      }
    } catch {
      setDeleteCounts({ reservations: 0, maintenanceRecords: 0, expenses: 0, financialRecords: 0 });
    }
    setVehicleToDelete(vehicle);
  };

  const confirmDelete = async () => {
    if (!vehicleToDelete) return;
    setDeleting(true);
    try {
      const linked =
        deleteCounts.reservations + deleteCounts.maintenanceRecords + deleteCounts.expenses + deleteCounts.financialRecords;
      const res = await fetch(
        `/api/vehicles/${vehicleToDelete.id}${linked > 0 ? "?force=1" : ""}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        toast.success(
          linked > 0
            ? "Véhicule et historique supprimés — site public mis à jour"
            : "Véhicule supprimé — site public mis à jour",
        );
        setVehicleToDelete(null);
        setSelectedVehicle(null);
        loadData();
      } else {
        let message = "Erreur lors de la suppression";
        try {
          const err = await res.json();
          if (err?.error) message = localizeApiError(err.error, lang) ?? message;
        } catch { /* réponse non-JSON */ }
        toast.error(message);
      }
    } catch {
      toast.error(trUi("message.erreur_reseau_la_suppression_n_a_pas_abouti"));
    } finally {
      setDeleting(false);
    }
  };

  const handleSyncSite = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/site-public/sync", { method: "POST" });
      if (!res.ok) {
        toast.error(trUi("message.test_de_synchronisation_impossible"));
        return;
      }
      const data = await res.json();
      if (!data.configured) {
        toast.info(
          "SITE_PUBLIC_URL / REVALIDATE_SECRET non configurés. Le site public reste à jour en continu (il relit la base à chaque visite) ; renseignez ces variables pour accélérer la purge des caches.",
        );
      } else {
        const okCount = (data.results || []).filter((r: any) => r.ok).length;
        if (okCount === (data.results || []).length && okCount > 0) {
          toast.success(`Site public synchronisé (${okCount}/${data.results.length})`);
        } else {
          toast.error(`Échec partiel : ${okCount}/${data.results.length} cible(s) répondent. Le site reste lisible (rendu dynamique).`);
        }
      }
    } catch {
      toast.error(trUi("message.erreur_reseau_pendant_la_synchronisation"));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <PageShell
        title={trUi("ui.flotte_de_vehicules")}
        description={<><span className="h-subtitle-data">{vehicles.length} véhicules</span> · Gérez votre parc automobile et les documents associés</>}
        actions={<>
          <Button onClick={handleSyncSite} className="flex-1 gap-1.5 px-2 text-xs sm:flex-none sm:px-3" variant="outline" size="sm" disabled={syncing} title="Vérifier la liaison avec le site public et purger ses caches">
            <AppIcon name="refresh" size="sm" className={cn(syncing && "animate-spin")} />
            {syncing ? "Vérification…" : "Synchro site public"}
          </Button>
          <Button onClick={() => setShowCategories(true)} className="flex-1 gap-1.5 px-2 text-xs sm:flex-none sm:px-3" variant="outline" size="sm">
            <AppIcon name="tags" size="sm" /> {trUi("ui.tarifs_categories")}
          </Button>
          <Button onClick={() => { setEditingVehicle(null); setShowForm(true); }} className="flex-1 gap-2 sm:flex-none" variant="brand">
            <AppIcon name="add" size="sm" /> {trUi("ui.ajouter_un_vehicule")}
          </Button>
        </>}
    >

      {/* Bandeau statuts — vue d'ensemble rapide, cliquable pour filtrer */}
      {!loading && vehicles.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(VEHICLE_STATUS).map(([k, v]) => {
            const count = vehicles.filter((veh) => veh.status === k).length;
            if (count === 0 && statusFilter !== k) return null;
            const active = statusFilter === k;
            return (
              <button
                key={k}
                onClick={() => setStatusFilter(active ? "all" : k)}
                className={cn(
                  "status-chip h-badge min-h-11 gap-2 px-3 py-1.5 transition-colors",
                  active ? "bg-brand-solid text-on-brand" : cn(v.color, "hover:opacity-90")
                )}
              >
                <span className={cn("status-dot", active ? "bg-on-brand" : v.dot)} />
                {v.label}
                <span className={cn("font-semibold tabular-nums", active ? "text-on-brand/80" : "")}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filtres */}
      <FilterBar className="sticky top-0 z-20 bg-surface-card">
        <div className="relative min-w-0 flex-1">
          <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Rechercher un véhicule..."
            aria-label={trUi("ui.rechercher_un_vehicule")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-9"
          />
        </div>
        <div className="flex min-w-0 gap-2 overflow-x-auto whitespace-nowrap scrollbar-hide md:contents">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label={trUi("ui.filtrer_par_statut")} className="w-max min-w-[10rem] shrink-0 rounded-full border border-line/60 bg-surface-card shadow-sm dark:shadow-none dark:border-surface-card-hover dark:bg-surface-card md:w-44">
              <SelectValue placeholder={trUi("ui.statut")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_les_statuts")}</SelectItem>
              {Object.entries(VEHICLE_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger aria-label={trUi("ui.filtrer_par_categorie")} className="w-max min-w-[10rem] shrink-0 rounded-full border border-line/60 bg-surface-card shadow-sm dark:shadow-none dark:border-surface-card-hover dark:bg-surface-card md:w-44">
              <SelectValue placeholder={trUi("ui.categorie")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.toutes_categories")}</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(search || statusFilter !== "all" || categoryFilter !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSearch(""); setStatusFilter("all"); setCategoryFilter("all"); }}
              className="shrink-0 gap-1"
            >
              <AppIcon name="close" size="sm" /> {trUi("ui.reinitialiser")}
            </Button>
          )}
        </div>
      </FilterBar>

      {/* Grille véhicules */}
      {loading ? (
        <div className="grid gap-3 grid-cols-1 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState icon="vehicle" title="Aucun véhicule trouvé" description="Modifiez vos filtres ou ajoutez un nouveau véhicule" />
      ) : (
        <div className="grid gap-3 grid-cols-1 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {vehicles.map((v) => (
            <VehicleCard key={v.id} vehicle={v} onClick={() => handleView(v)} />
          ))}
        </div>
      )}

      {/* Modales */}
      {showForm && (
        <VehicleFormDialog
          vehicle={editingVehicle}
          categories={categories}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadData(); }}
        />
      )}

      {selectedVehicle && (
        <VehicleDetailDialog
          vehicle={selectedVehicle}
          onClose={() => setSelectedVehicle(null)}
          onEdit={() => {
            setEditingVehicle(selectedVehicle);
            setSelectedVehicle(null);
            setShowForm(true);
          }}
          onDelete={() => {
            const v = selectedVehicle;
            setSelectedVehicle(null);
            requestDelete(v);
          }}
        />
      )}

      {showCategories && (
        <CategoriesDialog
          categories={categories}
          onClose={() => setShowCategories(false)}
          onChanged={loadData}
        />
      )}

      {/* Confirmation de suppression (avec historique lié éventuel) */}
      {vehicleToDelete && (
        <Dialog open onOpenChange={(o) => !o && setVehicleToDelete(null)}>
          <DialogContent className="max-w-md w-[95vw]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AppIcon name="delete" tone="danger" size="sm" /> {trUi("ui.supprimer_le_vehicule_d5cdc1")}
              </DialogTitle>
              <DialogDescription>
                {vehicleToDelete.brand} {vehicleToDelete.model} · <PlateBadge plate={vehicleToDelete.plate} compact />
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              Le véhicule sera retiré de l'application <strong>et du site public</strong>. Cette
              action est irréversible.
            </p>
            {(deleteCounts.reservations + deleteCounts.maintenanceRecords + deleteCounts.expenses + deleteCounts.financialRecords > 0) && (
              <div className="rounded-lg bg-warning-bg dark:bg-warning/10 p-3 text-sm">
                <p className="font-medium text-warning">
                  {trUi("ui.ce_vehicule_a_un_historique")}
                </p>
                <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                  {deleteCounts.reservations > 0 && (
                    <li>• {deleteCounts.reservations} réservation(s) (les factures liées seront détachées, pas supprimées)</li>
                  )}
                  {deleteCounts.maintenanceRecords > 0 && (
                    <li>• {deleteCounts.maintenanceRecords} enregistrement(s) de maintenance</li>
                  )}
                  {deleteCounts.financialRecords > 0 && <li>• Crédit et historique des encaissements</li>}
                  {deleteCounts.expenses > 0 && (
                    <li>• {deleteCounts.expenses} dépense(s)</li>
                  )}
                </ul>
                <p className="mt-2 text-xs text-warning/90">
                  Confirmez pour supprimer définitivement le véhicule avec tout son historique.
                </p>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setVehicleToDelete(null)}>{trUi("common.cancel")}</Button>
              <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
                {deleting ? "Suppression…" : "Supprimer définitivement"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

// =================== Modal détail véhicule ===================
function VehicleDetailDialog({
  vehicle,
  onClose,
  onEdit,
  onDelete,
}: {
  vehicle: Vehicle;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t: trUi } = useI18n();
  const status = VEHICLE_STATUS[vehicle.status as keyof typeof VEHICLE_STATUS];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div>
              <DialogTitle className="flex items-center gap-2 text-xl">
                <BrandEmblem brand={vehicle.brand} className="vehicle-brand-emblem vehicle-detail-brand-emblem" />
                <span>{vehicle.brand} {vehicle.model}</span>
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-1.5">
                <PlateBadge plate={vehicle.plate} />
                <span className="h-meta tabular-nums">{vehicle.year}</span>
                <span className="text-text-faint">·</span>
                <span className="h-meta">{vehicle.category.name}</span>
              </DialogDescription>
            </div>
            <StatusBadge tone={status.color.replace("tone-", "") as StatusTone} label={status.label} className="px-2.5 py-1" />
          </div>
        </DialogHeader>

        {/* Image (servie par /api/vehicles/[id]/image ; fallback dégradé +
            initiales si le véhicule n'a pas de photo) */}
        <div className="relative h-44 overflow-hidden rounded-lg">
          <VehicleImage
            vehicle={vehicle}
            alt={`${vehicle.brand} ${vehicle.model}`}
            className="h-full w-full object-cover"
            fallbackTextClassName="text-5xl"
          />
        </div>

        <Tabs defaultValue="info" className="w-full">
          <TabsList className="grid w-full grid-cols-5 [&>*]:px-1 [&>*]:text-ck-micro sm:[&>*]:px-3 sm:[&>*]:text-sm">
            <TabsTrigger value="info">{trUi("ui.infos")}</TabsTrigger>
            <TabsTrigger value="documents">{trUi("ui.documents")}</TabsTrigger>
            <TabsTrigger value="expenses">{trUi("ui.depenses")}</TabsTrigger>
            <TabsTrigger value="history">{trUi("ui.historique")}</TabsTrigger>
            <TabsTrigger value="finance">Finances</TabsTrigger>
          </TabsList>
          <TabsContent value="finance"><VehicleFinance vehicleId={vehicle.id} /></TabsContent>

          {/* Informations */}
          <TabsContent value="info" className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
              <InfoTile icon="fuel" label={trUi("ui.carburant")} value={FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType} />
              <InfoTile icon="settings" label={trUi("ui.boite")} value={TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission} />
              <InfoTile icon="seat" label={trUi("fleet.places")} value={`${vehicle.seats}`} />
              <InfoTile icon="door" label={trUi("fleet.doors_label")} value={`${vehicle.doors}`} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <InfoTile icon="mileage" label={trUi("ui.kilometrage")} value={`${formatNumber(vehicle.mileage)} km`} />
              <InfoTile icon="vehicle" label={trUi("fleet.color")} value={vehicle.color || "—"} />
              <InfoTile icon="document" label="VIN" value={vehicle.vin || "—"} />
            </div>

            {/* Bloc Tasrih-Saeq (phase 2) : plaque portail, complétude,
                contrat, dates et statut portail saisi manuellement. */}
            <TasrihVehicleInfoBlock vehicle={vehicle} />

            <Card className="bg-surface-secondary dark:bg-surface-raised">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="h-eyebrow">{trUi("ui.tarification_journaliere")}</p>
                  {vehicle.priceDay != null && (
                    <StatusBadge tone="info" label={trUi("ui.prix_specifique_au_vehicule")} dot={false} />
                  )}
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="h-amount-xl">{formatMAD(vehicle.priceDay ?? vehicle.category.basePriceDay)}</span>
                  <span className="h-meta">HT/jour</span>
                </div>
                {vehicle.priceDay != null && (
                  <p className="h-ref mt-1">{trUi("ui.tarif_categorie")} {vehicle.category.name} : {formatMAD(vehicle.category.basePriceDay)} — remplacé par ce tarif spécifique.</p>
                )}
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-surface-field p-2 dark:bg-surface-card/60">
                    <span className="h-meta">{trUi("ui.3_6_jours")} </span>
                    <span className="h-amount-sm">{formatMAD(vehicle.price3to6Days ?? vehicle.category.price3to6Days)}</span>
                    {vehicle.price3to6Days != null && <span className="h-ref ms-1">{trUi("ui.specifique")}</span>}
                  </div>
                  <div className="rounded bg-surface-field p-2 dark:bg-surface-card/60">
                    <span className="h-meta">{trUi("ui.7_jours")} </span>
                    <span className="h-amount-sm">{formatMAD(vehicle.price7plusDays ?? vehicle.category.price7plusDays)}</span>
                    {vehicle.price7plusDays != null && <span className="h-ref ms-1">{trUi("ui.specifique")}</span>}
                  </div>
                </div>
                <p className="h-ref mt-2">
                  TVA 20 % incluse · Caution standard : {formatMAD((vehicle.priceDay ?? vehicle.category.basePriceDay) * 2)}
                </p>
              </CardContent>
            </Card>

            {vehicle.purchaseDate && (
              <div className="flex items-center justify-between rounded-lg p-3 text-sm bg-surface-card">
                <div className="flex items-center gap-2">
                  <AppIcon name="receipt" tone="neutral" size="sm" />
                  <span className="h-meta">{trUi("ui.achat")}</span>
                </div>
                <div className="text-end">
                  <p className="h-amount-sm">{formatMAD(vehicle.purchasePrice)}</p>
                  <p className="h-ref mt-0.5">{formatDate(vehicle.purchaseDate)}</p>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Documents */}
          <TabsContent value="documents" className="space-y-2">
            <DocumentTile icon="security" label={trUi("ui.assurance_auto")} date={vehicle.insuranceExpiry} />
            <DocumentTile icon="checklist-done" label={trUi("ui.visite_technique_ctm")} date={vehicle.technicalInspection} critical />
            <DocumentTile icon="receipt" label={trUi("ui.vignette_annuelle")} date={vehicle.vignetteExpiry} />
          </TabsContent>

          {/* Historique */}
          {/* Dépenses */}
          <TabsContent value="expenses">
            <VehicleExpenses vehicleId={vehicle.id} />
          </TabsContent>

          {/* Historique */}
          <TabsContent value="history" className="space-y-4">
            {/* Statistiques */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
              <HistoryStat
                label={trUi("ui.locations_totales")}
                value={String(vehicle.reservations?.length || 0)}
                icon="calendar"
                tone="neutral"
              />
              <HistoryStat
                label={trUi("ui.revenus_generes")}
                value={formatMAD((vehicle.reservations || []).reduce((s: number, r: any) => s + (r.status === "completed" || r.status === "active" ? r.totalTTC : 0), 0))}
                icon="wallet"
                tone="success"
              />
              <HistoryStat
                label={trUi("ui.jours_loues")}
                value={String((vehicle.reservations || []).reduce((s: number, r: any) => s + (r.days || 0), 0))}
                icon="clock"
                tone="info"
              />
              <HistoryStat
                label={trUi("ui.maintenances")}
                value={String(vehicle.maintenanceRecords?.length || 0)}
                icon="maintenance"
                tone="warning"
              />
            </div>

            {/* Historique des locations */}
            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <AppIcon name="calendar" size="sm" /> Historique des locations ({vehicle.reservations?.length || 0})
              </h4>
              {vehicle.reservations?.length ? (
                <PeekList items={vehicle.reservations}>
                  {(r: any) => (
                    <div className="flex items-center justify-between rounded-lg p-3 text-xs hover:bg-surface-card-hover dark:hover:bg-surface-card-hover">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="h-data-2 truncate">
                            {r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}
                          </p>
                          <ReservationStatusBadge status={r.status} />
                        </div>
                        <p className="h-meta mt-0.5 tabular-nums">
                          <span className="h-ref me-1.5">{r.reference}</span>
                          {formatDate(r.startDate)} → {formatDate(r.endDate)} ({r.days}j)
                        </p>
                        {r.startMileage && r.endMileage && (
                          <p className="mt-0.5 text-ck-micro text-muted-foreground">
                            Km : {formatNumber(r.startMileage)} → {formatNumber(r.endMileage)} ({formatNumber(r.endMileage - r.startMileage)} km parcourus)
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-end">
                        <p className="h-amount-sm">{formatMAD(r.totalTTC)}</p>
                        <p className="h-ref">TTC</p>
                      </div>
                    </div>
                  )}
                </PeekList>
              ) : (
                <p className="rounded-lg p-4 text-center text-xs text-muted-foreground bg-surface-card">
                  {trUi("ui.aucune_location_enregistree")}
                </p>
              )}
            </div>

            {/* Historique maintenance complet */}
            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <AppIcon name="maintenance" size="sm" /> Historique maintenance ({vehicle.maintenanceRecords?.length || 0})
              </h4>
              {vehicle.maintenanceRecords?.length ? (
                <PeekList items={vehicle.maintenanceRecords}>
                  {(m: any) => {
                    const type = MAINTENANCE_TYPES[m.type as keyof typeof MAINTENANCE_TYPES];
                    const mStatus = MAINTENANCE_STATUS[m.status as keyof typeof MAINTENANCE_STATUS];
                    return (
                      <div key={m.id} className="flex items-start justify-between rounded-lg p-3 text-xs hover:bg-surface-card-hover dark:hover:bg-surface-card-hover">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="h-data-2">{m.title}</p>
                            {mStatus && (
                              <StatusBadge tone={mStatus.color.replace("tone-", "") as StatusTone} label={mStatus.label} />
                            )}
                          </div>
                          <p className="h-meta mt-0.5 tabular-nums">
                            {type?.label} · {formatDate(m.scheduledDate)}
                            {m.completedDate && ` → terminée le ${formatDate(m.completedDate)}`}
                          </p>
                          {m.description && (
                            <p className="mt-1 text-ck-micro text-muted-foreground">{m.description}</p>
                          )}
                          <div className="mt-1 flex flex-wrap gap-2 text-ck-micro">
                            {m.providerName && <span className="inline-flex items-center gap-1 text-muted-foreground"><AppIcon name="maintenance" size="sm" /> {m.providerName}</span>}
                            {m.mileageAtService && <span className="inline-flex items-center gap-1 text-muted-foreground"><AppIcon name="mileage" size="sm" /> {formatNumber(m.mileageAtService)} {trUi("ui.km")}</span>}
                            {m.costHT && <span className="inline-flex items-center gap-1 text-muted-foreground"><AppIcon name="wallet" size="sm" /> {formatMAD(m.costHT)} HT</span>}
                          </div>
                        </div>
                      </div>
                    );
                  }}
                </PeekList>
              ) : (
                <p className="rounded-lg p-4 text-center text-xs text-muted-foreground bg-surface-card">
                  {trUi("ui.aucune_maintenance_enregistree")}
                </p>
              )}
            </div>

            {/* Section AdBlue (si véhicule diesel avec AdBlue) */}
            {vehicle.hasAdBlue && (
              <div className="rounded-lg bg-info/10 p-4">
                <h4 className="h-data-2 mb-3 flex items-center gap-2 text-info">
                  <AppIcon name="adblue" size="sm" /> {trUi("ui.suivi_adblue_par_kilometrage")}
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
                  <div className="rounded-md bg-surface-card p-3">
                    <p className="h-eyebrow">{trUi("ui.dernier_remplissage")}</p>
                    <p className="h-amount-md mt-1 tabular-nums">{vehicle.lastAdBlueFillMileage ? `${formatNumber(vehicle.lastAdBlueFillMileage)} km` : "—"}</p>
                  </div>
                  <div className="rounded-md bg-surface-card p-3">
                    <p className="h-eyebrow">{trUi("ui.intervalle_configure")}</p>
                    <p className="h-amount-md mt-1 tabular-nums text-info">
                      {vehicle.adBlueIntervalKm ? `${formatNumber(vehicle.adBlueIntervalKm)} km` : "10 000 km"}
                    </p>
                  </div>
                  <div className="rounded-md bg-surface-card p-3">
                    <p className="h-eyebrow">{trUi("ui.km_parcourus")}</p>
                    <p className="h-amount-md mt-1 tabular-nums">
                      {vehicle.lastAdBlueFillMileage ? `${formatNumber(vehicle.mileage - vehicle.lastAdBlueFillMileage)} km` : "—"}
                    </p>
                  </div>
                  <div className={cn(
                    "rounded-md p-3 bg-surface-card",
                    vehicle.lastAdBlueFillMileage && (vehicle.mileage - vehicle.lastAdBlueFillMileage) >= (vehicle.adBlueIntervalKm || 10000)
                      ? "bg-destructive/10 dark:bg-destructive/15"
                      : vehicle.lastAdBlueFillMileage && ((vehicle.adBlueIntervalKm || 10000) - (vehicle.mileage - vehicle.lastAdBlueFillMileage)) <= 500
                      ? "bg-warning-bg dark:bg-warning/15"
                      : "bg-success/10 dark:bg-success/15"
                  )}>
                    <p className="h-eyebrow">{trUi("ui.reste_avant_seuil")}</p>
                    {(() => {
                      const interval = vehicle.adBlueIntervalKm || 10000;
                      const kmSince = vehicle.lastAdBlueFillMileage ? (vehicle.mileage - vehicle.lastAdBlueFillMileage) : 0;
                      const remaining = interval - kmSince;
                      const isOverdue = remaining <= 0;
                      const isSoon = remaining > 0 && remaining <= 500;
                      return (
                        <p className={cn(
                          "mt-1 text-sm font-bold",
                          isOverdue ? "text-destructive" : isSoon ? "text-warning" : "text-success"
                        )}>
                          {vehicle.lastAdBlueFillMileage
                            ? isOverdue
                              ? "Seuil dépassé"
                              : `${formatNumber(remaining)} km`
                            : "—"}
                        </p>
                      );
                    })()}
                  </div>
                </div>
                <p className="h-meta mt-2 text-info/90">
                  L'AdBlue est obligatoire sur les diesel modernes (Euro 6). Le remplissage se déclenche automatiquement quand le véhicule atteint <strong className="font-semibold tabular-nums">{formatNumber(vehicle.adBlueIntervalKm || 10000)} {trUi("ui.km")}</strong> parcourus depuis le dernier remplissage.
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Même hiérarchie d'actions que les autres fiches détail :
            « Supprimer » en contour danger à gauche, « Fermer » neutre,
            « Modifier » en action forte neutre. */}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <AppIcon name="delete" size="sm" /> {trUi("common.delete")}
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>{trUi("common.close")}</Button>
            <Button variant="ink" size="sm" className="gap-1.5" onClick={onEdit}>
              <AppIcon name="edit" size="sm" /> {trUi("common.edit")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InfoTile({ icon, label, value }: { icon: AppIconName; label: string; value: string }) {
  return (
    <div className="rounded-lg p-3 bg-surface-card">
      <div className="h-eyebrow flex items-center gap-1.5">
        <AppIcon name={icon} size="sm" />
        {label}
      </div>
      <p className="h-data-2 mt-1.5">{value}</p>
    </div>
  );
}

export function DocumentTile({ icon, label, date, critical }: { icon: AppIconName; label: string; date?: Date | string | null; critical?: boolean }) {
  const days = daysUntil(date);
  return (
    <div className="flex items-center justify-between rounded-lg p-3 bg-surface-card">
      <div className="flex items-center gap-3">
        {/* Pastille de document : ton d'échéance porté par le système d'icônes. */}
        <AppIconPill name={icon} tone={days !== null && days <= 30 ? "warning" : "neutral"} pill="sm" size="sm" />
        <div>
          <p className="h-data-2">{label}</p>
          <p className="h-meta mt-0.5 tabular-nums">
            {date ? `Échéance : ${formatDate(date)}` : "Non renseigné"}
          </p>
        </div>
      </div>
      {days !== null && (
        <StatusBadge tone={urgencyClass(days).replace("tone-", "") as StatusTone} label={urgencyLabel(days)} />
      )}
    </div>
  );
}

// =================== Formulaire création/édition ===================
export function VehicleFormDialog({
  vehicle,
  categories,
  onClose,
  onSaved,
}: {
  vehicle: Vehicle | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const isEdit = !!vehicle;
  const [agencies, setAgencies] = useState<{id: string; name: string}[] | null>(null);
  const [retireConfirm, setRetireConfirm] = useState(false);
  const [agencyChoice, setAgencyChoice] = useState(vehicle?.agencyId ?? "");
  useEffect(() => {
    const abort = new AbortController();
    fetch(isEdit ? "/api/finance/agencies?purpose=fleet-edit" : "/api/finance/agencies?purpose=fleet", { cache: "no-store", signal: abort.signal })
      .then(async r => r.ok ? (await r.json()).items : [])
      .then(items => { if (!abort.signal.aborted) setAgencies(items); })
      .catch(() => { if (!abort.signal.aborted) setAgencies([]); });
    return () => abort.abort();
  }, [isEdit]);
  const [categoryChoice, setCategoryChoice] = useState(vehicle?.categoryId ?? "");
  const categoryId = categoryChoice || categories[0]?.id || "";
  const selectedCategory = categories.find(category => category.id === categoryId) ??
    (vehicle?.categoryId === categoryId ? vehicle?.category : undefined);

  // Photo : on garde le FICHIER original (pas un data URL dans le JSON).
  // L'enregistrement envoie les champs texte en JSON, puis la photo est
  // envoyée SEULE en multipart à /api/vehicles/[id]/photo (compression serveur
  // via sharp). Fini les payloads géants refusés par la plateforme.
  // Aperçu de la photo existante : URL de la route API (la colonne imageUrl
  // est omise globalement des payloads — cf. lib/db.ts).
  const initialPhoto = vehicle ? vehicleImageSrc(vehicle) : "";
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);

  // Bloc « Tasrih-Saeq » (phase 2) : état contrôlé séparé, envoyé via
  // PATCH /api/tasrih/vehicles/[id] APRÈS l'enregistrement principal.
  const [tasrih, setTasrih] = useState(() =>
    tasrihFormValueFromVehicle(vehicle)
  );
  const updateTasrih = (patch: Partial<ReturnType<typeof emptyTasrihVehicleFormValue>>) =>
    setTasrih((prev) => ({ ...prev, ...patch }));
  // Plaque et VIN courants du formulaire : préremplissage de la plaque
  // portail + badge de complétude en direct.
  const [currentPlate, setCurrentPlate] = useState(vehicle?.plate || "");
  const [currentVin, setCurrentVin] = useState(vehicle?.vin || "");

  const retire = async () => {
    if (!vehicle) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}/retire`,{
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({effectiveOn:dateDuJourMaroc()}),
      });
      if (!response.ok) {
        toast.error(lang === "ar" ? "تعذر إخراج المركبة. تحقق من الحجوزات وفترة الوكالة." : (await response.json()).error);
        return;
      }
      onSaved();
    } catch {
      toast.error(lang === "ar" ? "تعذر إخراج المركبة." : "Sortie de flotte indisponible.");
    } finally { setSaving(false); }
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Le motif de rejet est OBLIGATOIRE quand le statut portail est
    // « Rejeté » (même règle que la phase 1) : on bloque avant tout envoi.
    if (tasrih.tasrihVehicleStatus === "REJETE" && !tasrih.tasrihRejectReason.trim()) {
      toast.error(trUi("vehicle.form.reject_reason"));
      return;
    }
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data: Record<string, string> = {};
    for (const [key, value] of formData.entries()) {
      if (typeof value === "string") data[key] = value;
    }
    delete data.imageUrl;
    if (isEdit && (!data.agencyId || data.agencyId === vehicle?.agencyId) && !data.agencyEffectiveOn) {
      delete data.agencyId;
      delete data.agencyEffectiveOn;
    }
    // Tarifs : champ vide = hériter de la catégorie (envoyé tel quel, l'API
    // interprète "" comme null).
    data.priceDay = data.priceDay ?? "";
    data.price3to6Days = data.price3to6Days ?? "";
    data.price7plusDays = data.price7plusDays ?? "";

    try {
      // 1) Enregistrement des informations (sans la photo)
      const url = isEdit ? `/api/vehicles/${vehicle!.id}` : "/api/vehicles";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        let message = trUi("vehicle.form.save_error");
        try {
          const err = await res.json();
          if (err?.error) message = localizeApiError(err.error, lang) ?? message;
        } catch { /* réponse non-JSON */ }
        toast.error(message);
        return;
      }
      const saved = await res.json();
      const vehicleId: string = saved.id ?? vehicle!.id;

      // 1bis) Champs Tasrih-Saeq (étape séparée : le véhicule est déjà
      // enregistré, un échec Tasrih ne bloque ni la photo ni le reste).
      const tasrihRes = await fetch(`/api/tasrih/vehicles/${vehicleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tasrihFormValueToPayload(tasrih)),
      });
      if (!tasrihRes.ok) {
        let message = trUi("vehicle.form.tasrih_error");
        try {
          const err = await tasrihRes.json();
          if (err?.error) message = `Véhicule enregistré, mais Tasrih-Saeq : ${err.error}`;
        } catch { /* réponse non-JSON */ }
        toast.error(message);
      }

      // 2) Photo : import / remplacement via l'endpoint dédié
      if (photoFile) {
        try {
          const fd = new FormData();
          fd.append("file", photoFile);
          const photoRes = await fetch(`/api/vehicles/${vehicleId}/photo`, {
            method: "POST",
            body: fd,
          });
          if (!photoRes.ok) {
            let message = trUi("vehicle.form.photo_error");
            try {
              const err = await photoRes.json();
              if (err?.error) message = localizeApiError(err.error, lang) ?? message;
            } catch { /* réponse non-JSON */ }
            toast.error(message);
          }
        } catch {
          toast.error(trUi("vehicle.form.photo_network_error"));
        }
      } else if (photoRemoved && isEdit) {
        try {
          await fetch(`/api/vehicles/${vehicleId}/photo`, { method: "DELETE" });
        } catch { /* retrait best-effort */ }
      }

      toast.success(
        isEdit
          ? trUi("vehicle.form.updated")
          : trUi("vehicle.form.created"),
      );
      onSaved();
    } catch {
      toast.error(
        trUi("vehicle.form.network_error"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="fleet-editor gap-0 sm:max-w-2xl">
        <DialogHeader className="fleet-editor-header">
          <DialogTitle>{isEdit ? trUi("vehicle.form.edit") : trUi("vehicle.form.add")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.renseignez_les_informations_et_les_documents_du_vehicule")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
          <div className="fleet-editor-body">
            <VehicleFormSection title={trUi("ui.identification")}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="plate">{trUi("ui.immatriculation")}</Label>
                  <Input
                    id="plate"
                    name="plate"
                    dir="ltr"
                    required
                    defaultValue={vehicle?.plate}
                    placeholder="12345-A-6"
                    onChange={(e) => setCurrentPlate(e.target.value)}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="vin">{trUi("ui.vin_chassis")}</Label>
                  <Input
                    id="vin"
                    name="vin"
                    dir="ltr"
                    defaultValue={vehicle?.vin || ""}
                    onChange={(e) => setCurrentVin(e.target.value)}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="brand">{trUi("ui.marque")}</Label>
                  <Input id="brand" name="brand" required defaultValue={vehicle?.brand} placeholder="Dacia" />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="model">{trUi("ui.modele")}</Label>
                  <Input id="model" name="model" required defaultValue={vehicle?.model} placeholder="Logan" />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="year">{trUi("ui.annee")}</Label>
                  <Input id="year" name="year" type="number" inputMode="numeric" required defaultValue={vehicle?.year || new Date().getFullYear()} />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="color">{trUi("fleet.color")}</Label>
                  <Input id="color" name="color" defaultValue={vehicle?.color || ""} placeholder="Blanc" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  {agencies && agencies.length > 0 && (
                    <fieldset className="mb-3 space-y-2">
                      <legend>{lang === "ar" ? "الوكالة" : "Agence"}</legend>
                      <select aria-label={lang === "ar" ? "الوكالة" : "Agence"} name="agencyId"
                        className="w-full rounded-md border bg-background px-3 py-2"
                        value={agencyChoice} onChange={e => setAgencyChoice(e.target.value)} required={!isEdit}>
                        <option value="">{lang === "ar" ? "اختر وكالة" : "Choisir une agence"}</option>
                        {agencies.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                      {vehicle?.agencyId && (
                        <div>
                          <Button type="button" variant="outline" size="sm" onClick={()=>setRetireConfirm(!retireConfirm)}>
                            {lang === "ar" ? "إخراج من الأسطول" : "Sortir de la flotte"}
                          </Button>
                          {retireConfirm && <div className="mt-2 space-y-2 text-sm">
                            <p>{lang === "ar" ? "تُغلق فترة الوكالة اليوم مع حفظ السجل." : "La période d’agence se ferme aujourd’hui. L’historique est conservé."}</p>
                            <Button type="button" variant="outline" disabled={saving} onClick={retire}>
                              {lang === "ar" ? "تأكيد الخروج" : "Confirmer la sortie"}
                            </Button>
                          </div>}
                        </div>
                      )}
                      {(agencyChoice !== vehicle?.agencyId || !isEdit) && agencyChoice && (
                        <label className="block">
                          {lang === "ar" ? "تاريخ السريان" : "Date d’effet"}
                          <Input name="agencyEffectiveOn" type="date" required />
                        </label>
                      )}
                    </fieldset>
                  )}
                  {!isEdit && agencies?.length === 0 && <p role="status" className="mb-2 text-sm">
                    {lang === "ar" ? "لا توجد وكالة مصرح بها." : "Aucune agence autorisée. Contactez l’administrateur."}
                  </p>}
                  <Label htmlFor="categoryId">{trUi("ui.categorie_d5e02c")}</Label>
                  <Select name="categoryId" value={categoryId} onValueChange={setCategoryChoice}>
                    <SelectTrigger id="categoryId" className="w-full"><SelectValue placeholder={trUi("ui.selectionner")} /></SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name} — <bdi dir="ltr">{formatMAD(c.basePriceDay)}</bdi>{trUi("vehicle.form.per_day")}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="status">{trUi("ui.statut")}</Label>
                  <Select name="status" defaultValue={vehicle?.status || "available"}>
                    <SelectTrigger id="status" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.keys(VEHICLE_STATUS).map((k) => (
                        <SelectItem key={k} value={k}>{trUi(`status.${k}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </VehicleFormSection>

            {/* Tarification spécifique (libre) — sinon héritée de la catégorie */}
            <VehicleFormSection title={trUi("ui.tarifs_du_vehicule_mad_ttc")}>
              <p className="text-sm text-ck-muted">{trUi("ui.la_tva_de_20_est_incluse_laissez_un_champ_vide_pour_applique")}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="priceDay" className="text-xs">{trUi("ui.prix_jour")}</Label>
                  <Input
                    id="priceDay" name="priceDay" type="number" min="0" inputMode="numeric"
                    defaultValue={vehicle?.priceDay ?? ""}
                    placeholder={trUi("vehicle.form.inherited").replace("{price}", String(selectedCategory?.basePriceDay ?? "—"))}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="price3to6Days" className="text-xs">{trUi("ui.prix_jour_3_6_j")}</Label>
                  <Input
                    id="price3to6Days" name="price3to6Days" type="number" min="0" inputMode="numeric"
                    defaultValue={vehicle?.price3to6Days ?? ""}
                    placeholder={trUi("vehicle.form.inherited").replace("{price}", String(selectedCategory?.price3to6Days ?? "—"))}
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="price7plusDays" className="text-xs">{trUi("ui.prix_jour_7_j_et")}</Label>
                  <Input
                    id="price7plusDays" name="price7plusDays" type="number" min="0" inputMode="numeric"
                    defaultValue={vehicle?.price7plusDays ?? ""}
                    placeholder={trUi("vehicle.form.inherited").replace("{price}", String(selectedCategory?.price7plusDays ?? "—"))}
                  />
                </div>
              </div>
            </VehicleFormSection>

            <VehicleFormSection title={trUi("ui.caracteristiques_et_photo")}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="fuelType">{trUi("ui.carburant")}</Label>
                  <Select name="fuelType" defaultValue={vehicle?.fuelType || "essence"}>
                    <SelectTrigger id="fuelType" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.keys(FUEL_TYPES).map((k) => (
                        <SelectItem key={k} value={k}>{trUi(`fuel.${k}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="transmission">{trUi("ui.boite")}</Label>
                  <Select name="transmission" defaultValue={vehicle?.transmission || "manuelle"}>
                    <SelectTrigger id="transmission" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.keys(TRANSMISSION_TYPES).map((k) => (
                        <SelectItem key={k} value={k}>{trUi(`transmission.${k}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="seats">{trUi("fleet.places")}</Label>
                  <Input id="seats" name="seats" type="number" inputMode="numeric" defaultValue={vehicle?.seats || 5} />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="doors">{trUi("fleet.doors_label")}</Label>
                  <Input id="doors" name="doors" type="number" inputMode="numeric" defaultValue={vehicle?.doors || 5} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="mileage">{trUi("ui.kilometrage")}</Label>
                  <Input id="mileage" name="mileage" type="number" inputMode="numeric" defaultValue={vehicle?.mileage || 0} />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="vehicle-photo-file">{trUi("ui.photo_du_vehicule")}</Label>
                  <VehiclePhotoInput
                    id="vehicle-photo-file"
                    initialPhoto={initialPhoto}
                    onFile={(file) => { setPhotoFile(file); setPhotoRemoved(false); }}
                    onRemove={() => { setPhotoFile(null); setPhotoRemoved(true); }}
                  />
                </div>
              </div>
            </VehicleFormSection>

            <VehicleFormSection title={trUi("ui.documents_et_echeances")}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="insuranceExpiry" className="text-xs">{trUi("ui.assurance")}</Label>
                    <Input id="insuranceExpiry" name="insuranceExpiry" type="date" defaultValue={vehicle?.insuranceExpiry ? new Date(vehicle.insuranceExpiry).toISOString().split("T")[0] : ""} />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="technicalInspection" className="text-xs">{trUi("ui.visite_technique")}</Label>
                    <Input id="technicalInspection" name="technicalInspection" type="date" defaultValue={vehicle?.technicalInspection ? new Date(vehicle.technicalInspection).toISOString().split("T")[0] : ""} />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="vignetteExpiry" className="text-xs">{trUi("ui.vignette")}</Label>
                    <Input id="vignetteExpiry" name="vignetteExpiry" type="date" defaultValue={vehicle?.vignetteExpiry ? new Date(vehicle.vignetteExpiry).toISOString().split("T")[0] : ""} />
                  </div>
                </div>
            </VehicleFormSection>

            <VehicleFormSection title={trUi("ui.adblue_vehicules_diesel")}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="hasAdBlue" className="text-xs">{trUi("ui.adblue_actif")}</Label>
                    <select id="hasAdBlue" name="hasAdBlue" className="h-(--control-h) w-full rounded-lg border border-line bg-surface-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" defaultValue={vehicle?.hasAdBlue ? "true" : "false"}>
                      <option value="false">{trUi("ui.non")}</option>
                      <option value="true">{trUi("ui.oui")}</option>
                    </select>
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="adBlueIntervalKm" className="text-xs">{trUi("ui.intervalle_km")}</Label>
                    <Input id="adBlueIntervalKm" name="adBlueIntervalKm" type="number" inputMode="numeric" defaultValue={vehicle?.adBlueIntervalKm || 10000} placeholder="10000" />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="lastAdBlueFillMileage" className="text-xs">{trUi("ui.dernier_remplissage_km")}</Label>
                    <Input id="lastAdBlueFillMileage" name="lastAdBlueFillMileage" type="number" inputMode="numeric" defaultValue={vehicle?.lastAdBlueFillMileage || ""} placeholder="0" />
                  </div>
                </div>
                <p className="text-ck-micro text-muted-foreground">
                  {trUi("ui.le_systeme_generera_automatiquement_une_maintenance_quand_le")}
                </p>
            </VehicleFormSection>

            <VehicleFormSection title={trUi("ui.achat")}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="purchaseDate">{trUi("ui.date_d_achat")}</Label>
                  <Input id="purchaseDate" name="purchaseDate" type="date" defaultValue={vehicle?.purchaseDate ? new Date(vehicle.purchaseDate).toISOString().split("T")[0] : ""} />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="purchasePrice">{trUi("ui.prix_d_achat_mad")}</Label>
                  <Input id="purchasePrice" name="purchasePrice" type="number" inputMode="numeric" defaultValue={vehicle?.purchasePrice || ""} />
                </div>
              </div>
            </VehicleFormSection>

            {/* Bloc Tasrih-Saeq (phase 2) : plaque au format portail, contrat,
                dates, statut portail saisi manuellement. État contrôlé envoyé
                séparément via PATCH /api/tasrih/vehicles/[id]. */}
            <TasrihVehicleFormBlock
              value={tasrih}
              onChange={updateTasrih}
              currentPlate={currentPlate}
              vin={currentVin}
            />
          </div>
          <DialogFooter className="fleet-editor-footer">
            <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} aria-busy={saving} variant="brand">
              {saving ? trUi("common.saving") : isEdit ? trUi("common.save") : trUi("vehicle.form.add_action")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function VehicleFormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="fleet-form-section min-w-0 space-y-3 rounded-card border border-line">
      <legend className="px-2 text-sm font-semibold text-ck-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function HistoryStat({ label, value, icon, tone }: { label: string; value: string; icon: AppIconName; tone: "neutral" | "success" | "info" | "warning" }) {
  return (
    <div className="rounded-lg p-3 bg-surface-card">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="h-eyebrow">{label}</p>
          <p className="h-amount-md mt-1 truncate">{value}</p>
        </div>
        <IconTile name={icon} tone={tone} />
      </div>
    </div>
  );
}

// ============ Composant: Upload photo depuis stockage local ============
// « Importer » / « Changer » doit TOUJOURS ouvrir le sélecteur de fichiers
// (galerie / Fichiers sur mobile, Explorateur / Finder sur desktop).
// ⚠️ Ne jamais remettre l'attribut `capture` sur cet input : il force l'ouverture
// directe de l'appareil photo et empêche de choisir une image existante.
// Sans `capture`, le sélecteur natif du téléphone propose de lui-même
// « Photothèque / Prendre une photo / Fichiers » : l'utilisateur garde le choix.
//
// Pipeline en deux étapes, sans limite bloquante :
//   1. recompression navigateur (canvas → JPEG ≤ 1600 px, < 1 Mo) : reste très
//      en-deçà des limites de payload des plateformes (Vercel ≈ 4,5 Mo) ;
//   2. envoi SEUL en multipart à /api/vehicles/[id]/photo, qui normalise et
//      recompresse côté serveur (sharp). Plus aucune photo ne transite dans le
//      JSON du formulaire → plus d'imports refusés silencieusement.
function VehiclePhotoInput({
  id = "vehicle-photo-file",
  initialPhoto,
  onFile,
  onRemove,
}: {
  id?: string;
  initialPhoto: string;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const { t: trUi } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(initialPhoto);
  const [processing, setProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    if (!processing) inputRef.current?.click();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const picked = input.files?.[0];
    // Réinitialiser la valeur : permet de re-sélectionner le même fichier
    // (sinon l'événement `change` ne se déclenche plus) et libère la référence.
    input.value = "";
    if (!picked || processing) return;
    if (picked.size > VEHICLE_PHOTO_MAX_INPUT_BYTES) {
      toast.error(
        trUi("vehicle.photo.too_large").replace("{size}", String(Math.round(VEHICLE_PHOTO_MAX_INPUT_BYTES / 1_000_000))),
      );
      return;
    }
    setProcessing(true);
    try {
      // Recompression navigateur ; les formats exotiques (HEIC iPhone, WebP…)
      // sont normalisés en JPEG standard lisible partout (site public inclus).
      const dataUrl = await readAndCompressVehiclePhoto(picked);
      const blob = await (await fetch(dataUrl)).blob();
      const compressed = new File([blob], `photo-${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
      setFile(compressed);
      setPreview(dataUrl);
      onFile(compressed);
    } catch (err) {
      toast.error(
        err instanceof VehiclePhotoError
          ? ({
              "Impossible de lire cette image": trUi("vehicle.photo.read_error"),
              "Impossible d'afficher cette image. Les formats HEIC/AVIF ne sont pas toujours lisibles : convertissez la photo en JPG ou PNG, puis réessayez.": trUi("vehicle.photo.decode_error"),
              "Format non pris en charge : choisissez une image (JPG, PNG, WebP…)": trUi("vehicle.photo.format_error"),
              "Votre navigateur ne permet pas de traiter cette image": trUi("vehicle.photo.browser_error"),
              "Même après compression, l'image reste trop volumineuse. Essayez une photo moins large.": trUi("vehicle.photo.compress_error"),
            } as Record<string, string>)[err.message] ?? err.message
          : trUi("vehicle.photo.read_error"),
      );
    } finally {
      setProcessing(false);
    }
  };

  const removePhoto = () => {
    setFile(null);
    setPreview("");
    onRemove();
  };

  return (
    <div className="flex items-center gap-3">
      {preview ? (
        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg">
          {/* onError : l'aperçu initial pointe vers /api/vehicles/[id]/image —
              si le véhicule n'a pas de photo (404), on repasse sur le bouton
              d'import au lieu d'une vignette cassée. */}
          <img src={preview} alt={trUi("ui.vehicule")} onError={() => setPreview("")} className="h-full w-full object-cover" />
          <button
            type="button"
            aria-label={trUi("ui.retirer_la_photo")}
            title={trUi("ui.retirer_la_photo")}
            onClick={removePhoto}
            className="absolute end-1 top-1 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <AppIcon name="close" size="sm" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          aria-label={trUi("ui.importer_une_photo_du_vehicule")}
          className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-surface-card transition-colors hover:bg-surface-card-hover"
        >
          <AppIcon name="vehicle" tone="neutral" size="lg" />
        </button>
      )}
      {/* Sélecteur de fichiers : `accept="image/*"` SANS `capture` → galerie/fichiers
          sur mobile ET desktop (l'appareil photo reste proposé par l'OS, sans être imposé). */}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="sr-only"
        tabIndex={-1}
      />
      <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={openPicker} disabled={processing}>
        <AppIcon name="upload" size="sm" />
        {file ? trUi("vehicle.photo.change") : trUi("vehicle.photo.import")}
      </Button>
    </div>
  );
}

// ============ Composant: Dépenses véhicule ============
const EXPENSE_TYPES: Record<string, { label: string; icon: AppIconName }> = {
  fuel: { label: "Carburant", icon: "fuel" },
  insurance: { label: "Assurance", icon: "security" },
  maintenance: { label: "Maintenance", icon: "maintenance" },
  repair: { label: "Réparation", icon: "maintenance" },
  registration: { label: "Immatriculation", icon: "document" },
  parking: { label: "Parking", icon: "parking" },
  toll: { label: "Péage", icon: "receipt" },
  other: { label: "Autre", icon: "receipt" },
};

function VehicleExpenses({ vehicleId }: { vehicleId: string }) {
  const { t: trUi } = useI18n();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [stats, setStats] = useState({ totalHT: 0, totalTTC: 0, count: 0 });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/vehicles/${vehicleId}/expenses`);
      if (res.ok) {
        const data = await res.json();
        setExpenses(data.expenses);
        setStats({ totalHT: data.totalHT, totalTTC: data.totalTTC, count: data.count });
      }
    } finally { setLoading(false); }
  }, [vehicleId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void loadData(); }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadData]);

  const handleDelete = async (expenseId: string) => {
    if (!confirm(trUi("message.supprimer_cette_depense"))) return;
    await fetch(`/api/vehicles/${vehicleId}/expenses?expenseId=${expenseId}`, { method: "DELETE" });
    toast.success(trUi("message.depense_supprimee"));
    loadData();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());
    const res = await fetch(`/api/vehicles/${vehicleId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) { toast.success(trUi("message.depense_ajoutee")); setShowForm(false); loadData(); }
    else { toast.error(trUi("message.erreur")); }
  };

  if (loading) return <Skeleton className="h-40 rounded-xl" />;

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-lg p-2.5 sm:p-3 bg-surface-card">
          <p className="text-ck-micro uppercase text-muted-foreground">{trUi("ui.total_depenses_ht")}</p>
          <p className="mt-1 text-lg font-bold text-ink">{formatMAD(stats.totalHT)}</p>
        </div>
        <div className="rounded-lg p-3 bg-surface-card">
          <p className="text-ck-micro uppercase text-muted-foreground">{trUi("ui.total_ttc")}</p>
          <p className="mt-1 text-lg font-bold text-ink">{formatMAD(stats.totalTTC)}</p>
        </div>
        <div className="rounded-lg p-3 bg-surface-card">
          <p className="text-ck-micro uppercase text-muted-foreground">{trUi("ui.nombre")}</p>
          <p className="mt-1 text-lg font-bold text-ink">{stats.count}</p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-sm font-medium">
          <AppIcon name="trend-down" tone="neutral" size="sm" /> Dépenses ({expenses.length})
        </h4>
        <Button size="sm" onClick={() => setShowForm(!showForm)} className="gap-1.5">
          <AppIcon name="add" size="sm" /> {trUi("common.add")}
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-lg p-4 bg-surface-card">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="exp-type">{trUi("ui.type")}</Label>
              <select id="exp-type" name="type" className="flex h-11 w-full rounded-md bg-surface-field px-3 text-sm" defaultValue="fuel">
                {Object.entries(EXPENSE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-title">{trUi("ui.titre")}</Label>
              <Input id="exp-title" name="title" required placeholder="Plein de carburant" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-amount">{trUi("ui.montant_ht_mad")}</Label>
              <Input id="exp-amount" name="amountHT" type="number" inputMode="decimal" required placeholder="500" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-date">{trUi("ui.date")}</Label>
              <Input id="exp-date" name="expenseDate" type="date" required defaultValue={new Date().toISOString().split("T")[0]} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-vendor">{trUi("ui.fournisseur")}</Label>
              <Input id="exp-vendor" name="vendor" placeholder="Shell Casablanca" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-tva">{trUi("ui.taux_tva")}</Label>
              <select id="exp-tva" name="tvaRate" className="flex h-11 w-full rounded-md bg-surface-field px-3 text-sm" defaultValue="0.2">
                <option value="0.2">20%</option>
                <option value="0.14">14%</option>
                <option value="0.1">10%</option>
                <option value="0.07">7%</option>
                <option value="0">0%</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-desc">{trUi("ui.description")}</Label>
            <Textarea id="exp-desc" name="description" rows={2} placeholder={trUi("ui.details")} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>{trUi("common.cancel")}</Button>
            <Button type="submit" size="sm">{trUi("common.save")}</Button>
          </div>
        </form>
      )}

      {expenses.length === 0 ? (
        <p className="rounded-lg bg-surface-card p-4 text-center text-xs text-muted-foreground">
          {trUi("ui.aucune_depense_enregistree")}
        </p>
      ) : (
        <PeekList items={expenses}>
          {(e) => {
            const type = EXPENSE_TYPES[e.type as keyof typeof EXPENSE_TYPES];
            return (
              <div className="flex items-center gap-3 rounded-lg p-3 hover:bg-surface-card-hover">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-hover dark:bg-surface-raised">
                  {type && <AppIcon name={type.icon} tone="neutral" size="sm" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{e.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {type?.label} · {formatDate(e.expenseDate)}{e.vendor ? ` · ${e.vendor}` : ""}
                  </p>
                  {e.description && <p className="mt-0.5 text-ck-micro text-muted-foreground">{e.description}</p>}
                </div>
                <div className="shrink-0 text-end">
                  <p className="text-sm font-semibold text-ink">{formatMAD(e.amountTTC)}</p>
                  <p className="text-ck-micro text-muted-foreground">HT {formatMAD(e.amountHT)} + TVA {formatMAD(e.tvaAmount)}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={trUi("ui.supprimer_cette_depense")} className="text-danger hover:bg-danger-soft" onClick={() => handleDelete(e.id)}>
                  <AppIcon name="delete" size="sm" />
                </Button>
              </div>
            );
          }}
        </PeekList>
      )}
    </div>
  );
}

// =================== Gestion des catégories et de leurs tarifs ===================
// Les tarifs de catégorie s'appliquent aux véhicules qui n'ont pas de tarif
// spécifique. Toute modification est répercutée immédiatement sur le site
// public (purge des caches + pages relues en continu depuis la base).
export function CategoriesDialog({
  categories,
  onClose,
  onChanged,
}: {
  categories: Category[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t: trUi } = useI18n();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="fleet-editor gap-0 sm:max-w-2xl">
        <DialogHeader className="fleet-editor-header">
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="tags" size="sm" /> {trUi("ui.tarifs_categories")}
          </DialogTitle>
          <DialogDescription>
            {trUi("ui.modifiez_librement_les_tarifs_de_chaque_categorie_mad_ttc_jo")}
          </DialogDescription>
        </DialogHeader>
        <div className="fleet-editor-body">
          {categories.map((c) => (
            <CategoryRow key={c.id} category={c} onChanged={onChanged} />
          ))}
          {categories.length === 0 && (
            <p className="rounded-lg bg-surface-card p-4 text-center text-xs text-muted-foreground">
              {trUi("ui.aucune_categorie_creez_la_premiere_ci_dessous")}
            </p>
          )}
          <NewCategoryForm onChanged={onChanged} />
        </div>
        <DialogFooter className="fleet-editor-footer">
          <Button variant="outline" onClick={onClose}>{trUi("common.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CategoryRow({ category, onChanged }: { category: Category; onChanged: () => void }) {
  const { t: trUi , lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const vehicleCount = category._count?.vehicles ?? 0;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const res = await fetch(`/api/categories/${category.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          basePriceDay: fd.get("basePriceDay"),
          price3to6Days: fd.get("price3to6Days") || "",
          price7plusDays: fd.get("price7plusDays") || "",
        }),
      });
      if (res.ok) {
        toast.success(trUi("action.category_updated").replace("{name}", `\u2068${category.name}\u2069`));
        onChanged();
      } else {
        let message = "Erreur lors de la mise à jour";
        try {
          const err = await res.json();
          if (err?.error) message = localizeApiError(err.error, lang) ?? message;
        } catch { /* non-JSON */ }
        toast.error(message);
      }
    } catch {
      toast.error(trUi("message.erreur_reseau"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm(trUi("action.delete_category").replace("{name}", `\u2068${category.name}\u2069`))) return;
    try {
      const res = await fetch(`/api/categories/${category.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success(trUi("message.categorie_supprimee"));
        onChanged();
      } else {
        let message = "Suppression impossible";
        try {
          const err = await res.json();
          if (err?.error) message = localizeApiError(err.error, lang) ?? message;
        } catch { /* non-JSON */ }
        toast.error(message);
      }
    } catch {
      toast.error(trUi("message.erreur_reseau"));
    }
  };

  return (
    <form onSubmit={save} className="rounded-lg p-3 bg-surface-card">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor={`cat-${category.id}-name`} className="text-xs">{trUi("ui.nom_b2c124")}</Label>
          <Input id={`cat-${category.id}-name`} name="name" defaultValue={category.name} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cat-${category.id}-base`} className="text-xs">{trUi("ui.prix_jour_57d95f")}</Label>
          <Input id={`cat-${category.id}-base`} name="basePriceDay" type="number" inputMode="numeric" min="1" required defaultValue={category.basePriceDay} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cat-${category.id}-3to6`} className="text-xs">{trUi("ui.3_6_jours_226ca4")}</Label>
          <Input id={`cat-${category.id}-3to6`} name="price3to6Days" type="number" inputMode="numeric" min="0" defaultValue={category.price3to6Days ?? ""} placeholder="—" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`cat-${category.id}-7plus`} className="text-xs">{trUi("ui.7_jours_et")}</Label>
          <Input id={`cat-${category.id}-7plus`} name="price7plusDays" type="number" inputMode="numeric" min="0" defaultValue={category.price7plusDays ?? ""} placeholder="—" />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="h-ref">
          {vehicleCount} véhicule{vehicleCount > 1 ? "s" : ""}
        </span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1 text-destructive hover:text-destructive"
            onClick={remove}
            disabled={saving || vehicleCount > 0}
            title={vehicleCount > 0 ? "Déplacez les véhicules vers une autre catégorie avant de supprimer" : "Supprimer"}
          >
            <AppIcon name="delete" size="sm" /> {trUi("common.delete")}
          </Button>
          <Button type="submit" variant="outline" size="sm" disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function NewCategoryForm({ onChanged }: { onChanged: () => void }) {
  const { t: trUi , lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          basePriceDay: fd.get("basePriceDay"),
          price3to6Days: fd.get("price3to6Days") || "",
          price7plusDays: fd.get("price7plusDays") || "",
        }),
      });
      if (res.ok) {
        toast.success(trUi("message.categorie_creee_disponible_immediatement_sur_le_site_p"));
        setOpen(false);
        onChanged();
      } else {
        let message = "Erreur lors de la création";
        try {
          const err = await res.json();
          if (err?.error) message = localizeApiError(err.error, lang) ?? message;
        } catch { /* non-JSON */ }
        toast.error(message);
      }
    } catch {
      toast.error(trUi("message.erreur_reseau"));
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
        <AppIcon name="add" size="sm" /> {trUi("ui.nouvelle_categorie")}
      </Button>
    );
  }

  return (
    <form onSubmit={create} className="rounded-lg p-3 bg-surface-card">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="newcat-name" className="text-xs">{trUi("ui.nom")}</Label>
          <Input id="newcat-name" name="name" required placeholder={trUi("ui.ex_berline_premium")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="newcat-base" className="text-xs">{trUi("ui.prix_jour_57d95f")}</Label>
          <Input id="newcat-base" name="basePriceDay" type="number" inputMode="numeric" min="1" required placeholder="450" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="newcat-3to6" className="text-xs">{trUi("ui.3_6_jours_226ca4")}</Label>
          <Input id="newcat-3to6" name="price3to6Days" type="number" inputMode="numeric" min="0" placeholder="—" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="newcat-7plus" className="text-xs">{trUi("ui.7_jours_et")}</Label>
          <Input id="newcat-7plus" name="price7plusDays" type="number" inputMode="numeric" min="0" placeholder="—" />
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>{trUi("common.cancel")}</Button>
        <Button type="submit" variant="outline" size="sm" disabled={saving}>
          {saving ? "Création…" : "Créer"}
        </Button>
      </div>
    </form>
  );
}
