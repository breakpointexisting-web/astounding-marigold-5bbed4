"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import {
  Car,
  Plus,
  Search,
  Filter,
  X,
  Fuel,
  Settings2,
  Users,
  DoorOpen,
  Calendar,
  ShieldCheck,
  FileText,
  Receipt,
  Pencil,
  Trash2,
  History,
  Wrench,
  ChevronLeft,
  Wallet,
  Clock,
  FlaskConical,
  Camera,
  Upload,
  TrendingDown,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import { VEHICLE_STATUS, FUEL_TYPES, TRANSMISSION_TYPES, MAINTENANCE_STATUS, MAINTENANCE_TYPES, getBrandGradient } from "@/lib/constants";
import { VehicleCard } from "@/components/shared/vehicle-card";
import { ReservationStatusBadge, PaymentStatusBadge } from "@/components/shared/badges";
import { toast } from "@/lib/sonner-util";
import {
  readAndCompressVehiclePhoto,
  VehiclePhotoError,
  VEHICLE_PHOTO_MAX_INPUT_BYTES,
} from "@/lib/vehicle-photo";

interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color?: string | null;
  vin?: string | null;
  categoryId: string;
  category: { id: string; name: string; basePriceDay: number; price3to6Days?: number | null; price7plusDays?: number | null };
  fuelType: string;
  transmission: string;
  seats: number;
  doors: number;
  mileage: number;
  status: string;
  imageUrl?: string | null;
  insuranceExpiry?: Date | string | null;
  technicalInspection?: Date | string | null;
  vignetteExpiry?: Date | string | null;
  hasAdBlue?: boolean;
  lastAdBlueFillMileage?: number | null;
  nextAdBlueMileage?: number | null;
  adBlueIntervalKm?: number | null;
  purchaseDate?: Date | string | null;
  purchasePrice?: number | null;
  createdAt: string;
  reservations?: any[];
  maintenanceRecords?: any[];
}

interface Category {
  id: string;
  name: string;
  basePriceDay: number;
}

export function VehiclesView() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [showForm, setShowForm] = useState(false);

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

  useEffect(() => {
    const timeout = setTimeout(loadData, 250);
    return () => clearTimeout(timeout);
  }, [loadData]);

  const handleView = async (vehicle: Vehicle) => {
    const res = await fetch(`/api/vehicles/${vehicle.id}`);
    if (res.ok) {
      setSelectedVehicle(await res.json());
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer ce véhicule ? Cette action est irréversible.")) return;
    const res = await fetch(`/api/vehicles/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Véhicule supprimé");
      setSelectedVehicle(null);
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">Flotte de véhicules</h1>
          <p className="h-subtitle">
            <span className="h-subtitle-data">{vehicles.length} véhicules</span> · Gérez votre parc automobile et les documents associés
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingVehicle(null);
            setShowForm(true);
          }}
          className="gap-2"
          variant="brand"
        >
          <Plus className="h-4 w-4" /> Ajouter un véhicule
        </Button>
      </div>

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
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "border-foreground/20 bg-foreground text-background" : "border-border bg-card hover:bg-muted/60"
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-background" : v.dot)} />
                {v.label}
                <span className={cn("font-semibold", active ? "text-background/80" : "text-muted-foreground")}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filtres */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher (immatriculation, marque, modèle)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              {Object.entries(VEHICLE_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Catégorie" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes catégories</SelectItem>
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
              className="gap-1"
            >
              <X className="h-3.5 w-3.5" /> Réinitialiser
            </Button>
          )}
        </div>
      </Card>

      {/* Grille véhicules */}
      {loading ? (
        <div className="grid gap-3 grid-cols-1 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="h-72 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : vehicles.length === 0 ? (
        <Card className="p-12 text-center">
          <Car className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium">Aucun véhicule trouvé</p>
          <p className="mt-1 text-xs text-muted-foreground">Modifiez vos filtres ou ajoutez un nouveau véhicule</p>
        </Card>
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
          onDelete={() => handleDelete(selectedVehicle.id)}
        />
      )}
    </div>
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
  const status = VEHICLE_STATUS[vehicle.status as keyof typeof VEHICLE_STATUS];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div>
              <DialogTitle className="text-xl">{vehicle.brand} {vehicle.model}</DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-1.5">
                <span className="plate-chip">{vehicle.plate}</span>
                <span className="h-meta tabular-nums">{vehicle.year}</span>
                <span className="text-muted-foreground/50">·</span>
                <span className="h-meta">{vehicle.category.name}</span>
              </DialogDescription>
            </div>
            <span className={cn("status-chip h-badge px-2.5 py-1", status.color)}>
              <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} />
              {status.label}
            </span>
          </div>
        </DialogHeader>

        {/* Image */}
        <div className="relative h-44 overflow-hidden rounded-lg">
          {vehicle.imageUrl ? (
            <img src={vehicle.imageUrl} alt={`${vehicle.brand} ${vehicle.model}`} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center" style={{ background: getBrandGradient(vehicle.brand) }}>
              <span className="text-5xl font-bold text-white/90">
                {vehicle.brand.charAt(0)}{vehicle.model.charAt(0)}
              </span>
            </div>
          )}
        </div>

        <Tabs defaultValue="info" className="w-full">
          <TabsList className="grid w-full grid-cols-4 [&>*]:px-1 [&>*]:text-[11px] sm:[&>*]:px-3 sm:[&>*]:text-sm">
            <TabsTrigger value="info">Infos</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="expenses">Dépenses</TabsTrigger>
            <TabsTrigger value="history">Historique</TabsTrigger>
          </TabsList>

          {/* Informations */}
          <TabsContent value="info" className="space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
              <InfoTile icon={Fuel} label="Carburant" value={FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType} />
              <InfoTile icon={Settings2} label="Boîte" value={TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission} />
              <InfoTile icon={Users} label="Places" value={`${vehicle.seats}`} />
              <InfoTile icon={DoorOpen} label="Portes" value={`${vehicle.doors}`} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <InfoTile icon={Calendar} label="Kilométrage" value={`${formatNumber(vehicle.mileage)} km`} />
              <InfoTile icon={Car} label="Couleur" value={vehicle.color || "—"} />
              <InfoTile icon={FileText} label="VIN" value={vehicle.vin || "—"} />
            </div>

            <Card className="bg-gradient-primary-soft dark:bg-accent/30">
              <CardContent className="p-4">
                <p className="h-eyebrow">Tarification journalière</p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="h-amount-xl">{formatMAD(vehicle.category.basePriceDay)}</span>
                  <span className="h-meta">HT/jour</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-background/60 p-2 dark:bg-card/40">
                    <span className="h-meta">3-6 jours : </span>
                    <span className="h-amount-sm">{formatMAD(vehicle.category.price3to6Days)}</span>
                  </div>
                  <div className="rounded bg-background/60 p-2 dark:bg-card/40">
                    <span className="h-meta">7+ jours : </span>
                    <span className="h-amount-sm">{formatMAD(vehicle.category.price7plusDays)}</span>
                  </div>
                </div>
                <p className="h-ref mt-2">
                  + TVA 20% appliquée à la facturation · Caution standard : {formatMAD(vehicle.category.basePriceDay * 2)}
                </p>
              </CardContent>
            </Card>

            {vehicle.purchaseDate && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-muted-foreground/70" />
                  <span className="h-meta">Achat</span>
                </div>
                <div className="text-right">
                  <p className="h-amount-sm">{formatMAD(vehicle.purchasePrice)}</p>
                  <p className="h-ref mt-0.5">{formatDate(vehicle.purchaseDate)}</p>
                </div>
              </div>
            )}
          </TabsContent>

          {/* Documents */}
          <TabsContent value="documents" className="space-y-2">
            <DocumentTile icon={ShieldCheck} label="Assurance auto" date={vehicle.insuranceExpiry} />
            <DocumentTile icon={FileText} label="Visite technique (CTM)" date={vehicle.technicalInspection} critical />
            <DocumentTile icon={Receipt} label="Vignette annuelle" date={vehicle.vignetteExpiry} />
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
                label="Locations totales"
                value={String(vehicle.reservations?.length || 0)}
                icon={Calendar}
                color="text-foreground"
                bg="bg-muted dark:bg-muted"
              />
              <HistoryStat
                label="Revenus générés"
                value={formatMAD((vehicle.reservations || []).reduce((s: number, r: any) => s + (r.status === "completed" || r.status === "active" ? r.totalTTC : 0), 0))}
                icon={Wallet}
                color="text-success"
                bg="bg-success/10"
              />
              <HistoryStat
                label="Jours loués"
                value={String((vehicle.reservations || []).reduce((s: number, r: any) => s + (r.days || 0), 0))}
                icon={Clock}
                color="text-info"
                bg="bg-info/10"
              />
              <HistoryStat
                label="Maintenances"
                value={String(vehicle.maintenanceRecords?.length || 0)}
                icon={Wrench}
                color="text-warning"
                bg="bg-warning/10"
              />
            </div>

            {/* Historique des locations */}
            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Calendar className="h-4 w-4" /> Historique des locations ({vehicle.reservations?.length || 0})
              </h4>
              {vehicle.reservations?.length ? (
                <div className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin pr-1">
                  {vehicle.reservations.map((r: any) => (
                    <div key={r.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs hover:bg-accent/30">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <p className="h-data-2 truncate">
                            {r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}
                          </p>
                          <ReservationStatusBadge status={r.status} />
                        </div>
                        <p className="h-meta mt-0.5 tabular-nums">
                          <span className="h-ref mr-1.5">{r.reference}</span>
                          {formatDate(r.startDate)} → {formatDate(r.endDate)} ({r.days}j)
                        </p>
                        {r.startMileage && r.endMileage && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Km : {formatNumber(r.startMileage)} → {formatNumber(r.endMileage)} ({formatNumber(r.endMileage - r.startMileage)} km parcourus)
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="h-amount-sm">{formatMAD(r.totalTTC)}</p>
                        <p className="h-ref">TTC</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Aucune location enregistrée
                </p>
              )}
            </div>

            {/* Historique maintenance complet */}
            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Wrench className="h-4 w-4" /> Historique maintenance ({vehicle.maintenanceRecords?.length || 0})
              </h4>
              {vehicle.maintenanceRecords?.length ? (
                <div className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin pr-1">
                  {vehicle.maintenanceRecords.map((m: any) => {
                    const type = MAINTENANCE_TYPES[m.type as keyof typeof MAINTENANCE_TYPES];
                    const mStatus = MAINTENANCE_STATUS[m.status as keyof typeof MAINTENANCE_STATUS];
                    return (
                      <div key={m.id} className="flex items-start justify-between rounded-lg border border-border p-3 text-xs hover:bg-accent/30">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="h-data-2">{m.title}</p>
                            {mStatus && (
                              <span className={cn("status-chip h-badge", mStatus.color)}>
                                <span className="status-dot" />
                                {mStatus.label}
                              </span>
                            )}
                          </div>
                          <p className="h-meta mt-0.5 tabular-nums">
                            {type?.label} · {formatDate(m.scheduledDate)}
                            {m.completedDate && ` → terminée le ${formatDate(m.completedDate)}`}
                          </p>
                          {m.description && (
                            <p className="mt-1 text-[11px] text-muted-foreground">{m.description}</p>
                          )}
                          <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                            {m.providerName && <span className="text-muted-foreground">🔧 {m.providerName}</span>}
                            {m.mileageAtService && <span className="text-muted-foreground">📏 {formatNumber(m.mileageAtService)} km</span>}
                            {m.costHT && <span className="text-muted-foreground">💰 {formatMAD(m.costHT)} HT</span>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Aucune maintenance enregistrée
                </p>
              )}
            </div>

            {/* Section AdBlue (si véhicule diesel avec AdBlue) */}
            {vehicle.hasAdBlue && (
              <div className="rounded-lg border-2 border-info/25 bg-info/10 p-4">
                <h4 className="h-data-2 mb-3 flex items-center gap-2 text-info">
                  <FlaskConical className="h-4 w-4" /> Suivi AdBlue (par kilométrage)
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
                  <div className="rounded-md border border-info/25 bg-white p-3 dark:border-info/30 dark:bg-card">
                    <p className="h-eyebrow">Dernier remplissage</p>
                    <p className="h-amount-md mt-1 tabular-nums">{vehicle.lastAdBlueFillMileage ? `${formatNumber(vehicle.lastAdBlueFillMileage)} km` : "—"}</p>
                  </div>
                  <div className="rounded-md border border-info/25 bg-white p-3 dark:border-info/30 dark:bg-card">
                    <p className="h-eyebrow">Intervalle configuré</p>
                    <p className="h-amount-md mt-1 tabular-nums text-info">
                      {vehicle.adBlueIntervalKm ? `${formatNumber(vehicle.adBlueIntervalKm)} km` : "10 000 km"}
                    </p>
                  </div>
                  <div className="rounded-md border border-info/25 bg-white p-3 dark:border-info/30 dark:bg-card">
                    <p className="h-eyebrow">Km parcourus</p>
                    <p className="h-amount-md mt-1 tabular-nums">
                      {vehicle.lastAdBlueFillMileage ? `${formatNumber(vehicle.mileage - vehicle.lastAdBlueFillMileage)} km` : "—"}
                    </p>
                  </div>
                  <div className={cn(
                    "rounded-md border p-3",
                    vehicle.lastAdBlueFillMileage && (vehicle.mileage - vehicle.lastAdBlueFillMileage) >= (vehicle.adBlueIntervalKm || 10000)
                      ? "border-brand-border bg-brand-soft dark:border-brand/40 dark:bg-brand-soft/30"
                      : vehicle.lastAdBlueFillMileage && ((vehicle.adBlueIntervalKm || 10000) - (vehicle.mileage - vehicle.lastAdBlueFillMileage)) <= 500
                      ? "border-warning/30 bg-warning/10 dark:border-warning/30 dark:bg-warning/15"
                      : "border-success/25 bg-success/10 dark:border-success/30 dark:bg-success/15"
                  )}>
                    <p className="h-eyebrow">Reste avant seuil</p>
                    {(() => {
                      const interval = vehicle.adBlueIntervalKm || 10000;
                      const kmSince = vehicle.lastAdBlueFillMileage ? (vehicle.mileage - vehicle.lastAdBlueFillMileage) : 0;
                      const remaining = interval - kmSince;
                      const isOverdue = remaining <= 0;
                      const isSoon = remaining > 0 && remaining <= 500;
                      return (
                        <p className={cn(
                          "mt-1 text-sm font-bold",
                          isOverdue ? "text-brand" : isSoon ? "text-warning" : "text-success"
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
                  L'AdBlue est obligatoire sur les diesel modernes (Euro 6). Le remplissage se déclenche automatiquement quand le véhicule atteint <strong className="font-semibold tabular-nums">{formatNumber(vehicle.adBlueIntervalKm || 10000)} km</strong> parcourus depuis le dernier remplissage.
                </p>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          <Button variant="destructive" size="sm" className="gap-1.5" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Supprimer
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" /> Modifier
          </Button>
          <Button size="sm" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoTile({ icon: Icon, label, value }: { icon: typeof Fuel; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="h-eyebrow flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="h-data-2 mt-1.5">{value}</p>
    </div>
  );
}

function DocumentTile({ icon: Icon, label, date, critical }: { icon: typeof ShieldCheck; label: string; date?: Date | string | null; critical?: boolean }) {
  const days = daysUntil(date);
  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-3">
      <div className="flex items-center gap-3">
        <div className={cn(
          "flex h-9 w-9 items-center justify-center rounded-lg",
          days !== null && days <= 30 ? "bg-warning/10" : "bg-muted"
        )}>
          <Icon className={cn("h-4 w-4", days !== null && days <= 30 ? "text-warning" : "text-muted-foreground")} />
        </div>
        <div>
          <p className="h-data-2">{label}</p>
          <p className="h-meta mt-0.5 tabular-nums">
            {date ? `Échéance : ${formatDate(date)}` : "Non renseigné"}
          </p>
        </div>
      </div>
      {days !== null && (
        <span className={cn("status-chip h-badge", urgencyClass(days))}>
          {urgencyLabel(days)}
        </span>
      )}
    </div>
  );
}

// =================== Formulaire création/édition ===================
function VehicleFormDialog({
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
  const [saving, setSaving] = useState(false);
  const isEdit = !!vehicle;
  // Photo contrôlée par React (plus de manipulation DOM via getElementById).
  // On ne renvoie `imageUrl` au serveur QUE s'il a changé : sinon, l'édition
  // d'un simple champ ré-expédierait d'anciennes photos lourdes en base64
  // (au-delà des limites de payload → HTTP 413 silencieux).
  const initialPhoto = vehicle?.imageUrl || "";
  const [photoDataUrl, setPhotoDataUrl] = useState(initialPhoto);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data: Record<string, string> = {};
    for (const [key, value] of formData.entries()) {
      if (typeof value === "string") data[key] = value;
    }
    delete data.imageUrl;
    if (photoDataUrl !== initialPhoto) {
      data.imageUrl = photoDataUrl; // "" = retirer la photo
    }

    try {
      const url = isEdit ? `/api/vehicles/${vehicle!.id}` : "/api/vehicles";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success(isEdit ? "Véhicule modifié" : "Véhicule ajouté");
        onSaved();
        return;
      }
      let message = "Erreur lors de l'enregistrement";
      if (res.status === 413) {
        message =
          "Image trop volumineuse pour être envoyée. Choisissez une photo plus légère (elle sera automatiquement compressée).";
      } else {
        try {
          const err = await res.json();
          if (err?.error) message = err.error;
        } catch {
          /* réponse non-JSON (proxy / plateforme) : message par défaut */
        }
      }
      toast.error(message);
    } catch {
      toast.error(
        "Erreur réseau : l'enregistrement n'a pas abouti. Vérifiez votre connexion et réessayez.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier le véhicule" : "Ajouter un véhicule"}</DialogTitle>
          <DialogDescription>
            Renseignez les informations et les documents du véhicule
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          {/* Identification */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="plate">Immatriculation *</Label>
              <Input id="plate" name="plate" required defaultValue={vehicle?.plate} placeholder="12345-A-6" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vin">VIN / Châssis</Label>
              <Input id="vin" name="vin" defaultValue={vehicle?.vin || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="brand">Marque *</Label>
              <Input id="brand" name="brand" required defaultValue={vehicle?.brand} placeholder="Dacia" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="model">Modèle *</Label>
              <Input id="model" name="model" required defaultValue={vehicle?.model} placeholder="Logan" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="year">Année *</Label>
              <Input id="year" name="year" type="number" required defaultValue={vehicle?.year || new Date().getFullYear()} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color">Couleur</Label>
              <Input id="color" name="color" defaultValue={vehicle?.color || ""} placeholder="Blanc" />
            </div>
          </div>

          {/* Catégorie et statut */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="categoryId">Catégorie *</Label>
              <Select name="categoryId" defaultValue={vehicle?.categoryId || categories[0]?.id}>
                <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name} — {formatMAD(c.basePriceDay)}/j</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status">Statut</Label>
              <Select name="status" defaultValue={vehicle?.status || "available"}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(VEHICLE_STATUS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Caractéristiques */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="fuelType">Carburant</Label>
              <Select name="fuelType" defaultValue={vehicle?.fuelType || "essence"}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(FUEL_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="transmission">Boîte</Label>
              <Select name="transmission" defaultValue={vehicle?.transmission || "manuelle"}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TRANSMISSION_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="seats">Places</Label>
              <Input id="seats" name="seats" type="number" defaultValue={vehicle?.seats || 5} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doors">Portes</Label>
              <Input id="doors" name="doors" type="number" defaultValue={vehicle?.doors || 5} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mileage">Kilométrage</Label>
              <Input id="mileage" name="mileage" type="number" defaultValue={vehicle?.mileage || 0} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vehicle-photo-file">Photo du véhicule</Label>
              <VehiclePhotoInput
                id="vehicle-photo-file"
                initialPhoto={initialPhoto}
                onChange={setPhotoDataUrl}
              />
            </div>
          </div>

          {/* Documents */}
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Documents & échéances</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="insuranceExpiry" className="text-xs">Assurance</Label>
                <Input id="insuranceExpiry" name="insuranceExpiry" type="date" defaultValue={vehicle?.insuranceExpiry ? new Date(vehicle.insuranceExpiry).toISOString().split("T")[0] : ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="technicalInspection" className="text-xs">Visite technique</Label>
                <Input id="technicalInspection" name="technicalInspection" type="date" defaultValue={vehicle?.technicalInspection ? new Date(vehicle.technicalInspection).toISOString().split("T")[0] : ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vignetteExpiry" className="text-xs">Vignette</Label>
                <Input id="vignetteExpiry" name="vignetteExpiry" type="date" defaultValue={vehicle?.vignetteExpiry ? new Date(vehicle.vignetteExpiry).toISOString().split("T")[0] : ""} />
              </div>
            </div>
          </div>

          {/* AdBlue (si véhicule diesel) */}
          <div className="rounded-lg border border-info/25 bg-info/10 p-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-info">Configuration AdBlue (véhicules diesel)</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="hasAdBlue" className="text-xs">AdBlue actif</Label>
                <select id="hasAdBlue" name="hasAdBlue" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue={vehicle?.hasAdBlue ? "true" : "false"}>
                  <option value="false">Non</option>
                  <option value="true">Oui</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adBlueIntervalKm" className="text-xs">Intervalle (km)</Label>
                <Input id="adBlueIntervalKm" name="adBlueIntervalKm" type="number" defaultValue={vehicle?.adBlueIntervalKm || 10000} placeholder="10000" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastAdBlueFillMileage" className="text-xs">Dernier remplissage (km)</Label>
                <Input id="lastAdBlueFillMileage" name="lastAdBlueFillMileage" type="number" defaultValue={vehicle?.lastAdBlueFillMileage || ""} placeholder="0" />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Le système générera automatiquement une maintenance quand le véhicule aura parcouru l'intervalle configuré depuis le dernier remplissage.
            </p>
          </div>

          {/* Achat */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="purchaseDate">Date d'achat</Label>
              <Input id="purchaseDate" name="purchaseDate" type="date" defaultValue={vehicle?.purchaseDate ? new Date(vehicle.purchaseDate).toISOString().split("T")[0] : ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="purchasePrice">Prix d'achat (MAD)</Label>
              <Input id="purchasePrice" name="purchasePrice" type="number" defaultValue={vehicle?.purchasePrice || ""} />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={saving} variant="brand">
              {saving ? "Enregistrement..." : isEdit ? "Enregistrer" : "Ajouter"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HistoryStat({ label, value, icon: Icon, color, bg }: { label: string; value: string; icon: typeof Calendar; color: string; bg: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="h-eyebrow">{label}</p>
          <p className="h-amount-md mt-1 truncate">{value}</p>
        </div>
        <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", bg)}>
          <Icon className={cn("h-3.5 w-3.5", color)} />
        </div>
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
// La photo est automatiquement recompressée (canvas → JPEG ≤ 1600 px) avant
// d'être stockée : les formats exotiques (HEIC, WebP, PNG…) sont normalisés et
// le data URL reste petit (fin des refus HTTP 413 liés à la taille du payload).
function VehiclePhotoInput({
  id = "vehicle-photo-file",
  initialPhoto,
  onChange,
}: {
  id?: string;
  initialPhoto: string;
  onChange: (dataUrl: string) => void;
}) {
  const [photo, setPhoto] = useState(initialPhoto);
  const [processing, setProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    if (!processing) inputRef.current?.click();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    // Réinitialiser la valeur : permet de re-sélectionner le même fichier
    // (sinon l'événement `change` ne se déclenche plus) et libère la référence.
    input.value = "";
    if (!file || processing) return;
    if (file.size > VEHICLE_PHOTO_MAX_INPUT_BYTES) {
      toast.error(
        `Image trop volumineuse (max ${Math.round(VEHICLE_PHOTO_MAX_INPUT_BYTES / 1_000_000)} Mo)`,
      );
      return;
    }
    setProcessing(true);
    try {
      const dataUrl = await readAndCompressVehiclePhoto(file);
      setPhoto(dataUrl);
      onChange(dataUrl);
    } catch (err) {
      toast.error(
        err instanceof VehiclePhotoError
          ? err.message
          : "Impossible de lire cette image",
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      {photo ? (
        <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-border">
          <img src={photo} alt="Véhicule" className="h-full w-full object-cover" />
          <button
            type="button"
            aria-label="Retirer la photo"
            title="Retirer la photo"
            onClick={() => { setPhoto(""); onChange(""); }}
            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          aria-label="Importer une photo du véhicule"
          className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/30 transition-colors hover:border-primary/40 hover:bg-muted/50"
        >
          <Car className="h-6 w-6 text-muted-foreground/40" />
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
        <Upload className="h-3.5 w-3.5" />
        {processing ? "Traitement…" : photo ? "Changer" : "Importer"}
      </Button>
    </div>
  );
}

// ============ Composant: Dépenses véhicule ============
const EXPENSE_TYPES: Record<string, { label: string; icon: typeof Fuel }> = {
  fuel: { label: "Carburant", icon: Fuel },
  insurance: { label: "Assurance", icon: ShieldCheck },
  maintenance: { label: "Maintenance", icon: Wrench },
  repair: { label: "Réparation", icon: Wrench },
  registration: { label: "Immatriculation", icon: FileText },
  parking: { label: "Parking", icon: Car },
  toll: { label: "Péage", icon: Receipt },
  other: { label: "Autre", icon: Receipt },
};

function VehicleExpenses({ vehicleId }: { vehicleId: string }) {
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

  useEffect(() => { loadData(); }, [loadData]);

  const handleDelete = async (expenseId: string) => {
    if (!confirm("Supprimer cette dépense ?")) return;
    await fetch(`/api/vehicles/${vehicleId}/expenses?expenseId=${expenseId}`, { method: "DELETE" });
    toast.success("Dépense supprimée");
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
    if (res.ok) { toast.success("Dépense ajoutée"); setShowForm(false); loadData(); }
    else { toast.error("Erreur"); }
  };

  if (loading) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-lg border border-border p-2.5 sm:p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Total dépenses HT</p>
          <p className="mt-1 text-lg font-bold text-brand">{formatMAD(stats.totalHT)}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Total TTC</p>
          <p className="mt-1 text-lg font-bold text-brand">{formatMAD(stats.totalTTC)}</p>
        </div>
        <div className="rounded-lg border border-border p-3">
          <p className="text-[10px] uppercase text-muted-foreground">Nombre</p>
          <p className="mt-1 text-lg font-bold">{stats.count}</p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-2 text-sm font-medium">
          <TrendingDown className="h-4 w-4 text-brand" /> Dépenses ({expenses.length})
        </h4>
        <Button size="sm" onClick={() => setShowForm(!showForm)} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Ajouter
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-border p-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="exp-type">Type</Label>
              <select id="exp-type" name="type" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue="fuel">
                {Object.entries(EXPENSE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-title">Titre *</Label>
              <Input id="exp-title" name="title" required placeholder="Plein de carburant" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-amount">Montant HT (MAD) *</Label>
              <Input id="exp-amount" name="amountHT" type="number" required placeholder="500" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-date">Date</Label>
              <Input id="exp-date" name="expenseDate" type="date" required defaultValue={new Date().toISOString().split("T")[0]} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-vendor">Fournisseur</Label>
              <Input id="exp-vendor" name="vendor" placeholder="Shell Casablanca" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-tva">Taux TVA</Label>
              <select id="exp-tva" name="tvaRate" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" defaultValue="0.2">
                <option value="0.2">20%</option>
                <option value="0.14">14%</option>
                <option value="0.1">10%</option>
                <option value="0.07">7%</option>
                <option value="0">0%</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-desc">Description</Label>
            <Textarea id="exp-desc" name="description" rows={2} placeholder="Détails..." />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>Annuler</Button>
            <Button type="submit" size="sm">Enregistrer</Button>
          </div>
        </form>
      )}

      {expenses.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Aucune dépense enregistrée
        </p>
      ) : (
        <div className="max-h-80 space-y-2 overflow-y-auto scrollbar-thin pr-1">
          {expenses.map((e) => {
            const type = EXPENSE_TYPES[e.type as keyof typeof EXPENSE_TYPES];
            return (
              <div key={e.id} className="flex items-center gap-3 rounded-lg border border-border/60 p-3 hover:bg-muted/40">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft">
                  {type && <type.icon className="h-4 w-4 text-brand" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{e.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {type?.label} · {formatDate(e.expenseDate)}{e.vendor ? ` · ${e.vendor}` : ""}
                  </p>
                  {e.description && <p className="mt-0.5 text-[11px] text-muted-foreground">{e.description}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-brand">{formatMAD(e.amountTTC)}</p>
                  <p className="text-[10px] text-muted-foreground">HT {formatMAD(e.amountHT)} + TVA {formatMAD(e.tvaAmount)}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-brand" onClick={() => handleDelete(e.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
