"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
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
import { IconTile } from "@/components/shared/icon-tile";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { toast } from "@/lib/sonner-util";
import { emitCountersRefresh } from "@/lib/refresh-bus";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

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

// Un type d'intervention = un nom sémantique du registre d'icônes.
const TYPE_ICONS: Record<string, AppIconName> = {
  oil_change: "fluid",
  adblue: "adblue",
  tires: "tyre",
  brakes: "brakes",
  technical_inspection: "checklist-done",
  insurance_renewal: "security",
  vignette: "receipt",
  repair: "maintenance",
  other: "settings",
};

export function MaintenanceView() {
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Onglet actif : le seul filtre de la page (le select ancien est retiré).
  const [tab, setTab] = useState<"todo" | "progress" | "history">("todo");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<MaintenanceRecord | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);

  // Charge UNE FOIS toutes les maintenances (sans filtre serveur) : les
  // compteurs des onglets et la liste de l'onglet actif dérivent des mêmes
  // données, aucune requête supplémentaire, aucune duplication.
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resRes, vehRes] = await Promise.all([
        fetch("/api/maintenance"),
        fetch("/api/vehicles"),
      ]);
      if (resRes.ok) setRecords(await resRes.json());
      if (vehRes.ok) setVehicles(await vehRes.json());
    } finally {
      setLoading(false);
    }
  }, []);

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
  };  // Dérivations — memo : compteur par onglet, section "EN RETARD", filtre
  //
  // Analyse dérivée — compteur par onglet, section "EN RETARD" et filtre
  // de recherche.
  const byStatus = useMemo(
    () => ({
      todo: records.filter(r => r.status === "scheduled"),
      progress: records.filter(r => r.status === "in_progress"),
      history: records.filter(r => r.status === "completed" || r.status === "cancelled"),
    }),
    [records]
  );

  const overdueRecords = useMemo(
    () => byStatus.todo.filter(r => {
      const d = daysUntil(r.scheduledDate);
      return d !== null && d < 0;
    }),
    [byStatus.todo]
  );

  // Liste de l'onglet actif après le filtre de recherche.
  const visibleRecords = useMemo(() => {
    const base = byStatus[tab] ?? [];
    if (!search) return base;
    const s = search.toLowerCase();
    return base.filter(r =>
      r.title.toLowerCase().includes(s) ||
      r.vehicle.brand.toLowerCase().includes(s) ||
      r.vehicle.model.toLowerCase().includes(s) ||
      r.vehicle.plate.toLowerCase().includes(s) ||
      r.providerName?.toLowerCase().includes(s)
    );
  }, [byStatus, tab, search]);

  return (
    <div className="space-y-4">
      {/* En-tête — « Planifier une maintenance » = bouton principal,
          « Vérifier AdBlue » = secondaire outline blanc. Mêmes handlers. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">Maintenance</h1>
          <p className="h-subtitle">
            Planning et historique des interventions sur la flotte
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            onClick={() => { setEditing(null); setShowForm(true); }}
            className="h-10 rounded-full gap-2 bg-[#2563EB] px-4 text-white hover:bg-[#1D4ED8]"
            variant="brand"
          >
            <AppIcon name="add" size="sm" /> Planifier une maintenance
          </Button>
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
            className="h-10 rounded-full gap-2 border border-[#E5EAF2] bg-white px-4 text-[#0F172A] hover:bg-[#F6F8FB]"
          >
            <AppIcon name="adblue" size="sm" /> Vérifier AdBlue
          </Button>
        </div>
      </div>

      {/* Onglets — le seul filtre de la page. Compteur dans chaque onglet,
          point rouge sur « À faire » s'il y a des retards.
          Aucune barre de défilement : les onglets tiennent sur un écran 360 px. */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            { id: "todo", label: "À faire", count: byStatus.todo.length, dot: overdueRecords.length > 0 },
            { id: "progress", label: "En cours", count: byStatus.progress.length, dot: false },
            { id: "history", label: "Historique", count: byStatus.history.length, dot: false },
          ] as const
        ).map(({ id, label, count, dot }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cn(
              "relative flex h-10 flex-col items-center justify-center rounded-xl border text-xs transition-colors",
              tab === id
                ? "border-[#2563EB] bg-[#2563EB]/5 font-semibold text-[#0F172A]"
                : "border-[#E5EAF2] bg-[#FFFFFF] text-[#64748B] hover:bg-[#F6F8FB]"
            )}
          >
            <span className="flex items-center gap-1.5">
              <span className="truncate">{label}</span>
              <span className={cn("font-semibold tabular-nums", tab === id ? "text-[#2563EB]" : "text-[#64748B]")}>{count}</span>
              {dot && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DC2626]" />}
            </span>
          </button>
        ))}
      </div>

      {/* Recherche — même style que la page Flotte (h-11 + bouton filtre
          de même style au droit de la barre ; les onglets restent les seuls
          filtres réels, le bouton est décoratif conservé en ancre visuelle). */}
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Rechercher (titre, véhicule, prestataire)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 rounded-xl border border-[#E5EAF2] bg-white ps-9"
          />
        </div>
        <button
          type="button"
          aria-label="Filtres"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5EAF2] bg-white text-[#64748B] transition-colors hover:bg-[#F6F8FB]"
        >
          <AppIcon name="filter" tone="neutral" size="sm" />
        </button>
      </div>

      {/* Section EN RETARD (n) — la bannière-bulle est supprimée, l'information
          reste comme section-scoped, non remontante et sans double lecture. */}
      {!loading && tab === "todo" && overdueRecords.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#DC2626]">
            <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
            EN RETARD ({overdueRecords.length})
          </p>
          <div className="space-y-3">
            {overdueRecords.map((r) => (
              <MaintenanceCard key={r.id} record={r} onClick={() => setSelected(r)} />
            ))}
          </div>
        </div>
      )}

      {/* Liste — cartes rounded-2xl sans ombre, filet gauche droit + pastilles */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : visibleRecords.length === 0 ? (
        <Card className="p-12 text-center">
          <AppIcon name="maintenance" tone="neutral" size="xl" className="mx-auto mb-3" />
          <p className="text-sm font-medium">Aucune maintenance planifiée</p>
          <p className="mt-1 text-xs text-muted-foreground">Planifiez une intervention pour commencer</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleRecords.map((r) => (
            <MaintenanceCard
              key={r.id}
              record={r}
              onClick={() => setSelected(r)}
            />
          ))}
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

// ============ Cartes — structure 3 lignes + filet gauche + pastilles ============
function MaintenanceCard({ record, onClick }: { record: MaintenanceRecord; onClick: () => void }) {
  const r = record;
  const status = MAINTENANCE_STATUS[r.status as keyof typeof MAINTENANCE_STATUS];
  const days = daysUntil(r.scheduledDate);
  const isOverdue = days !== null && days < 0 && r.status !== "completed" && r.status !== "cancelled";
  const overDays = isOverdue && days !== null ? Math.abs(days) : 0;
  // Filet : rouge si en retard ; orange si prévu sous 7 jours ; aucun sinon.
  const filet = isOverdue ? "danger" : days !== null && days >= 0 && days <= 7 ? "warn" : "none";

  return (
    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
      <div
        data-filet={filet}
        onClick={onClick}
        className={cn(
          "maint-card cursor-pointer rounded-2xl border border-[#E5EAF2] bg-white p-4 transition-colors hover:bg-[#F6F8FB]",
          filet === "none" && "!border-l-[#E5EAF2]"
        )}
      >
        {/* Ligne 1 — titre + pastille de statut */}
        <div className="flex items-start justify-between gap-2">
          <span className="h-data-1 min-w-0 truncate text-[#0F172A]">{r.title}</span>
          {isOverdue ? (
            <span className="inline-flex shrink-0 items-center rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-[#DC2626]">
              En retard de {overDays} j
            </span>
          ) : status ? (
            <span className={cn("status-chip h-badge shrink-0", status.color)}>
              <span className="status-dot" />
              {status.label}
            </span>
          ) : null}
        </div>

        {/* Ligne 2 — véhicule + plaque (pastille, pas de mono) */}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#0F172A]">
          <span className="truncate font-medium">{r.vehicle.brand} {r.vehicle.model}</span>
          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tracking-wide text-[#475569]">
            {r.vehicle.plate}
          </span>
        </p>

        {/* Ligne 3 — date · prestataire à gauche ; montant à droite */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="h-meta flex min-w-0 flex-wrap items-center gap-x-1.5 text-[#64748B]">
            <span className="tabular-nums">{formatDate(r.scheduledDate)}</span>
            {r.providerName && (<><span className="text-[#C4CBC8]">·</span><span className="truncate">{r.providerName}</span></>)}
          </p>
          {r.costHT ? (
            <span className="shrink-0 text-sm font-semibold tabular-nums text-[#0F172A]">{formatMAD(r.costHT)}</span>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value, icon, tone }: { label: string; value: number; icon: AppIconName; tone: "info" | "warning" | "success" | "danger" }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="h-eyebrow">{label}</p>
          <p className="h-amount-xl mt-1.5 tabular-nums">{value}</p>
        </div>
        <IconTile name={icon} tone={tone} />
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
  const typeIcon = TYPE_ICONS[r.type] ?? "maintenance";
  const days = daysUntil(r.scheduledDate);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <IconTile name={typeIcon} tone="neutral" />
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
                <AppIcon name="calendar" size="sm" /> Date prévue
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
                <AppIcon name="success" size="sm" /> Date de réalisation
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
              <AppIcon name="maintenance" size="sm" /> Démarrer
            </Button>
          )}
          {(r.status === "scheduled" || r.status === "in_progress") && (
            <Button size="sm" className="gap-1.5 bg-success hover:bg-success" onClick={() => onStatusChange("completed")}>
              <AppIcon name="success" size="sm" /> Marquer terminée
            </Button>
          )}
        </div>

        {/* Même hiérarchie d'actions que les autres fiches détail :
            « Supprimer » en contour danger à gauche, « Fermer » neutre,
            « Modifier » en action forte neutre. */}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <AppIcon name="delete" size="sm" /> Supprimer
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
            <Button variant="ink" size="sm" className="gap-1.5" onClick={onEdit}>
              <AppIcon name="edit" size="sm" /> Modifier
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
