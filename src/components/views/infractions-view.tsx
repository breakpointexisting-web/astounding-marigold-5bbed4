"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Search,
  Gauge,
  TrafficCone,
  SquareParking,
  CarFront,
  Weight,
  FileQuestion,
  HelpCircle,
  FileText,
  Calendar,
  AlertTriangle,
  ChevronRight,
  ChevronLeft,
  User,
  Landmark,
  ShieldAlert,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate, daysUntil, urgencyClass, urgencyLabel } from "@/lib/format";
import {
  INFRACTION_STATUSES,
  INFRACTION_STATUS_LABELS,
  INFRACTION_STATUS_COLORS,
  INFRACTION_TYPES,
  INFRACTION_TYPE_LABELS,
  type InfractionStatus,
  type InfractionType,
  clientDisplayName,
} from "@/lib/infractions";
import { toast } from "@/lib/sonner-util";
import { InfractionDetailDialog } from "@/components/views/infraction-detail-dialog";

type Tab =
  | "dashboard"
  | "vehicles"
  | "reservations"
  | "calendar"
  | "maintenance"
  | "clients"
  | "invoices"
  | "blacklist"
  | "settings"
  | "audit"
  | "infractions";

const TYPE_ICONS: Record<string, typeof Gauge> = {
  speeding: Gauge,
  red_light: AlertTriangle,
  parking: SquareParking,
  accident: CarFront,
  overload: Weight,
  document: FileText,
  other: HelpCircle,
};

interface InfractionItem {
  id: string;
  reference: string;
  status: string;
  type: string;
  description?: string | null;
  offenseDate: string;
  offenseLocation?: string | null;
  amount: number;
  amountPaid: number;
  paymentMethod?: string | null;
  paidAt?: string | null;
  paymentReference?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  vehicleId: string;
  driverClientId?: string | null;
  reservationId?: string | null;
  vehicle: { id: string; brand: string; model: string; plate: string; year: number };
  driverClient?: {
    id: string;
    type: string;
    firstName: string;
    lastName: string;
    companyName?: string | null;
    phone?: string | null;
    cin?: string | null;
  } | null;
  reservation?: { id: string; reference: string } | null;
  tasrihDeclaration?: {
    id: string;
    status: string;
    declaredAt?: string | null;
    reference?: string | null;
  } | null;
  _count?: { documents: number };
  lastAction?: { action: string; at: string; label: string } | null;
  createdAt: string;
  updatedAt: string;
}

const SORT_OPTIONS = [
  { value: "offenseDate:desc", label: "Date (récent → ancien)" },
  { value: "offenseDate:asc", label: "Date (ancien → récent)" },
  { value: "dueDate:asc", label: "Échéance (proche → lointaine)" },
  { value: "amount:desc", label: "Montant (haut → bas)" },
  { value: "status:asc", label: "Statut (A → Z)" },
  { value: "reference:asc", label: "Référence (A → Z)" },
];

export function InfractionsView({ onNavigate }: { onNavigate?: (tab: Tab) => void }) {
  const [items, setItems] = useState<InfractionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InfractionItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [role, setRole] = useState<string>("");

  // Filtres
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [driverFilter, setDriverFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState("offenseDate:desc");

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [kpis, setKpis] = useState<{
    toProcess: number;
    tasrihPending: number;
    inProgress: number;
    paymentPending: { count: number; remainingTotal: number };
    closed: number;
  } | null>(null);

  // Rôle de l'utilisateur (masquage des actions selon les droits API).
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) setRole(data.user.role);
        }
      } catch {}
    })();
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      params.set("sort", sort.split(":")[0]);
      params.set("dir", sort.split(":")[1] || "desc");
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (vehicleFilter !== "all") params.set("vehicleId", vehicleFilter);
      if (driverFilter !== "all") params.set("driverId", driverFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/infractions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, sort, statusFilter, vehicleFilter, driverFilter, fromDate, toDate, search]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  useEffect(() => {
    (async () => {
      try {
        const [vehRes, cliRes, dashRes] = await Promise.all([
          fetch("/api/vehicles"),
          fetch("/api/clients"),
          fetch("/api/dashboard"),
        ]);
        if (vehRes.ok) setVehicles(await vehRes.json());
        if (cliRes.ok) setClients(await cliRes.json());
        if (dashRes.ok) {
          const data = await dashRes.json();
          if (data?.infractions) setKpis(data.infractions);
        }
      } catch {}
    })();
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const canCreate = role === "admin" || role === "agent";
  const canPay = role === "admin" || role === "comptable";

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">Infractions</h1>
          <p className="h-subtitle">
            Contraventions de la flotte : dossiers, déclaration Tasrih Saeq et paiements
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setShowForm(true)} className="gap-2" variant="brand">
            <Plus className="h-4 w-4" /> Nouvelle infraction
          </Button>
        )}
      </div>

      {/* KPI (données réelles de la base, via /api/dashboard) */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="À traiter" value={kpis?.toProcess} icon={ShieldAlert} color="text-brand" bg="bg-brand-soft" />
        <KpiCard label="Tasrih en attente" value={kpis?.tasrihPending} icon={FileText} color="text-info" bg="bg-info/10" />
        <KpiCard label="En cours" value={kpis?.inProgress} icon={TrafficCone} color="text-warning" bg="bg-warning/10" />
        <KpiCard
          label="Paiements en attente"
          value={kpis?.paymentPending.count}
          sub={kpis?.paymentPending ? `${formatMAD(kpis.paymentPending.remainingTotal)} restants` : undefined}
          icon={Landmark}
          color="text-warning"
          bg="bg-warning/10"
        />
        <KpiCard label="Clôturées" value={kpis?.closed} icon={CheckIcon} color="text-success" bg="bg-success/10" />
      </div>

      {/* Filtres */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher (réf., véhicule, plaque, conducteur, contrat)..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger>
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              {INFRACTION_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{INFRACTION_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={vehicleFilter} onValueChange={(v) => { setVehicleFilter(v); setPage(1); }}>
            <SelectTrigger>
              <SelectValue placeholder="Véhicule" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les véhicules</SelectItem>
              {vehicles.map((v) => (
                <SelectItem key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={driverFilter} onValueChange={(v) => { setDriverFilter(v); setPage(1); }}>
            <SelectTrigger>
              <SelectValue placeholder="Conducteur" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les conducteurs</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>{clientDisplayName(c)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger>
              <SelectValue placeholder="Tri" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-4 xl:col-span-6">
            <Label className="text-xs text-muted-foreground">Période :</Label>
            <Input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} className="w-40" />
            <span className="text-xs text-muted-foreground">→</span>
            <Input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} className="w-40" />
            {(statusFilter !== "all" || vehicleFilter !== "all" || driverFilter !== "all" || fromDate || toDate || search) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatusFilter("all");
                  setVehicleFilter("all");
                  setDriverFilter("all");
                  setFromDate("");
                  setToDate("");
                  setSearch("");
                  setPage(1);
                }}
              >
                Réinitialiser
              </Button>
            )}
            <span className="ml-auto h-meta text-muted-foreground">
              {total} dossier{total > 1 ? "s" : ""}
            </span>
          </div>
        </div>
      </Card>

      {/* Liste */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center">
          <Gauge className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium">Aucune infraction</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {total === 0 ? "Enregistrez une contravention pour suivre son dossier" : "Aucun résultat pour ces filtres"}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((i) => (
            <InfractionCard key={i.id} infraction={i} onClick={() => setSelected(i)} canPay={canPay} onNavigate={onNavigate} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="h-meta text-muted-foreground">
            Page {page} / {totalPages} · {total} dossiers
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" /> Précédent
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Suivant <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Modales */}
      {showForm && (
        <InfractionFormDialog
          vehicles={vehicles}
          clients={clients}
          onClose={() => setShowForm(false)}
          onSaved={(created) => {
            setShowForm(false);
            loadData();
            if (created) setSelected(created);
          }}
        />
      )}

      {selected && (
        <InfractionDetailDialog
          initial={selected}
          role={role}
          onClose={() => setSelected(null)}
          onChanged={() => { loadData(); }}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
  bg,
}: {
  label: string;
  value?: number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bg: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="h-eyebrow truncate">{label}</p>
          <p className="h-amount-xl mt-1.5 tabular-nums">{value ?? "—"}</p>
          {sub && <p className="h-meta mt-0.5 truncate text-muted-foreground">{sub}</p>}
        </div>
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", bg)}>
          <Icon className={cn("h-4 w-4", color)} />
        </div>
      </div>
    </Card>
  );
}

function InfractionCard({
  infraction: i,
  onClick,
  canPay,
  onNavigate,
}: {
  infraction: InfractionItem;
  onClick: () => void;
  canPay: boolean;
  onNavigate?: (tab: Tab) => void;
}) {
  const Icon = TYPE_ICONS[i.type] || HelpCircle;
  const status = INFRACTION_STATUS_LABELS[i.status as InfractionStatus] || i.status;
  const statusColor = INFRACTION_STATUS_COLORS[i.status as InfractionStatus] || "bg-muted text-muted-foreground";
  const typeLabel = INFRACTION_TYPE_LABELS[i.type as InfractionType] || i.type;
  const days = i.dueDate ? daysUntil(i.dueDate) : null;
  const open = !["CLOSED", "CANCELLED", "PAID"].includes(i.status);
  const driver = i.driverClient;
  const remaining = i.amount - i.amountPaid;

  return (
    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
      <Card
        className="cursor-pointer transition-all hover:shadow-[0_8px_24px_-12px_rgba(10,10,10,0.16)] hover:border-foreground/15"
        onClick={onClick}
      >
        <div className="flex items-center gap-4 p-4">
          {/* Icône type */}
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-transparent bg-gradient-primary-soft dark:bg-accent/40">
            <Icon className="h-5 w-5 text-ink-mute" />
          </div>

          {/* Infos principales */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-ref">{i.reference}</span>
              <span className={cn("status-chip h-badge", statusColor)}>
                <span className="status-dot" />
                {status}
              </span>
              <span className="status-chip h-badge bg-muted text-muted-foreground">{typeLabel}</span>
              {i.driverClientId === null && open && (
                <span className="status-chip h-badge tone-danger">
                  <User className="h-3 w-3 shrink-0" /> Conducteur à identifier
                </span>
              )}
            </div>

            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="h-data-2 truncate">{i.vehicle.brand} {i.vehicle.model}</span>
              <span className="plate-chip">{i.vehicle.plate}</span>
              <span className="h-meta text-muted-foreground">
                {driver ? clientDisplayName(driver) : "—"}
              </span>
              {i.reservation && (
                <span className="h-meta text-muted-foreground">
                  · <span className="h-ref">{i.reservation.reference}</span>
                </span>
              )}
            </p>

            <p className="h-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Calendar className="h-3 w-3 shrink-0 text-muted-foreground/70" />
              <span className="tabular-nums">{formatDate(i.offenseDate)}</span>
              <span className="text-muted-foreground/50 hidden sm:inline">·</span>
              <span className={cn("h-amount-sm", remaining > 0 ? "text-ink-soft" : "text-success")}>
                {formatMAD(i.amount)}
                {i.amountPaid > 0 && remaining > 0 && (
                  <span className="text-muted-foreground"> · reste {formatMAD(remaining)}</span>
                )}
                {remaining <= 0 && i.amountPaid > 0 && <span className="text-success"> · soldée</span>}
              </span>
              {i.dueDate && open && (
                <>
                  <span className="text-muted-foreground/50 hidden sm:inline">·</span>
                  <span className="tabular-nums">échéance {formatDate(i.dueDate)}</span>
                </>
              )}
              {canPay && remaining > 0 && i.status === "PAYMENT_PENDING" && (
                <span className="status-chip h-badge bg-warning/15 text-warning">
                  {formatMAD(remaining)} à encaisser
                </span>
              )}
            </p>

            {i.lastAction && (
              <p className="h-meta mt-1 truncate text-muted-foreground/80">
                <span className="text-muted-foreground/50">Dernière action :</span> {i.lastAction.label}
              </p>
            )}
          </div>

          {/* Échéance + chevron */}
          <div className="hidden shrink-0 items-center gap-3 sm:flex">
            {i.dueDate && open && days !== null && (
              <span className={cn("status-chip h-badge", urgencyClass(days))}>{urgencyLabel(days)}</span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

function InfractionFormDialog({
  vehicles,
  clients,
  onClose,
  onSaved,
}: {
  vehicles: any[];
  clients: any[];
  onClose: () => void;
  onSaved: (created: InfractionItem | null) => void;
}) {
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const raw = Object.fromEntries(formData.entries());
    const str = (v: FormDataEntryValue | undefined) => (typeof v === "string" ? v : "");
    const data: Record<string, string> = {
      type: str(raw.type),
      description: str(raw.description),
      offenseDate: str(raw.offenseDate),
      offenseLocation: str(raw.offenseLocation),
      amount: str(raw.amount),
      dueDate: str(raw.dueDate),
      notes: str(raw.notes),
      vehicleId: str(raw.vehicleId),
      driverClientId: str(raw.driverClientId),
    };

    try {
      const res = await fetch("/api/infractions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: data.type,
          description: data.description || null,
          offenseDate: data.offenseDate ? new Date(data.offenseDate).toISOString() : undefined,
          offenseLocation: data.offenseLocation || null,
          amount: Number(data.amount),
          dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : null,
          notes: data.notes || null,
          vehicleId: data.vehicleId,
          driverClientId: data.driverClientId || null,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        if (created?.contractConfirmationRequired) {
          toast.warning(
            `Plusieurs contrats recouvrent la date : choisissez le contrat exact dans le dossier (${created.contractConfirmationRequired.length} candidats).`
          );
        }
        toast.success("Infraction enregistrée");
        onSaved(created?.infraction || null);
      } else {
        const err = await res.json();
        toast.error(err.error || "Erreur lors de la création");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>Nouvelle infraction</DialogTitle>
          <DialogDescription>
            Enregistrez la contravention : le contrat est détecté automatiquement à partir du
            véhicule et de la date (confirmation manuelle requise en cas d'ambiguïté).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type d'infraction *</Label>
              <Select name="type" defaultValue="speeding">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INFRACTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{INFRACTION_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Véhicule *</Label>
              <Select name="vehicleId" required>
                <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                <SelectContent>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Date et heure de l'infraction *</Label>
              <Input type="datetime-local" name="offenseDate" required defaultValue={new Date().toISOString().slice(0, 16)} />
            </div>
            <div className="space-y-1.5">
              <Label>Lieu</Label>
              <Input name="offenseLocation" placeholder="Route / ville / borne..." />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Montant (MAD) *</Label>
              <Input type="number" name="amount" min="0" required />
            </div>
            <div className="space-y-1.5">
              <Label>Échéance de paiement</Label>
              <Input type="date" name="dueDate" />
            </div>
            <div className="space-y-1.5">
              <Label>Conducteur (si identifié)</Label>
              <Select name="driverClientId">
                <SelectTrigger><SelectValue placeholder="À identifier" /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{clientDisplayName(c)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea name="description" rows={2} placeholder="Détails de la contravention..." />
          </div>

          <div className="space-y-1.5">
            <Label>Notes internes</Label>
            <Textarea name="notes" rows={2} placeholder="Contexte, observations..." />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={saving} className="bg-gradient-primary">
              {saving ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
