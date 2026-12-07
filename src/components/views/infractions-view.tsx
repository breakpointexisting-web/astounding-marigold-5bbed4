"use client";

import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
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
  INFRACTION_TYPES,
  INFRACTION_TYPE_LABELS,
  type InfractionStatus,
  type InfractionType,
  clientDisplayName,
} from "@/lib/infractions";
import { toast } from "@/lib/sonner-util";
import { InfractionDetailDialog } from "@/components/views/infraction-detail-dialog";
import { IconTile, IndicatorIcon } from "@/components/shared/icon-tile";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { KpiCard } from "@/components/shared/kpi-card";
import { StatusBadge } from "@/components/shared/badges";
import type { StatusTone } from "@/components/shared/icon-tile";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";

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

const TYPE_ICONS: Record<string, AppIconName> = {
  speeding: "mileage",
  red_light: "warning",
  parking: "parking",
  accident: "vehicle",
  overload: "weight",
  document: "document",
  other: "help",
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
  // Phase 3 — pièces actives (TasrihDocument, suppression logique exclue).
  _count?: { tasrihDocuments: number };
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

/* Statut infraction → ton du `StatusBadge` unique (phase 4, étape 10).
   Dérivé de `INFRACTION_STATUS_COLORS` (`lib/infractions.ts`, intouchable) :
   warning → warning, info → info, destructive → danger, success → success,
   muted → neutral. Valeurs affichées strictement identiques. */
const INFRACTION_STATUS_TONE: Record<string, StatusTone> = {
  NEW: "warning",
  DRIVER_IDENTIFICATION: "warning",
  TASRIH_PENDING: "info",
  TASRIH_DECLARED: "info",
  IN_REVIEW: "info",
  CONTESTED: "danger",
  PAYMENT_PENDING: "warning",
  PAID: "success",
  CLOSED: "neutral",
  CANCELLED: "neutral",
};

export function InfractionsView({ onNavigate }: { onNavigate?: (tab: Tab) => void }) {
  const { t: trUi } = useI18n();
  const [items, setItems] = useState<InfractionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<InfractionItem | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [role, setRole] = useState<string>("");
  // Restitution du focus (a11y) : le formulaire est démonté à la fermeture,
  // Radix ne peut donc pas restituer le focus tout seul — on mémorise le
  // déclencheur à l'ouverture et on y revient.
  const formTriggerRef = useRef<HTMLElement | null>(null);
  const captureFormTrigger = () => { formTriggerRef.current = document.activeElement as HTMLElement | null; };
  const closeForm = () => { setShowForm(false); requestAnimationFrame(() => formTriggerRef.current?.focus()); };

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

  const hasFilters = Boolean(search || fromDate || toDate || statusFilter !== "all" || vehicleFilter !== "all" || driverFilter !== "all");

  const latestRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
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
      if (!res.ok) throw new Error("Infractions indisponibles");
      {
        const data = await res.json();
        if (request !== latestRequest.current) return;
        setItems(data.items || []);
        setTotal(data.total || 0);
      }
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true); } finally {
      if (request === latestRequest.current) setLoading(false);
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

  const inspectStatus = (status: string, label: string) => (
    <button type="button" className="studio-status-link" aria-label={`Filtrer : ${label}`}
      aria-pressed={statusFilter === status}
      onClick={() => { setStatusFilter(statusFilter === status ? "all" : status); setPage(1); }}>
      {statusFilter === status ? "Effacer" : "Voir les dossiers"}
    </button>
  );
  const headerSubtitle = "Contraventions de la flotte : dossiers, déclaration Tasrih Saeq et paiements";
  const headerActions = canCreate ? <Button onClick={() => { captureFormTrigger(); setShowForm(true); }} className="w-full sm:w-auto" variant="brand"><AppIcon name="add" size="sm" /> {trUi("ui.nouvelle_infraction")}</Button> : undefined;

  return (
    <PageShell
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={trUi("nav.infractions")} subtitle={headerSubtitle} mobileActions={headerActions} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={trUi("nav.infractions")} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >

      {/* KPI (données réelles de la base, via /api/dashboard) */}
      {/* Hiérarchie « Le registre » : « À traiter » domine — pleine largeur
          sur mobile (`col-span-2`) + valeur rouge (ton danger) ; les 4 autres
          KPI restent au même niveau. Le `KpiCard` générique exige un
          `context` : seul « Paiements en attente » en a un dans les données
          (montant restant) — les 4 autres rendent une ligne vide, sans texte
          inventé (voir « À valider par moi » du rapport d'étape). */}
      <div className="dispatch-metrics grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label={trUi("ui.a_traiter")} value={kpis ? String(kpis.toProcess) : "—"} context="" icon="attention" tone="danger" className="col-span-2 md:col-span-1" />
        <KpiCard action={inspectStatus("TASRIH_PENDING", "Tasrih en attente")} label={trUi("ui.tasrih_en_attente")} value={kpis ? String(kpis.tasrihPending) : "—"} context="" icon="document" tone="info" />
        <KpiCard label={trUi("rstatus.active")} value={kpis ? String(kpis.inProgress) : "—"} context="" icon="cone" tone="warning" />
        <KpiCard
          action={inspectStatus("PAYMENT_PENDING", "Paiements en attente")}
          label={trUi("ui.paiements_en_attente")}
          value={kpis ? String(kpis.paymentPending.count) : "—"}
          context={kpis?.paymentPending ? `${formatMAD(kpis.paymentPending.remainingTotal)} restants` : ""}
          icon="bank"
          tone="warning"
        />
        <KpiCard action={inspectStatus("CLOSED", "Clôturées")} label={trUi("ui.cloturees")} value={kpis ? String(kpis.closed) : "—"} context="" icon="check" tone="success" />
      </div>

      {/* Filtres */}
      <FilterBar contentClassName="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative md:col-span-2">
            <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
            <Input
              id="infractions-search"
              aria-label={trUi("ui.rechercher_par_reference_vehicule_plaque_conducteur_ou_contr")}
              placeholder={trUi("ui.rechercher_ref_vehicule_plaque_conducteur_contrat")}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="ps-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-full min-w-0" aria-label={trUi("ui.filtrer_par_statut")}>
              <SelectValue placeholder={trUi("ui.statut")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_les_statuts")}</SelectItem>
              {INFRACTION_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{INFRACTION_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={vehicleFilter} onValueChange={(v) => { setVehicleFilter(v); setPage(1); }}>
            <SelectTrigger className="w-full min-w-0" aria-label={trUi("ui.filtrer_par_vehicule")}>
              <SelectValue placeholder={trUi("ui.vehicule")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_les_vehicules")}</SelectItem>
              {vehicles.map((v) => (
                <SelectItem key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={driverFilter} onValueChange={(v) => { setDriverFilter(v); setPage(1); }}>
            <SelectTrigger className="w-full min-w-0" aria-label={trUi("ui.filtrer_par_conducteur")}>
              <SelectValue placeholder={trUi("ui.conducteur")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_les_conducteurs")}</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>{clientDisplayName(c)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-full min-w-0" aria-label={trUi("ui.trier_la_liste")}>
              <SelectValue placeholder={trUi("ui.tri")} />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap items-center gap-2 md:col-span-2 xl:col-span-6">
            <Label className="text-xs text-muted-foreground">{trUi("ui.periode_b15708")}</Label>
            <Input type="date" id="infractions-from" aria-label={trUi("ui.debut_de_la_periode")} value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} className="w-36 max-w-full sm:w-40" />
            <AppIcon name="arrow-right" tone="neutral" size="sm" className="shrink-0" />
            <Input type="date" id="infractions-to" aria-label={trUi("ui.fin_de_la_periode")} value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} className="w-36 max-w-full sm:w-40" />
            {hasFilters && (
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
                {trUi("ui.reinitialiser")}
              </Button>
            )}
            {!loading && !loadError && <span role="status" className="ms-auto h-meta text-muted-foreground">
              {total} dossier{total !== 1 ? "s" : ""}
            </span>}
          </div>
      </FilterBar>

      {/* Liste */}
      {loading ? (
        <div className="space-y-3" role="status" aria-busy="true" aria-label={trUi("ui.chargement_des_infractions")}>
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : loadError ? (
        <SectionLoadError title={trUi("ui.infractions_indisponibles")} onRetry={loadData} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="mileage"
          title={trUi("ui.aucune_infraction")}
          description={hasFilters ? "Aucun résultat pour ces filtres. Modifiez les critères ou réinitialisez-les." : "Enregistrez une contravention pour suivre son dossier."}
        />
      ) : (
        <div className="space-y-3">
          {items.map((i) => (
            <InfractionCard key={i.id} infraction={i} onClick={() => setSelected(i)} canPay={canPay} onNavigate={onNavigate} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loadError && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="h-meta text-muted-foreground">
            {trUi("ui.page")} {page} / {totalPages} · {total} dossiers
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <AppIcon name="chevron-left" size="sm" /> {trUi("ui.precedent")}
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              {trUi("ui.suivant")} <AppIcon name="chevron-right" size="sm" />
            </Button>
          </div>
        </div>
      )}

      {/* Modales */}
      {showForm && (
        <InfractionFormDialog
          vehicles={vehicles}
          clients={clients}
          onClose={closeForm}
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
    </PageShell>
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
  const { t: trUi } = useI18n();
  const typeIcon = TYPE_ICONS[i.type] ?? "help";
  const status = INFRACTION_STATUS_LABELS[i.status as InfractionStatus] || i.status;
  const typeLabel = INFRACTION_TYPE_LABELS[i.type as InfractionType] || i.type;
  const days = i.dueDate ? daysUntil(i.dueDate) : null;
  const open = !["CLOSED", "CANCELLED", "PAID"].includes(i.status);
  const driver = i.driverClient;
  const remaining = i.amount - i.amountPaid;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}>
      <Card
        className="cursor-pointer transition-colors hover:bg-surface-hover active:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 dark:hover:bg-surface-card-hover"
        onClick={onClick}
        role="button"
        tabIndex={0}
        aria-label={`Ouvrir le dossier ${i.reference} — ${i.vehicle.brand} ${i.vehicle.model}, ${status}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <div className="flex items-center gap-3 p-3">
          {/* Icône type */}
          <IconTile name={typeIcon} tone="neutral" />

          {/* Infos principales */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-ref">{i.reference}</span>
              <StatusBadge tone={INFRACTION_STATUS_TONE[i.status] ?? "neutral"} label={status} />
              <StatusBadge tone="neutral" dot={false} label={typeLabel} />
              {i.driverClientId === null && open && (
                <IndicatorIcon name="client" label={trUi("ui.conducteur_a_identifier")} tone="danger" />
              )}
            </div>

            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-ink">
              <span className="h-data-2 truncate">{i.vehicle.brand} {i.vehicle.model}</span>
              <PlateBadge plate={i.vehicle.plate} compact />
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
              <AppIcon name="calendar" tone="neutral" size="sm" className="shrink-0" />
              <span className="tabular-nums">{formatDate(i.offenseDate)}</span>
              <span className="text-text-faint hidden sm:inline">·</span>
              <span className={cn("h-amount-sm", remaining > 0 ? "text-ink-soft" : "text-success")}>
                {formatMAD(i.amount)}
                {i.amountPaid > 0 && remaining > 0 && (
                  <span className="text-muted-foreground"> · reste {formatMAD(remaining)}</span>
                )}
                {remaining <= 0 && i.amountPaid > 0 && <span className="text-success"> · soldée</span>}
              </span>
              {i.dueDate && open && (
                <>
                  <span className="text-text-faint hidden sm:inline">·</span>
                  <span className="tabular-nums">échéance {formatDate(i.dueDate)}</span>
                </>
              )}
              {canPay && remaining > 0 && i.status === "PAYMENT_PENDING" && (
                <StatusBadge tone="warning" dot={false} label={`${formatMAD(remaining)} à encaisser`} />
              )}
            </p>

            {i.lastAction && (
              <p className="h-meta mt-1 truncate text-text-faint">
                <span className="text-text-faint">{trUi("ui.derniere_action")}</span> {i.lastAction.label}
              </p>
            )}
          </div>

          {/* Échéance + chevron — visibles aussi sur mobile */}
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            {i.dueDate && open && days !== null && (
              <StatusBadge tone={urgencyClass(days).replace("tone-", "") as StatusTone} label={urgencyLabel(days)} />
            )}
            <AppIcon name="chevron-right" tone="neutral" size="sm" className="hidden shrink-0 sm:block" />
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
  const { t: trUi , lang } = useI18n();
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
        toast.success(trUi("message.infraction_enregistree"));
        onSaved(created?.infraction || null);
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.erreur_lors_de_la_creation"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{trUi("ui.nouvelle_infraction")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.enregistrez_la_contravention_le_contrat_est_detecte_automati")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-type">{trUi("ui.type_d_infraction")}</Label>
              <Select name="type" defaultValue="speeding">
                <SelectTrigger id="infraction-create-type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INFRACTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{INFRACTION_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-vehicle">{trUi("ui.vehicule_a16214")}</Label>
              <Select name="vehicleId" required>
                <SelectTrigger id="infraction-create-vehicle" aria-required="true" className="w-full"><SelectValue placeholder={trUi("ui.selectionner")} /></SelectTrigger>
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
              <Label htmlFor="infraction-create-offenseDate">{trUi("ui.date_et_heure_de_l_infraction")}</Label>
              <Input type="datetime-local" id="infraction-create-offenseDate" name="offenseDate" required aria-required="true" defaultValue={new Date().toISOString().slice(0, 16)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-location">{trUi("ui.lieu")}</Label>
              <Input id="infraction-create-location" name="offenseLocation" placeholder={trUi("ui.route_ville_borne")} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-amount">{trUi("ui.montant_mad_b46a94")}</Label>
              <Input type="number" inputMode="decimal" id="infraction-create-amount" name="amount" min="0" required aria-required="true" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-dueDate">{trUi("ui.echeance_de_paiement")}</Label>
              <Input type="date" id="infraction-create-dueDate" name="dueDate" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-create-driver">{trUi("ui.conducteur_si_identifie")}</Label>
              <Select name="driverClientId">
                <SelectTrigger id="infraction-create-driver" className="w-full"><SelectValue placeholder={trUi("ui.a_identifier")} /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{clientDisplayName(c)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="infraction-create-description">{trUi("ui.description")}</Label>
            <Textarea id="infraction-create-description" name="description" rows={2} placeholder={trUi("ui.details_de_la_contravention")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="infraction-create-notes">{trUi("ui.notes_internes")}</Label>
            <Textarea id="infraction-create-notes" name="notes" rows={2} placeholder={trUi("ui.contexte_observations")} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} aria-busy={saving}>
              {saving ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
