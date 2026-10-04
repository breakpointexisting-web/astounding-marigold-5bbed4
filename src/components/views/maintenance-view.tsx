"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Wrench,
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  Car,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Receipt,
  Droplet,
  Disc,
  Disc3,
  ClipboardCheck,
  ShieldCheck,
  Settings,
  ChevronRight,
  FlaskConical,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatNumber, formatDate, daysUntil, urgencyClass, urgencyLabel } from "@/lib/format";
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES } from "@/lib/constants";
import { MaintenanceTypeChip } from "@/components/shared/badges";
import { IconTile, IndicatorIcon } from "@/components/shared/icon-tile";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { toast } from "@/lib/sonner-util";
import { emitCountersRefresh } from "@/lib/refresh-bus";

interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  type: string;
  title: string;
  description?: string | null;
  scheduledDate: string;
  completedDate?: string | null;
  status: string;
  costHT?: number | null;
  providerName?: string | null;
  mileageAtService?: number | null;
  createdAt: string;
  vehicle: { id: string; brand: string; model: string; plate: string; year: number; category: { name: string } };
}

const TYPE_ICONS: Record<string, typeof Wrench> = {
  oil_change: Droplet,
  adblue: FlaskConical,
  tires: Disc,
  brakes: Disc3,
  technical_inspection: ClipboardCheck,
  insurance_renewal: ShieldCheck,
  vignette: Receipt,
  repair: Wrench,
  other: Settings,
};

export function MaintenanceView() {
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<MaintenanceRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);

    try {
      const [resRes, vehRes] = await Promise.all([
        fetch(`/api/maintenance?${params.toString()}`),
        fetch("/api/vehicles"),
      ]);
      if (resRes.ok) {
        let data: MaintenanceRecord[] = await resRes.json();
        if (search) {
          const s = search.toLowerCase();
          data = data.filter(r =>
            r.title.toLowerCase().includes(s) ||
            r.vehicle.brand.toLowerCase().includes(s) ||
            r.vehicle.model.toLowerCase().includes(s) ||
            r.vehicle.plate.toLowerCase().includes(s) ||
            r.providerName?.toLowerCase().includes(s)
          );
        }
        setRecords(data);
      }
      if (vehRes.ok) setVehicles(await vehRes.json());
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer cet enregistrement de maintenance ?")) return;
    const res = await fetch(`/api/maintenance/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Enregistrement supprimé");
      setSelected(null);
      loadData();
      emitCountersRefresh();
    } else {
      // Avant : échec totalement silencieux (session expirée, 403 CSRF,
      // erreur serveur…) — l'utilisateur croyait l'action faite.
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || `Suppression refusée (HTTP ${res.status})`);
    }
  };

  const handleStatusChange = async (r: MaintenanceRecord, newStatus: string) => {
    const body: any = { status: newStatus };
    if (newStatus === "completed") body.completedDate = new Date().toISOString();
    const res = await fetch(`/api/maintenance/${r.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      toast.success("Statut mis à jour");
      const updated = await res.json();
      setSelected(updated);
      loadData();
      // Les compteurs (cloche, tableau de bord) baissent immédiatement.
      emitCountersRefresh();
    } else {
      // Avant : échec totalement silencieux — cause typique du « compteur
      // qui ne bouge jamais » alors qu'on croit avoir terminé la maintenance.
      const err = await res.json().catch(() => ({}));
      toast.error(err.error || `Mise à jour refusée (HTTP ${res.status})`);
    }
  };

  // Stats
  const stats = {
    total: records.length,
    scheduled: records.filter(r => r.status === "scheduled").length,
    inProgress: records.filter(r => r.status === "in_progress").length,
    completed: records.filter(r => r.status === "completed").length,
    overdue: records.filter(r => {
      const d = daysUntil(r.scheduledDate);
      return d !== null && d < 0 && r.status !== "completed" && r.status !== "cancelled";
    }).length,
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">Maintenance</h1>
          <p className="h-subtitle">
            Planning et historique des interventions sur la flotte
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              const res = await fetch("/api/maintenance/check-adblue", { method: "POST" });
              if (res.ok) {
                const data = await res.json();
                if (data.created > 0) {
                  toast.success(`${data.created} maintenance(s) AdBlue générée(s) automatiquement`);
                  loadData();
                } else {
                  toast.info(`Aucune maintenance AdBlue à planifier (${data.checked} véhicules vérifiés)`);
                }
              }
            }}
            className="gap-2 border-info/30 text-info hover:bg-info/10"
          >
            <FlaskConical className="h-4 w-4" /> Vérifier AdBlue
          </Button>
          <Button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="gap-2"
            variant="brand"
          >
            <Plus className="h-4 w-4" /> Planifier une maintenance
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        <StatCard label="Planifiées" value={stats.scheduled} icon={Clock} tone="info" />
        <StatCard label="En cours" value={stats.inProgress} icon={Wrench} tone="warning" />
        <StatCard label="Terminées" value={stats.completed} icon={CheckCircle2} tone="success" />
        <StatCard label="En retard" value={stats.overdue} icon={AlertTriangle} tone="danger" />
      </div>

      {/* Filtres */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher (titre, véhicule, prestataire)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              {Object.entries(MAINTENANCE_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Liste */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <Card className="p-12 text-center">
          <Wrench className="mx-auto mb-3 h-10 w-10 text-n400" />
          <p className="text-sm font-medium">Aucune maintenance planifiée</p>
          <p className="mt-1 text-xs text-muted-foreground">Planifiez une intervention pour commencer</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {records.map((r) => {
            const type = MAINTENANCE_TYPES[r.type as keyof typeof MAINTENANCE_TYPES];
            const status = MAINTENANCE_STATUS[r.status as keyof typeof MAINTENANCE_STATUS];
            const Icon = TYPE_ICONS[r.type] || Wrench;
            const days = daysUntil(r.scheduledDate);
            const isOverdue = days !== null && days < 0 && r.status !== "completed" && r.status !== "cancelled";
            return (
              <motion.div key={r.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
                <Card
                  className={cn(
                    "cursor-pointer transition-colors hover:bg-surface-hover dark:hover:bg-muted/40",
                    isOverdue && "border-destructive/40"
                  )}
                  onClick={() => setSelected(r)}
                >
                  <CardContent className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
                    {/* IconTile type — ancre visuelle neutre ; rouge si retard */}
                    <IconTile icon={Icon} tone={isOverdue ? "danger" : "neutral"} className="h-12 w-12" />

                    {/* Infos */}
                    <div className="min-w-0 flex-1">
                      {/* N2 — la raison de l'intervention ressort immédiatement */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="h-data-1 truncate">{r.title}</span>
                        {status && (
                          <span className={cn("status-chip h-badge", status.color)}>
                            <span className="status-dot" />
                            {status.label}
                          </span>
                        )}
                        {isOverdue && (
                          <IndicatorIcon icon={AlertTriangle} label="Maintenance en retard" tone="danger" />
                        )}
                      </div>
                      {/* N3 — véhicule + plaque ; N5 — famille d'intervention */}
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 truncate">
                        <span className="h-data-2 truncate">{r.vehicle.brand} {r.vehicle.model}</span>
                        <span className="plate-chip">{r.vehicle.plate}</span>
                        <MaintenanceTypeChip type={r.type} />
                      </p>
                      {/* N4 — échéance, prestataire, coût */}
                      <p className="h-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Calendar className="h-3 w-3 shrink-0 text-n500" />
                        <span className="tabular-nums">{formatDate(r.scheduledDate)}</span>
                        {r.providerName && (<><span className="text-n400 hidden sm:inline">·</span><span>{r.providerName}</span></>)}
                        {r.costHT ? (<><span className="text-n400 hidden sm:inline">·</span><span className="h-amount-sm text-ink-soft">{formatMAD(r.costHT)} HT</span></>) : null}
                      </p>
                    </div>

                    {/* Échéance — visible aussi sur mobile */}
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {r.status !== "completed" && r.status !== "cancelled" && days !== null && (
                        <span className={cn("status-chip h-badge", urgencyClass(days))}>
                          {urgencyLabel(days)}
                        </span>
                      )}
                      {r.status === "completed" && r.completedDate && (
                        <span className="h-ref">Terminée le {formatDate(r.completedDate)}</span>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-n500" />
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Modales */}
      {showForm && (
        <MaintenanceFormDialog
          record={editing}
          vehicles={vehicles}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadData(); emitCountersRefresh(); }}
        />
      )}

      {selected && (
        <MaintenanceDetailDialog
          record={selected}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); setShowForm(true); }}
          onDelete={() => handleDelete(selected.id)}
          onStatusChange={(s) => handleStatusChange(selected, s)}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: number; icon: typeof Wrench; tone: "info" | "warning" | "success" | "danger" }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="h-eyebrow">{label}</p>
          <p className="h-amount-xl mt-1.5 tabular-nums">{value}</p>
        </div>
        <IconTile icon={Icon} tone={tone} />
      </div>
    </Card>
  );
}

function MaintenanceDetailDialog({
  record: r,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}: {
  record: MaintenanceRecord;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: string) => void;
}) {
  const type = MAINTENANCE_TYPES[r.type as keyof typeof MAINTENANCE_TYPES];
  const status = MAINTENANCE_STATUS[r.status as keyof typeof MAINTENANCE_STATUS];
  const Icon = TYPE_ICONS[r.type] || Wrench;
  const days = daysUntil(r.scheduledDate);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <IconTile icon={Icon} tone="neutral" className="h-12 w-12" />
              <div>
                <DialogTitle className="text-xl">{r.title}</DialogTitle>
                <DialogDescription className="mt-1.5 flex flex-wrap items-center gap-2">
                  <MaintenanceTypeChip type={r.type} />
                  {status && (
                    <span className={cn("status-chip h-badge", status.color)}>
                      <span className="status-dot" />
                      {status.label}
                    </span>
                  )}
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3">
          {/* Véhicule */}
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-muted">
                <VehicleImage
                  vehicle={r.vehicle}
                  alt={`${r.vehicle.brand} ${r.vehicle.model}`}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="h-data-1">{r.vehicle.brand} {r.vehicle.model}</p>
                <p className="h-meta mt-0.5"><span className="plate-chip mr-1.5">{r.vehicle.plate}</span>{r.vehicle.year} · {r.vehicle.category.name}</p>
              </div>
            </div>
          </Card>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="h-eyebrow flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" /> Date prévue
              </p>
              <p className="h-data-2 mt-1.5 tabular-nums">{formatDate(r.scheduledDate)}</p>
              {days !== null && r.status !== "completed" && r.status !== "cancelled" && (
                <span className={cn("status-chip h-badge mt-1.5", urgencyClass(days))}>
                  {urgencyLabel(days)}
                </span>
              )}
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="h-eyebrow flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Date de réalisation
              </p>
              <p className="h-data-2 mt-1.5 tabular-nums">{r.completedDate ? formatDate(r.completedDate) : "—"}</p>
            </div>
          </div>

          {/* Détails */}
          {r.description && (
            <div className="rounded-lg border border-border p-3">
              <p className="h-eyebrow">Description</p>
              <p className="h-data-2 mt-1.5 font-normal leading-relaxed text-ink-mute">{r.description}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {r.providerName && (
              <div className="rounded-lg border border-border p-3">
                <p className="h-eyebrow">Prestataire</p>
                <p className="h-data-2 mt-1.5">{r.providerName}</p>
              </div>
            )}
            {r.costHT && (
              <div className="rounded-lg border border-border p-3">
                <p className="h-eyebrow">Coût HT</p>
                <p className="h-amount-md mt-1.5">{formatMAD(r.costHT)}</p>
              </div>
            )}
            {r.mileageAtService && (
              <div className="rounded-lg border border-border p-3">
                <p className="h-eyebrow">Kilométrage</p>
                <p className="h-data-2 mt-1.5 tabular-nums">{formatNumber(r.mileageAtService)} km</p>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          {r.status === "scheduled" && (
            <Button size="sm" className="gap-1.5 bg-amber text-amber-foreground hover:bg-amber/85 dark:bg-warning dark:text-brand-foreground dark:hover:bg-warning/85" onClick={() => onStatusChange("in_progress")}>
              <Wrench className="h-3.5 w-3.5" /> Démarrer
            </Button>
          )}
          {(r.status === "scheduled" || r.status === "in_progress") && (
            <Button size="sm" className="gap-1.5 bg-success hover:bg-success" onClick={() => onStatusChange("completed")}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Marquer terminée
            </Button>
          )}
        </div>

        {/* Même hiérarchie d'actions que les autres fiches détail :
            « Supprimer » en contour danger à gauche, « Fermer » neutre,
            « Modifier » en action forte neutre. */}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" /> Supprimer
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
            <Button variant="ink" size="sm" className="gap-1.5" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" /> Modifier
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MaintenanceFormDialog({
  record,
  vehicles,
  onClose,
  onSaved,
}: {
  record: MaintenanceRecord | null;
  vehicles: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const isEdit = !!record;

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const url = isEdit ? `/api/maintenance/${record!.id}` : "/api/maintenance";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success(isEdit ? "Maintenance modifiée" : "Maintenance planifiée");
        onSaved();
      } else {
        const err = await res.json();
        toast.error(err.error || "Erreur");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la maintenance" : "Planifier une maintenance"}</DialogTitle>
          <DialogDescription>
            Renseignez les détails de l'intervention
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="vehicleId">Véhicule *</Label>
            <Select name="vehicleId" defaultValue={record?.vehicleId || ""}>
              <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
              <SelectContent>
                {vehicles.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.brand} {v.model} · {v.plate}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="type">Type d'intervention *</Label>
              <Select name="type" defaultValue={record?.type || "oil_change"}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(MAINTENANCE_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status">Statut</Label>
              <Select name="status" defaultValue={record?.status || "scheduled"}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(MAINTENANCE_STATUS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title">Titre *</Label>
            <Input id="title" name="title" required defaultValue={record?.title} placeholder="Vidange moteur" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" name="description" defaultValue={record?.description || ""} placeholder="Détails de l'intervention..." rows={3} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="scheduledDate">Date prévue *</Label>
              <Input id="scheduledDate" name="scheduledDate" type="date" required defaultValue={record ? new Date(record.scheduledDate).toISOString().split("T")[0] : new Date().toISOString().split("T")[0]} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="completedDate">Date de réalisation</Label>
              <Input id="completedDate" name="completedDate" type="date" defaultValue={record?.completedDate ? new Date(record.completedDate).toISOString().split("T")[0] : ""} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="costHT">Coût HT (MAD)</Label>
              <Input id="costHT" name="costHT" type="number" inputMode="decimal" defaultValue={record?.costHT || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mileageAtService">Kilométrage</Label>
              <Input id="mileageAtService" name="mileageAtService" type="number" inputMode="numeric" defaultValue={record?.mileageAtService || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="providerName">Prestataire</Label>
              <Input id="providerName" name="providerName" defaultValue={record?.providerName || ""} placeholder="Garage..." />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Enregistrement..." : isEdit ? "Enregistrer" : "Planifier"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
