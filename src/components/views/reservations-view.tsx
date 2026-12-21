"use client";

import { DetailOverview } from "@/components/shared/detail-overview";

import { RegisterOverview } from "@/components/shared/register-overview";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownUp,
  CalendarDays,
  CalendarRange,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Eye,
  FileText,
  List,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageShell } from "@/components/ui/PageShell";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatNumber, formatDate, formatDateTime, daysBetween } from "@/lib/format";
import {
  computeBookingPrice,
  dailyRateForDuration,
  effectiveVehicleRates,
  suggestedDeposit,
} from "@/lib/booking-price";
import { RESERVATION_STATUS, PAYMENT_STATUS, PAYMENT_METHOD } from "@/lib/constants";
import { IndicatorIcon } from "@/components/shared/icon-tile";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { toast } from "@/lib/sonner-util";
import { emitCountersRefresh } from "@/lib/refresh-bus";
import { isFreshReservation } from "@/lib/notifications";
import { localizedCreatedAt, localizedTimeAgo } from "@/lib/localized-notification-dates";
import { InspectionFormDialog } from "@/components/views/inspection-form";
import { ContractSignDialog } from "@/components/views/contract-sign-dialog";
import { TasrihPreDeclarationPanel } from "@/components/views/tasrih-pre-declaration-panel";
import { WhatsAppSignatureActions } from "@/components/views/whatsapp-signature-button";
import { parseBookingOptions } from "@/lib/reservation-options";
import { alerteDepartDejaPasse, champsDatesReservation, datesDepuisDisponibilite } from "@/lib/reservation-dates";
import type { AvailabilityDates } from "@/lib/rental-availability";
import {
  displaySecondDriverName,
  parseStoredSecondDriver,
  type ReservationSecondDriver,
} from "@/lib/second-driver";
import { useI18n , localizeApiError } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount, TypeIcon } from "@/components/shared/semantic-colors";
import { StatusBadge } from "@/components/shared/badges";
import { toneFg } from "@/lib/icon-tokens";
import type { StatusTone } from "@/components/shared/icon-tile";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";

interface Reservation {
  id: string;
  reference: string;
  vehicleId: string;
  clientId: string;
  startDate: string;
  endDate: string;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  dailyPriceHT: number;
  days: number;
  subtotalHT: number;
  tvaRate: number;
  tvaAmount: number;
  totalTTC: number;
  depositAmount: number;
  startMileage?: number | null;
  endMileage?: number | null;
  mileageLimit?: number | null;
  status: string;
  paymentMethod?: string | null;
  paymentStatus: string;
  paidAmount: number;
  checkoutNotes?: string | null;
  checkinNotes?: string | null;
  options?: string | null;
  /** Option « Deuxième conducteur » — null pour les anciennes réservations. */
  secondDriver?: ReservationSecondDriver | null;
  clientSignature?: string | null;
  signedAt?: string | null;
  ownerSignature?: string | null;
  ownerSignedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  sinistreAlerts?: Array<{
    id: string;
    reference: string;
    immobilisationDebut: string;
    immobilisationFinPrevue?: string | null;
  }>;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    plate: string;
    year: number;
    mileage: number;
    fuelType: string;
    updatedAt?: string | null;
    category: { name: string; basePriceDay: number };
  };
  client: {
    id: string;
    firstName: string;
    lastName: string;
    companyName?: string | null;
    phone: string;
    cin?: string | null;
    email?: string | null;
  };
}

const SORT_OPTIONS = {
  recent: { label: "Nouvelles d'abord", hint: "date d'enregistrement" },
  oldest: { label: "Plus anciennes d'abord", hint: "date d'enregistrement" },
  start_asc: { label: "Départ le plus proche", hint: "date de départ" },
  start_desc: { label: "Départ le plus lointain", hint: "date de départ" },
  end_asc: { label: "Retour le plus proche", hint: "date de retour" },
  amount_desc: { label: "Montant décroissant", hint: "montant TTC" },
  amount_asc: { label: "Montant croissant", hint: "montant TTC" },
  vehicle_asc: { label: "Véhicule A → Z", hint: "véhicule" },
  vehicle_desc: { label: "Véhicule Z → A", hint: "véhicule" },
  client_asc: { label: "Client A → Z", hint: "client" },
  client_desc: { label: "Client Z → A", hint: "client" },
  reference_asc: { label: "Référence croissante", hint: "référence" },
  reference_desc: { label: "Référence décroissante", hint: "référence" },
  status_asc: { label: "Statut A → Z", hint: "statut" },
  status_desc: { label: "Statut Z → A", hint: "statut" },
} as const;

type SortKey = keyof typeof SORT_OPTIONS;
const VIEW_MODES = ["list", "calendar", "planning"] as const;
type ViewMode = (typeof VIEW_MODES)[number];

const STATUS_VISUALS: Record<string, {
  label: string;
  dot: string;
  calendar: string;
  groupText: string;
  groupCount: string;
}> = {
  // Aplats = aplats canoniques (tokens `ck-*`) + `text-on-{famille}` ;
  // textes et lavis = tokens sémantiques (thème clair/sombre natif).
  // Le statut est rendu par le `StatusBadge` unique (phase 3), alimenté
  // par le mapping canonique `RESERVATION_STATUS`. Ces visuals servent
  // uniquement de classes statiques pour les barres, compteurs et légendes.
  pending: {
    label: "En attente",
    dot: "bg-ck-warning",
    calendar: "border-ck-warning-line bg-ck-warning-soft text-ck-warning hover:bg-ck-warning-soft",
    groupText: "text-ck-warning",
    groupCount: "bg-ck-warning-soft text-ck-warning",
  },
  confirmed: {
    label: "Confirmée",
    dot: "bg-ck-reserved",
    calendar: "border-ck-reserved-line bg-ck-reserved-soft text-ck-reserved hover:bg-ck-reserved-soft",
    groupText: "text-ck-reserved",
    groupCount: "bg-ck-reserved-soft text-ck-reserved",
  },
  active: {
    label: "En cours",
    dot: "bg-ck-info",
    calendar: "border-ck-info-line bg-ck-info-soft text-ck-info hover:bg-ck-info-soft",
    groupText: "text-ck-info",
    groupCount: "bg-ck-info-soft text-ck-info",
  },
  completed: {
    label: "Terminée",
    dot: "bg-ck-success",
    calendar: "border-ck-line/60 bg-ck-hover text-ck-ink hover:bg-ck-hover",
    groupText: "text-ck-muted",
    groupCount: "border border-ck-line bg-ck-raised text-ck-muted",
  },
  cancelled: {
    label: "Annulée",
    dot: "bg-ck-muted",
    calendar: "border-ck-line/60 bg-ck-hover text-ck-ink hover:bg-ck-hover",
    groupText: "text-ck-muted",
    groupCount: "border border-ck-line bg-ck-raised text-ck-muted",
  },
  no_show: {
    label: "Absent",
    dot: "bg-ck-danger",
    calendar: "border-ck-danger-line bg-ck-danger-soft text-ck-danger hover:bg-ck-danger-soft",
    groupText: "text-ck-danger",
    groupCount: "bg-ck-danger-soft text-ck-danger",
  },
};

const KPI_STATUS_KEYS = ["pending", "confirmed", "active", "completed"] as const;
// Le premier segment « Toutes » est l'état PAR DÉFAUT (statusFilter =
// "all") : l'onglet actif du segmented control est ainsi TOUJOURS
// visible — avant, aucun onglet n'apparaissait actif à l'ouverture.
const SEGMENTS = [
  { key: "all", label: "Toutes" },
  { key: "pending", label: "À traiter" },
  { key: "active", label: "En cours" },
  { key: "confirmed", label: "À venir" },
  { key: "completed", label: "Terminées" },
] as const;

function sortReservations(list: Reservation[], sort: SortKey): Reservation[] {
  const ts = (value: string) => new Date(value).getTime();
  const direction = sort.endsWith("_desc") ? -1 : 1;
  return [...list].sort((a, b) => {
    switch (sort) {
      case "oldest": return ts(a.createdAt) - ts(b.createdAt);
      case "start_asc": return ts(a.startDate) - ts(b.startDate);
      case "start_desc": return ts(b.startDate) - ts(a.startDate);
      case "end_asc": return ts(a.endDate) - ts(b.endDate);
      case "amount_desc": return b.totalTTC - a.totalTTC;
      case "amount_asc": return a.totalTTC - b.totalTTC;
      case "vehicle_asc":
      case "vehicle_desc": return `${a.vehicle.brand} ${a.vehicle.model}`.localeCompare(`${b.vehicle.brand} ${b.vehicle.model}`, "fr-FR") * direction;
      case "client_asc":
      case "client_desc": return clientName(a).localeCompare(clientName(b), "fr-FR") * direction;
      case "reference_asc":
      case "reference_desc": return a.reference.localeCompare(b.reference, "fr-FR") * direction;
      case "status_asc":
      case "status_desc": return (STATUS_VISUALS[a.status]?.label || a.status).localeCompare(STATUS_VISUALS[b.status]?.label || b.status, "fr-FR") * direction;
      case "recent":
      default: return ts(b.createdAt) - ts(a.createdAt);
    }
  });
}

function clientName(r: { client: Pick<Reservation["client"], "firstName" | "lastName" | "companyName"> }) {
  return r.client.companyName || `${r.client.firstName} ${r.client.lastName}`;
}

function fuelLabel(value: string) {
  const labels: Record<string, string> = {
    diesel: "Diesel",
    essence: "Essence",
    gasoline: "Essence",
    hybrid: "Hybride",
    electric: "Électrique",
  };
  return labels[value.toLocaleLowerCase("fr-FR")] || value;
}

function reservationDays(r: Reservation) {
  return r.days || daysBetween(r.startDate, r.endDate);
}

function StatusPill({ status, className }: { status: string; className?: string }) {
  // `StatusBadge` unique (phase 3) : libellé + ton issus du mapping
  // canonique `RESERVATION_STATUS` (PR #605) — « Terminée » verte,
  // « Confirmée » violette, « No-show » (libellé déjà utilisé par le
  // filtre « Tous les statuts » de cet écran). Statut inconnu : pastille
  // neutre, libellé brut.
  const { t } = useI18n();
  const entry = (RESERVATION_STATUS as Record<string, { label: string; color: string }>)[status];
  if (!entry) return <StatusBadge tone="neutral" label={status} className={className} />;
  return (
    <StatusBadge
      tone={entry.color.replace("tone-", "") as StatusTone}
      label={t(`rstatus.${status}`)}
      className={className}
    />
  );
}

function localDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : new Date(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(value: Date, days: number) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function startOfMondayWeek(value: Date) {
  const day = new Date(value.getFullYear(), value.getMonth(), value.getDate());
  const offset = (day.getDay() + 6) % 7;
  day.setDate(day.getDate() - offset);
  return day;
}

function dateDiffInDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

function titleCase(value: string) {
  return value ? value.charAt(0).toLocaleUpperCase("fr-FR") + value.slice(1) : value;
}

function SortableHead({
  label,
  active,
  direction,
  onClick,
  className,
}: {
  label: string;
  active: boolean;
  direction?: "asc" | "desc";
  onClick: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <TableHead className={className} aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 text-start transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:text-ck-ink" aria-label={t("reservations.sort_by").replace("{label}", label)}>
        {label}
        <ArrowDownUp className={cn("size-3.5", active ? "text-ck-ink" : "text-ck-subtle", active && direction === "asc" && "rotate-180")} />
      </button>
    </TableHead>
  );
}

function ActionIconButton({
  title,
  onClick,
  children,
  variant = "ghost",
  className,
}: {
  title: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  variant?: "ghost" | "destructive-outline";
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant={variant}
      size="table-icon"
      aria-label={title}
      title={title}
      onClick={onClick}
      className={className}
    >
      {children}
    </Button>
  );
}

function ReservationTable({
  reservations,
  loading,
  sortBy,
  onSort,
  onOpen,
  onStatusChange,
  onEdit,
}: {
  reservations: Reservation[];
  loading: boolean;
  sortBy: SortKey;
  onSort: (sort: SortKey) => void;
  onOpen: (r: Reservation) => void;
  onStatusChange: (r: Reservation, status: string) => void;
  onEdit: (r: Reservation) => void;
}) {
  const { t: trUi, lang } = useI18n();
  const requestSort = (key: "vehicle" | "client" | "reference" | "startDate" | "createdAt" | "amount" | "status") => {
    if (key === "createdAt") onSort(sortBy === "recent" ? "oldest" : "recent");
    if (key === "startDate") onSort(sortBy === "start_asc" ? "start_desc" : "start_asc");
    if (key === "amount") onSort(sortBy === "amount_desc" ? "amount_asc" : "amount_desc");
    if (key === "vehicle") onSort(sortBy === "vehicle_asc" ? "vehicle_desc" : "vehicle_asc");
    if (key === "client") onSort(sortBy === "client_asc" ? "client_desc" : "client_asc");
    if (key === "reference") onSort(sortBy === "reference_asc" ? "reference_desc" : "reference_asc");
    if (key === "status") onSort(sortBy === "status_asc" ? "status_desc" : "status_asc");
  };

  if (loading) {
    return (
      <Card className="reservation-table hidden min-w-0 xl:block">
        <div className="space-y-0 divide-y divide-line">
          {Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-19 rounded-none" />)}
        </div>
      </Card>
    );
  }

  return (
    <Card className="reservation-table hidden min-w-0 xl:block">
      <Table stickyHeader className="min-w-[60rem] table-fixed" containerClassName="max-h-[min(70dvh,48rem)] overflow-auto" scrollRegionLabel={trUi("reservations.table")}>
        <colgroup>
          {[16, 13, 10, 12, 10, 16, 11, 12].map((width, index) =>
            <col key={index} style={{ width: `${width}%` }} />)}
        </colgroup>
        <TableHeader>
          <TableRow className="h-11 border-b border-ck-line hover:bg-ck-hover">
            <SortableHead label={trUi("ui.vehicule")} active={sortBy === "vehicle_asc" || sortBy === "vehicle_desc"} direction={sortBy === "vehicle_desc" ? "desc" : "asc"} onClick={() => requestSort("vehicle")} />
            <SortableHead label={trUi("ui.client")} active={sortBy === "client_asc" || sortBy === "client_desc"} direction={sortBy === "client_desc" ? "desc" : "asc"} onClick={() => requestSort("client")} />
            <SortableHead label={trUi("ui.reference")} active={sortBy === "reference_asc" || sortBy === "reference_desc"} direction={sortBy === "reference_desc" ? "desc" : "asc"} onClick={() => requestSort("reference")} />
            <SortableHead label={trUi("ui.periode")} active={sortBy === "start_asc" || sortBy === "start_desc"} direction={sortBy === "start_desc" ? "desc" : "asc"} onClick={() => requestSort("startDate")} />
            <SortableHead label={trUi("ui.creee_le")} active={sortBy === "recent" || sortBy === "oldest"} direction={sortBy === "oldest" ? "asc" : "desc"} onClick={() => requestSort("createdAt")} />
            <SortableHead label={trUi("ui.montant")} active={sortBy === "amount_desc" || sortBy === "amount_asc"} direction={sortBy === "amount_asc" ? "asc" : "desc"} onClick={() => requestSort("amount")} className="text-end" />
            <SortableHead label={trUi("ui.statut")} active={sortBy === "status_asc" || sortBy === "status_desc"} direction={sortBy === "status_desc" ? "desc" : "asc"} onClick={() => requestSort("status")} />
            <TableHead className="text-end">{trUi("ui.actions")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {reservations.map((r) => {
            const pending = r.status === "pending";
            const client = clientName(r);
            return (
              <TableRow
                key={r.id}
                tabIndex={0}
                aria-label={trUi("reservations.open").replace("{reference}", `\u2068${r.reference}\u2069`)}
                onClick={() => onOpen(r)}
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    onOpen(r);
                  }
                }}
                className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ck-focus"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="size-10 shrink-0 overflow-hidden rounded-lg bg-ck-hover">
                      <VehicleImage vehicle={r.vehicle} alt={`${r.vehicle.brand} ${r.vehicle.model}`} className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-ck-sm font-semibold text-ck-ink [overflow-wrap:anywhere]">{r.vehicle.brand} {r.vehicle.model}</p>
                      <PlateBadge plate={r.vehicle.plate} compact className="mt-1" />
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <p className="text-ck-sm font-medium text-ck-ink [overflow-wrap:anywhere]">{client}</p>
                </TableCell>
                <TableCell><span className="font-mono text-ck-micro font-semibold tracking-wide text-ck-subtle [overflow-wrap:anywhere]"><bdi dir="ltr">{r.reference}</bdi></span></TableCell>
                <TableCell>
                  <p className="text-xs font-medium text-ck-ink">{formatDate(r.startDate)} <span className="inline-block text-ck-muted rtl:-scale-x-100">→</span> {formatDate(r.endDate)}</p>
                  <p className="mt-1 text-ck-meta text-ck-muted">{lang === "ar" ? new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" }).format(reservationDays(r)) : trUi("reservations.days").replace("{count}", String(reservationDays(r)))}</p>
                </TableCell>
                <TableCell>
                  <p className="whitespace-nowrap text-xs font-medium text-ck-subtle">{formatDate(r.createdAt)}</p>
                  <p className="mt-1 whitespace-nowrap text-ck-meta text-ck-subtle">{localizedTimeAgo(r.createdAt, lang)}</p>
                </TableCell>
                <TableCell className="text-end">
                  <p className="whitespace-nowrap text-sm"><Amount variant="neutral">{formatMAD(r.totalTTC)}</Amount></p>
                  {/* La mention TVA ne s'affiche que si un montant est en jeu :
                      « 0 MAD — TVA 20 % incluse » est contradictoire (phase 6). */}
                  {(r.tvaAmount > 0 || r.totalTTC > 0) && (
                    <p className="mt-1 text-ck-meta"><Amount variant="muted">{r.tvaAmount > 0 ? trUi("reservations.tax").replace("{subtotal}", `\u2068${formatMAD(r.subtotalHT)}\u2069`).replace("{tax}", `\u2068${formatMAD(r.tvaAmount)}\u2069`) : trUi("ui.tva_20_incluse")}</Amount></p>
                  )}
                </TableCell>
                <TableCell><StatusPill status={r.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                    <ActionIconButton title={trUi("ui.voir_le_detail")} onClick={() => onOpen(r)}><Eye className="size-4" /></ActionIconButton>
                    {pending && <ActionIconButton title={trUi("ui.confirmer")} onClick={() => onStatusChange(r, "confirmed")} className="text-success hover:bg-success-soft"><Check className="size-4" /></ActionIconButton>}
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="ghost" size="table-icon" aria-label={trUi("reservations.more").replace("{reference}", `\u2068${r.reference}\u2069`)}>
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => onEdit(r)}><Pencil className="size-4" /> {trUi("common.edit")}</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => window.open(`/api/reservations/${r.id}/contract?lang=${lang}`, "_blank", "noopener,noreferrer")}>
                          <FileText className="size-4" /> {trUi("ui.telecharger_le_contrat_pdf")}
                        </DropdownMenuItem>
                        {pending && <DropdownMenuItem variant="destructive" onSelect={() => onStatusChange(r, "cancelled")}>
                          <X className="size-4" /> {trUi("ui.refuser_la_reservation")}
                        </DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="border-t border-ck-line px-4 py-3 text-end text-xs text-ck-muted">
        <span>{trUi("reservations.amounts_ttc")}</span>
      </div>
    </Card>
  );
}

function MobileReservationCard({
  reservation: r,
  onOpen,
  onStatusChange,
}: {
  reservation: Reservation;
  onOpen: () => void;
  onStatusChange: (r: Reservation, status: string) => void;
}) {
  const { t: trUi, lang } = useI18n();
  const touchX = useRef<number | null>(null);
  const [swipeOpen, setSwipeOpen] = useState(false);
  const pending = r.status === "pending";
  const client = clientName(r);
  const hasPaidAmount = typeof r.paidAmount === "number" && Number.isFinite(r.paidAmount);
  const hasDepositAmount = typeof r.depositAmount === "number" && Number.isFinite(r.depositAmount);
  const remainingToPay = hasPaidAmount && Number.isFinite(r.totalTTC)
    ? Math.max(0, r.totalTTC - r.paidAmount)
    : null;

  const handleSwipeEnd = (x: number, isRtl: boolean) => {
    if (touchX.current === null) return;
    const rawDelta = touchX.current - x;
    const delta = isRtl ? -rawDelta : rawDelta;
    if (delta > 50 && pending) setSwipeOpen(true);
    if (delta < -45) setSwipeOpen(false);
    touchX.current = null;
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }} className="relative overflow-hidden rounded-xl">
      {pending && (
        <div inert={!swipeOpen} className="absolute inset-y-0 end-0 z-0 flex w-28 items-stretch gap-1 p-1">
          <button type="button" onClick={() => onStatusChange(r, "cancelled")} aria-label={trUi("ui.refuser_la_reservation")} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg bg-danger-solid text-ck-meta font-semibold text-on-danger transition-[transform,scale] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] active:scale-[0.98]"><X className="size-4" />{trUi("ui.refuser")}</button>
          <button type="button" onClick={() => onStatusChange(r, "confirmed")} aria-label={trUi("ui.confirmer_la_reservation")} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg bg-ck-success-solid text-ck-meta font-semibold text-ck-on-success transition-[transform,scale] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] active:scale-[0.98]"><Check className="size-4" />OK</button>
        </div>
      )}
      <Card
        data-pending={pending || undefined}
        onTouchStart={(event) => { touchX.current = event.touches[0]?.clientX ?? null; }}
        onTouchEnd={(event) => handleSwipeEnd(event.changedTouches[0]?.clientX ?? 0, typeof document !== "undefined" && document.documentElement.dir === "rtl")}
        className={cn("reservation-record-card relative z-10 rounded-xl border border-ck-line/60 bg-ck-surface shadow-ck-1  transition-transform duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]", pending && "border-s-4 border-s-ck-warning bg-ck-warning-soft", swipeOpen && pending && "ltr:-translate-x-28 rtl:translate-x-28")}
      >
        <CardContent className="p-3.5">
          <div
            role="button"
            tabIndex={0}
            aria-label={trUi("reservations.open").replace("{reference}", `\u2068${r.reference}\u2069`)}
            onClick={() => { if (swipeOpen) setSwipeOpen(false); else onOpen(); }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                if (swipeOpen) setSwipeOpen(false); else onOpen();
              }
            }}
            className="cursor-pointer rounded-lg transition-[transform,scale] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
          <div className="flex gap-3">
            <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-ck-hover">
              <VehicleImage vehicle={r.vehicle} alt={`${r.vehicle.brand} ${r.vehicle.model}`} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-ck-body font-bold leading-5 text-ck-ink">{r.vehicle.brand} {r.vehicle.model}</p>
                  <PlateBadge plate={r.vehicle.plate} compact className="mt-0.5" />
                </div>
                <StatusPill status={r.status} className="mt-0.5" />
              </div>
              <div className="mt-2 flex min-w-0 items-center gap-1.5 text-xs font-medium text-ck-ink"><TypeIcon type="client" /><span className="truncate">{client}</span></div>
              <p className="mt-1 font-mono text-ck-meta tracking-wide text-ck-subtle">{r.reference}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-ck-ink">
            <TypeIcon type="date" />
            <span className="min-w-0 truncate">{formatDate(r.startDate)} <span className="inline-block text-ck-muted rtl:-scale-x-100">→</span> {formatDate(r.endDate)}</span>
            <span className="ms-auto shrink-0 rounded-full bg-ck-info-soft px-2 py-1 text-ck-meta font-semibold text-ck-info">{lang === "ar" ? new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" }).format(reservationDays(r)) : trUi("reservations.days").replace("{count}", String(reservationDays(r)))}</span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3 border-t border-ck-line/80 pt-3">
            <div className="min-w-0">
              <p className="truncate text-ck-meta text-ck-subtle">{localizedCreatedAt(r.createdAt, lang)}</p>
              <p className="mt-0.5 text-ck-meta text-ck-subtle">{localizedTimeAgo(r.createdAt, lang)}</p>
            </div>
            <div className="shrink-0 text-end">
              <p className="text-ck-micro font-medium text-ck-muted">{trUi("ui.total_ttc")}</p>
              <Amount variant="neutral" className="text-xl leading-6 tracking-tight">{formatMAD(r.totalTTC)}</Amount>
              {(r.tvaAmount > 0 || r.totalTTC > 0) && (
                <Amount variant="muted" className="block text-ck-meta">{r.tvaAmount > 0 ? trUi("reservations.tax").replace("{subtotal}", `\u2068${formatMAD(r.subtotalHT)}\u2069`).replace("{tax}", `\u2068${formatMAD(r.tvaAmount)}\u2069`) : trUi("ui.tva_20_incluse")}</Amount>
              )}
            </div>
          </div>
          {(hasPaidAmount || remainingToPay !== null || hasDepositAmount) && (
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-ck-line/80 pt-2">
              {hasPaidAmount && (
                <div className="min-w-0">
                  <p className="text-ck-meta text-ck-subtle">{trUi("ui.paye")}</p>
                  {/* Vert = encaissé : uniquement si un montant est réellement
                      payé ; 0 MAD reste neutre. */}
                  <Amount variant={r.paidAmount > 0 ? "positive" : "neutral"} className="block truncate text-ck-meta">{formatMAD(r.paidAmount)}</Amount>
                </div>
              )}
              {remainingToPay !== null && (
                <div className="min-w-0">
                  <p className="text-ck-meta text-ck-subtle">{trUi("ui.reste_a_payer")}</p>
                  <Amount variant="negative" className="block truncate text-ck-meta">{formatMAD(remainingToPay)}</Amount>
                </div>
              )}
              {hasDepositAmount && (
                <div className="min-w-0 rounded-md bg-teal-tint px-1.5 py-1">
                  {/* Caution retenue (pas encaissée) : sarcelle teal — le
                      vert reste réservé aux montants encaissés. */}
                  <p className="text-ck-meta text-teal">{trUi("ui.caution")}</p>
                  <Amount variant="neutral" className="block truncate text-ck-meta text-teal">{formatMAD(r.depositAmount)}</Amount>
                </div>
              )}
            </div>
          )}
          </div>
          {pending && (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-ck-warning-line pt-3">
              <Button type="button" variant="destructive-outline" onClick={(event) => { event.stopPropagation(); onStatusChange(r, "cancelled"); }}><X className="size-4" />{trUi("ui.refuser")}</Button>
              <Button type="button" variant="brand" onClick={(event) => { event.stopPropagation(); onStatusChange(r, "confirmed"); }}><Check className="size-4" />{trUi("ui.confirmer")}</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function CalendarMonthView({
  reservations,
  month,
  onMonthChange,
  onOpen,
}: {
  reservations: Reservation[];
  month: Date;
  onMonthChange: (date: Date) => void;
  onOpen: (r: Reservation) => void;
}) {
  const { t: trUi, lang } = useI18n();
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1);
  const weekdayOffset = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weekCount = Math.ceil((weekdayOffset + daysInMonth) / 7);
  const gridStart = addDays(monthStart, -weekdayOffset);
  const days = Array.from({ length: weekCount * 7 }, (_, i) => addDays(gridStart, i));
  const weekdays = lang === "ar" ? days.slice(0, 7).map(day => day.toLocaleDateString("ar-MA-u-nu-latn", { weekday: "short" })) : ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const visible = reservations.filter((r) => r.status !== "cancelled" && r.status !== "no_show");

  return (
    <Card className="dispatch-reservation-calendar overflow-hidden rounded-xl">
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-ck-line px-5 py-4">
        <div>
          <CardTitle className="text-sm font-bold">{trUi("ui.calendrier_des_locations")}</CardTitle>
          <p className="mt-1 text-xs text-ck-muted">{trUi("ui.les_periodes_sont_colorees_selon_le_statut_de_reservation")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label={trUi("ui.mois_precedent")} onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
          <p className="min-w-36 text-center text-sm font-semibold text-ck-ink">{titleCase(month.toLocaleDateString(lang === "ar" ? "ar-MA-u-nu-latn" : "fr-FR", { month: "long", year: "numeric" }))}</p>
          <Button type="button" variant="outline" size="icon" aria-label={trUi("ui.mois_suivant")} onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
        </div>
      </CardHeader>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={trUi("ui.grille_du_calendrier")}>
        <div className="min-w-[42rem]">
      <div className="grid grid-cols-7 border-b border-ck-line bg-ck-sunken/80">
        {weekdays.map((weekday) => <div key={weekday} className="px-3 py-2.5 text-center text-ck-micro font-bold text-ck-muted">{weekday}</div>)}
      </div>
      <div>
        {Array.from({ length: weekCount }, (_, weekIndex) => {
          const weekDays = days.slice(weekIndex * 7, weekIndex * 7 + 7);
          const weekStart = weekDays[0];
          const weekEnd = weekDays[6];
          const segments = visible
            .filter((r) => localDate(r.startDate) <= weekEnd && localDate(r.endDate) >= weekStart)
            .map((r) => {
              const start = Math.max(0, dateDiffInDays(weekStart, localDate(r.startDate)));
              const end = Math.min(6, dateDiffInDays(weekStart, localDate(r.endDate)));
              return { reservation: r, start, end, lane: 0 };
            })
            .sort((a, b) => a.start - b.start || b.end - a.end);
          const laneEnds: number[] = [];
          for (const segment of segments) {
            let lane = laneEnds.findIndex((lastEnd) => lastEnd < segment.start);
            if (lane === -1) lane = laneEnds.length;
            laneEnds[lane] = segment.end;
            segment.lane = lane;
          }
          return (
            <div key={`${weekStart.toISOString()}-${weekIndex}`} className="relative border-b border-ck-line last:border-b-0" style={{ paddingBottom: `${Math.max(segments.length ? laneEnds.length * 29 : 12, 14)}px` }}>
              <div className="grid grid-cols-7">
                {weekDays.map((day) => {
                  const isCurrentMonth = day.getMonth() === month.getMonth();
                  const today = new Date();
                  const isToday = day.toDateString() === today.toDateString();
                  return (
                    <div key={day.toISOString()} className={cn("h-12 border-e border-ck-line px-2 py-1.5 last:border-e-0", !isCurrentMonth && "bg-ck-sunken/50")}>
                      <span className={cn("inline-flex size-7 items-center justify-center rounded-full text-xs font-medium", isToday ? "bg-ck-ink font-bold text-ck-on-ink" : isCurrentMonth ? "text-ck-ink" : "text-ck-subtle")}>{day.getDate()}</span>
                    </div>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute inset-x-0 top-[49px] grid grid-cols-7 gap-y-1 px-1" style={{ gridAutoRows: "24px" }}>
                {segments.map((segment) => {
                  const r = segment.reservation;
                  const visual = STATUS_VISUALS[r.status] || STATUS_VISUALS.completed;
                  return (
                    <button
                      key={`${r.id}-${weekIndex}`}
                      type="button"
                      title={`${r.vehicle.brand} ${r.vehicle.model} · ${r.reference}`}
                      onClick={() => onOpen(r)}
                      className={cn("pointer-events-auto mx-0.5 flex min-w-0 items-center overflow-hidden rounded-md border px-2 text-start text-ck-meta font-semibold transition-[color,background-color,border-color] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]", visual.calendar)}
                      style={{ gridColumn: `${segment.start + 1} / ${segment.end + 2}`, gridRowStart: segment.lane + 1 }}
                    >
                      <span className="truncate">{r.vehicle.brand} {r.vehicle.model}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ck-line px-5 py-3">
        {KPI_STATUS_KEYS.map((status) => <span key={status} className="inline-flex items-center gap-2 text-xs text-ck-ink"><span className={cn("size-2 shrink-0 rounded-full", STATUS_VISUALS[status].dot)} />{trUi(`rstatus.${status}`)}</span>)}
      </div>
        </div>
      </div>
    </Card>
  );
}

export type PlanningReservation = Pick<Reservation, "id" | "reference" | "startDate" | "endDate" | "status"> & {
  vehicle: Pick<Reservation["vehicle"], "id" | "brand" | "model" | "updatedAt">;
  client: Pick<Reservation["client"], "firstName" | "lastName" | "companyName">;
};

export function PlanningWeekView<T extends PlanningReservation>({
  reservations,
  weekDate,
  onWeekChange,
  onOpen,
  titleId,
}: {
  reservations: T[];
  weekDate: Date;
  onWeekChange: (date: Date) => void;
  onOpen: (r: T) => void;
  titleId?: string;
}) {
  const { t: trUi, lang } = useI18n();
  const weekStart = startOfMondayWeek(weekDate);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const rows = reservations
    .filter((r) => r.status !== "cancelled" && r.status !== "no_show" && localDate(r.startDate) <= days[6] && localDate(r.endDate) >= days[0])
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  const periodLabel = `${formatDate(days[0])} — ${formatDate(days[6])}`;

  return (
    <Card className="dispatch-reservation-calendar overflow-hidden rounded-xl">
      <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-ck-line px-5 py-4">
        <div>
          <CardTitle id={titleId} tabIndex={titleId ? -1 : undefined} className="text-sm font-bold">{trUi("ui.planning_de_flotte")}</CardTitle>
          <p className="mt-1 text-xs text-ck-muted">{trUi("ui.vue_hebdomadaire_chaque_ligne_represente_une_reservation")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label={trUi("ui.semaine_precedente")} onClick={() => onWeekChange(addDays(weekStart, -7))}><ChevronLeft className="size-4 rtl:-scale-x-100" /></Button>
          <p className="min-w-36 text-center text-sm font-semibold text-ck-ink"><bdi dir="ltr">{periodLabel}</bdi></p>
          <Button type="button" variant="outline" size="icon" aria-label={trUi("ui.semaine_suivante")} onClick={() => onWeekChange(addDays(weekStart, 7))}><ChevronRight className="size-4 rtl:-scale-x-100" /></Button>
          <Popover>
            <PopoverTrigger asChild><Button type="button" variant="outline" size="icon" aria-label={trUi("ui.choisir_une_date")}><CalendarDays className="size-4" /></Button></PopoverTrigger>
            <PopoverContent align="end" className="w-auto border-ck-line/60 bg-ck-surface p-2">
              <Calendar mode="single" selected={weekDate} onSelect={(date) => date && onWeekChange(date)} />
            </PopoverContent>
          </Popover>
        </div>
      </CardHeader>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={trUi("ui.grille_du_planning")}>
        <div className="min-w-255">
          <div className="grid grid-cols-[220px_repeat(7,minmax(0,1fr))] border-b border-ck-line bg-ck-sunken/80">
            <div className="px-4 py-3 text-ck-micro font-bold text-ck-muted">{trUi("ui.vehicule_reservation")}</div>
            {days.map((day) => <div key={day.toISOString()} className="border-s border-ck-line px-2 py-2 text-center"><p className="text-ck-micro font-semibold text-ck-muted">{day.toLocaleDateString(lang === "ar" ? "ar-MA-u-nu-latn" : "fr-FR", { weekday: "short" })}</p><p className="mt-0.5 text-xs font-bold text-ck-ink">{day.getDate()} {day.toLocaleDateString(lang === "ar" ? "ar-MA-u-nu-latn" : "fr-FR", { month: "short" })}</p></div>)}
          </div>
          {rows.length ? rows.map((r) => {
            const start = Math.max(0, dateDiffInDays(days[0], localDate(r.startDate)));
            const end = Math.min(6, dateDiffInDays(days[0], localDate(r.endDate)));
            const span = Math.max(1, end - start + 1);
            const startRatio = start / 7;
            const spanRatio = span / 7;
            const visual = STATUS_VISUALS[r.status] || STATUS_VISUALS.completed;
            const statusLabel = STATUS_VISUALS[r.status] ? trUi(`rstatus.${r.status}`) : r.status;
            return (
              <div key={r.id} className="relative grid min-h-16 grid-cols-[220px_repeat(7,minmax(0,1fr))] border-b border-ck-line last:border-b-0">
                <div className="z-[1] flex min-w-0 items-center gap-2.5 bg-ck-surface px-3 py-2">
                  <div className="size-9 shrink-0 overflow-hidden rounded-md bg-ck-hover"><VehicleImage vehicle={r.vehicle} alt="" className="h-full w-full object-cover" /></div>
                  <div className="min-w-0"><p className="truncate text-xs font-semibold text-ck-ink">{r.vehicle.brand} {r.vehicle.model}</p><p className="truncate font-mono text-ck-meta text-ck-muted">{r.reference}</p><p className="truncate text-ck-meta text-ck-muted">{statusLabel}</p></div>
                </div>
                {days.map((day) => <div key={day.toISOString()} className="border-s border-ck-line bg-ck-surface" />)}
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  title={`${r.reference} · ${statusLabel} · ${formatDate(r.startDate)} — ${formatDate(r.endDate)}`}
                  aria-label={`${r.vehicle.brand} ${r.vehicle.model} · ${clientName(r)} · ${statusLabel} · ${r.reference} · ${formatDate(r.startDate)} — ${formatDate(r.endDate)}`}
                  className={cn("absolute top-1/2 z-[2] flex h-8 -translate-y-1/2 items-center gap-2 overflow-hidden rounded-lg border px-2.5 text-start text-ck-micro font-semibold shadow-ck-1 ", visual.calendar)}
                  style={{
                    insetInlineStart: `calc(${(startRatio * 100).toFixed(4)}% + ${(220 * (1 - startRatio)).toFixed(2)}px)`,
                    width: `calc(${(spanRatio * 100).toFixed(4)}% - ${(220 * spanRatio + 8).toFixed(2)}px)`,
                  }}
                >
                  <span className={cn("size-1.5 shrink-0 rounded-full", visual.dot)} />
                  <span className="truncate">{r.vehicle.brand} {r.vehicle.model} · {clientName(r)}</span>
                </button>
              </div>
            );
          }) : (
            <div className="px-5 py-14 text-center text-sm text-ck-muted">{trUi("ui.aucune_location_planifiee_sur_cette_semaine")}</div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-5 border-t border-ck-line px-5 py-3">
        {KPI_STATUS_KEYS.map((status) => <span key={status} className="inline-flex items-center gap-2 text-xs text-ck-ink"><span className={cn("size-2 shrink-0 rounded-full", STATUS_VISUALS[status].dot)} />{trUi(`rstatus.${status}`)}</span>)}
      </div>
    </Card>
  );
}

function ReservationEmptyState({ onReset, hasFilters }: { onReset: () => void; hasFilters: boolean }) {
  const { t: trUi } = useI18n();
  // `EmptyState` unifié (phase 3) : bordure en pointillés, icône 16 px,
  // même titre / description / action qu'avant.
  return (
    <EmptyState
      icon="search"
      title={trUi("ui.aucune_reservation_trouvee")}
      description={trUi("ui.modifiez_vos_filtres_ou_votre_recherche_pour_afficher_les_re")}
      action={hasFilters ? <Button type="button" variant="outline" className="h-11" onClick={onReset}>{trUi("ui.effacer_les_filtres")}</Button> : undefined}
    />
  );
}

export function ReservationsView({
  initialSearch,
  initialReservationId,
  onOpenInvoice,
  createForVehicle,
  onCreateForVehicleHandled,
  createFormIntent,
  onCreateFormIntentHandled,
}: {
  initialReservationId?: string;
  onOpenInvoice?: (id: string) => void;
  initialSearch?: { query: string; nonce: number };
  createForVehicle?: { vehicleId: string; nonce: number; dates?: AvailabilityDates } | null;
  onCreateForVehicleHandled?: () => void;
  /**
   * Ouverture directe du formulaire de création, demandée depuis n'importe
   * quelle section (bouton « + » de la barre de navigation mobile). Appliquée
   * une seule fois par `nonce`, comme `createForVehicle`.
   */
  createFormIntent?: { nonce: number } | null;
  onCreateFormIntentHandled?: () => void;
} = {}) {
  const { t: trUi , lang } = useI18n();
  const [allReservations, setAllReservations] = useState<Reservation[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useNavigationReady(!loading);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("recent");
  const [search, setSearch] = useInitialSearch(initialSearch);
  const [selected, setSelected] = useState<Reservation | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [formVehicleId, setFormVehicleId] = useState("");
  const [formDates, setFormDates] = useState<AvailabilityDates>();
  const [handledVehicleNonce, setHandledVehicleNonce] = useState<number | null>(null);
  const [handledFormNonce, setHandledFormNonce] = useState<number | null>(null);
  const acknowledgedVehicleNonce = useRef<number | null>(null);
  const acknowledgedFormNonce = useRef<number | null>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [planningWeek, setPlanningWeek] = useState(() => new Date());

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    // Les sources secondaires ne doivent pas masquer l'échec (ou le succès)
    // du chargement principal des réservations.
    const [reservationsResult, vehiclesResult, clientsResult] = await Promise.allSettled([
      fetch("/api/reservations?sort=recent").then(async (response) => {
        if (!response.ok) throw new Error("Réservations indisponibles");
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error("Réponse réservations invalide");
        return data as Reservation[];
      }),
      fetch("/api/vehicles").then(async (response) => response.ok ? response.json() : null),
      fetch("/api/clients").then(async (response) => response.ok ? response.json() : null),
    ]);
    if (reservationsResult.status === "fulfilled") {
      setAllReservations(reservationsResult.value);
    } else {
      setLoadError(true);
    }
    if (vehiclesResult.status === "fulfilled" && Array.isArray(vehiclesResult.value)) setVehicles(vehiclesResult.value);
    if (clientsResult.status === "fulfilled" && Array.isArray(clientsResult.value)) setClients(clientsResult.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadData(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  if (createForVehicle && handledVehicleNonce !== createForVehicle.nonce) {
    setHandledVehicleNonce(createForVehicle.nonce);
    setEditing(null);
    setFormVehicleId(createForVehicle.vehicleId);
    setFormDates(createForVehicle.dates);
    setShowForm(true);
  }

  useEffect(() => {
    if (!createForVehicle || handledVehicleNonce !== createForVehicle.nonce || acknowledgedVehicleNonce.current === createForVehicle.nonce) return;
    acknowledgedVehicleNonce.current = createForVehicle.nonce;
    onCreateForVehicleHandled?.();
  }, [createForVehicle, handledVehicleNonce, onCreateForVehicleHandled]);

  // Demande d'ouverture du formulaire vide (bouton « + » mobile) : même
  // chemin que le bouton desktop « Nouvelle réservation » → `openForm()`.
  if (createFormIntent && handledFormNonce !== createFormIntent.nonce) {
    setHandledFormNonce(createFormIntent.nonce);
    setEditing(null);
    setFormVehicleId("");
    setFormDates(undefined);
    setShowForm(true);
  }

  useEffect(() => {
    if (!createFormIntent || handledFormNonce !== createFormIntent.nonce || acknowledgedFormNonce.current === createFormIntent.nonce) return;
    acknowledgedFormNonce.current = createFormIntent.nonce;
    onCreateFormIntentHandled?.();
  }, [createFormIntent, handledFormNonce, onCreateFormIntentHandled]);

  const openedReservationId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!initialReservationId || loading || loadError || openedReservationId.current === initialReservationId) return;
    const frame = requestAnimationFrame(() => {
      openedReservationId.current = initialReservationId;
      const match = allReservations.find(reservation => reservation.id === initialReservationId);
      if (match) setSelected(match);
      else toast.error(trUi("reservations.not_available"));
    });
    return () => cancelAnimationFrame(frame);
  }, [initialReservationId, loading, loadError, allReservations]);

  const reservations = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("fr-FR");
    const filtered = allReservations.filter((r) => {
      const matchesStatus = statusFilter === "all" || r.status === statusFilter;
      if (!matchesStatus) return false;
      if (!normalizedSearch) return true;
      return [
        [r.client.firstName, r.client.lastName].filter(Boolean).join(" "),
        [r.vehicle.brand, r.vehicle.model].join(" "),
        r.reference,
        r.vehicle.plate,
        r.vehicle.brand,
        r.vehicle.model,
        r.client.firstName,
        r.client.lastName,
        r.client.companyName,
      ].some((value) => value?.toLocaleLowerCase("fr-FR").includes(normalizedSearch));
    });
    return sortReservations(filtered, sortBy);
  }, [allReservations, search, sortBy, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<(typeof KPI_STATUS_KEYS)[number], number> = { pending: 0, confirmed: 0, active: 0, completed: 0 };
    allReservations.forEach((r) => {
      if (KPI_STATUS_KEYS.includes(r.status as (typeof KPI_STATUS_KEYS)[number])) counts[r.status as (typeof KPI_STATUS_KEYS)[number]] += 1;
    });
    return counts;
  }, [allReservations]);
  const newCount = allReservations.filter((r) => isFreshReservation(r.createdAt)).length;
  const totalRevenue = allReservations.reduce((sum, r) => sum + (r.status === "cancelled" ? 0 : Number(r.totalTTC) || 0), 0);

  const handleDelete = async (id: string) => {
    if (!confirm(trUi("reservations.confirm_delete"))) return;
    const response = await fetch(`/api/reservations/${id}`, { method: "DELETE" });
    if (response.ok) {
      toast.success(trUi("reservations.deleted"));
      setSelected(null);
      await loadData();
      emitCountersRefresh();
    } else {
      const error = await response.json().catch(() => ({}));
      toast.error(localizeApiError(error.error, lang) || trUi("action.http_delete").replace("{status}", String(response.status)));
    }
  };

  const handleStatusChange = async (r: Reservation, newStatus: string) => {
    if (newStatus === "cancelled" && r.status === "pending" && !confirm(trUi("reservations.confirm_reject"))) return;
    const response = await fetch(`/api/reservations/${r.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (response.ok) {
      toast.success(newStatus === "confirmed" ? trUi("reservations.confirmed") : newStatus === "cancelled" ? trUi("reservations.rejected") : trUi("reservations.updated"));
      const updated = await response.json();
      setSelected((current) => current?.id === r.id ? updated : current);
      await loadData();
      emitCountersRefresh();
    } else {
      const error = await response.json().catch(() => ({}));
      toast.error(localizeApiError(error.error, lang) || trUi("reservations.update_error"));
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSortBy("recent");
  };

  const openForm = (reservation: Reservation | null = null, vehicleId = "") => {
    setEditing(reservation);
    setFormVehicleId(vehicleId || reservation?.vehicleId || "");
    setFormDates(undefined);
    setShowForm(true);
  };

  const hasFilters = statusFilter !== "all" || search.trim().length > 0;
  const showTotals = (!loading && !loadError) || allReservations.length > 0;
  const filteredStatusLabel = statusFilter === "all" ? "" : RESERVATION_STATUS[statusFilter as keyof typeof RESERVATION_STATUS] ? trUi(`rstatus.${statusFilter}`) : statusFilter;
  const headerActions = <Button ref={createButtonRef} type="button" variant="brand" onClick={() => openForm()}>
    <Plus /> {trUi("dash.new_reservation")}
  </Button>;

  return (
    <PageShell
      className="min-h-full pb-8 text-ck-ink lg:pb-3"
      title={trUi("search.group.reservations")}
      typeIcon="date"
      description={trUi("ui.suivez_les_demandes_les_locations_en_cours_et_les_prochains_")}
      actions={headerActions}
    >
      <RegisterOverview title={trUi("ui.indicateurs_des_reservations")}>
      <dl className="reservation-summary" aria-label={trUi("ui.indicateurs_des_reservations")} aria-busy={loading}>
        <div><span className="register-card-icon"><AppIcon name="calendar" size="lg" /></span><dt>{trUi("search.group.reservations")}</dt><dd>{showTotals ? formatNumber(allReservations.length) : "—"}</dd>
          <dd className="reservation-summary-note"><small>{showTotals ? trUi(newCount === 1 ? "reservations.new_count_one" : "reservations.new_count").replace("{count}", String(newCount)) : trUi("reservations.all_periods")}</small></dd></div>
        <div><span className="register-card-icon"><AppIcon name="attention" size="lg" /></span><dt>{trUi("ui.demandes_a_traiter")}</dt><dd data-attention={showTotals && statusCounts.pending > 0}>{showTotals ? formatNumber(statusCounts.pending) : "—"}</dd>
          <dd className="reservation-summary-note"><small>{trUi("ui.en_attente_de_confirmation")}</small></dd></div>
        <div><span className="register-card-icon"><AppIcon name="payment" size="lg" /></span><dt>{trUi("ui.montant_des_reservations")}</dt><dd>{showTotals ? formatMAD(totalRevenue) : "—"}</dd>
          <dd className="reservation-summary-note"><small>{trUi("ui.ttc_hors_annulations")}</small></dd></div>
      </dl>
      </RegisterOverview>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <Tabs dir={lang === "ar" ? "rtl" : "ltr"} value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)} className="grid gap-(--workspace-group)">
          <section className="reservation-toolbar dispatch-register-controls" aria-label={trUi("ui.commandes_du_registre")}>
            <div className="reservation-statuses" role="group" aria-label={trUi("ui.filtrer_les_reservations")}>
              {SEGMENTS.map(({ key }) => (
                <button key={key} type="button" aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)} className="dispatch-status-choice">
                  {trUi(`reservations.segment.${key}`)}<span>{showTotals ? (key === "all" ? allReservations.length : statusCounts[key]) : "—"}</span>
                </button>
              ))}
            </div>
            <div className="reservation-controls">
              <div className="dispatch-reservation-search relative min-w-0">
                <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ck-muted" />
                <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label={trUi("ui.rechercher_une_reservation")}
                  placeholder={trUi("ui.client_vehicule_ref")} className="h-11 ps-9 shadow-none" />
              </div>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" className="reservation-filter mobile-filter-control" aria-label={trUi("ui.ouvrir_les_filtres")}>
                  <SlidersHorizontal /> {trUi("ui.filtres")}
                  {(statusFilter !== "all" || sortBy !== "recent") && <span className="reservation-filter-dot" aria-hidden="true" />}
                </Button>
              </SheetTrigger>
              <div className="reservation-view-switch shrink-0">
                <TabsList aria-label={trUi("ui.affichage_des_reservations")} className="h-auto min-h-10">
                  <TabsTrigger value="list" className="h-8 px-3 text-xs"><List className="size-3.5" />{trUi("ui.liste")}</TabsTrigger>
                  <TabsTrigger value="calendar" className="h-8 px-3 text-xs"><CalendarDays className="size-3.5" />{trUi("nav.calendar")}</TabsTrigger>
                  <TabsTrigger value="planning" className="h-8 px-3 text-xs"><CalendarRange className="size-3.5" />{trUi("ui.planning")}</TabsTrigger>
                </TabsList>
              </div>
            </div>
            <div className="dispatch-results-summary reservation-results">
              <p role="status">{loading ? trUi("reservations.loading") : loadError ? (allReservations.length ? trUi("reservations.last_result") : trUi("reservations.unavailable")) :
                `${trUi(reservations.length === 1 ? "reservations.results_one" : "reservations.results").replace("{count}", String(reservations.length))}${hasFilters ? trUi("reservations.of_total").replace("{total}", String(allReservations.length)) : ""}${filteredStatusLabel ? ` · ${filteredStatusLabel}` : ""}`}</p>
              {(hasFilters || sortBy !== "recent") &&
                <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>{trUi("ui.reinitialiser")}</Button>}
            </div>
          </section>

          {loadError && allReservations.length > 0 && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-ck-line bg-ck-surface px-4 py-3 text-ck-ink">
              <TypeIcon type="alert" />
              <span className="min-w-0 flex-1 text-sm">{trUi("reservations.load_error")}</span>
              <Button type="button" variant="outline" className="h-11" onClick={() => void loadData()}>{trUi("ui.reessayer")}</Button>
            </div>
          )}

          {VIEW_MODES.map((mode) => (
            <TabsContent key={mode} value={mode} className="min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              {loading && allReservations.length === 0 ? (
                <>
                  {mode === "list" ? (
                    <ReservationTable reservations={[]} loading sortBy={sortBy} onSort={setSortBy} onOpen={setSelected} onStatusChange={handleStatusChange} onEdit={openForm} />
                  ) : (
                    <Skeleton className="hidden h-96 rounded-xl xl:block" />
                  )}
                  <div className="space-y-5 xl:hidden">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-75 rounded-xl" />)}</div>
                </>
              ) : loadError && allReservations.length === 0 ? (
                <div role="alert">
                  <EmptyState
                    icon="alert"
                    title={trUi("reservations.load_error_title")}
                    description={trUi("reservations.check_connection")}
                    action={<Button type="button" className="h-11" onClick={() => void loadData()}>{trUi("ui.reessayer")}</Button>}
                  />
                </div>
              ) : reservations.length === 0 ? (
                <ReservationEmptyState onReset={clearFilters} hasFilters={hasFilters} />
              ) : (
                <>
                  {mode === "list" && (
                    <>
                      <ReservationTable reservations={reservations} loading={loading} sortBy={sortBy} onSort={setSortBy} onOpen={setSelected} onStatusChange={handleStatusChange} onEdit={openForm} />
                      <div className="space-y-5 xl:hidden">
                        {[
                          { key: "pending", label: trUi("rstatus.pending"), rows: reservations.filter((r) => r.status === "pending") },
                          { key: "active", label: trUi("reservations.group.active_today"), rows: reservations.filter((r) => r.status === "active") },
                          { key: "confirmed", label: trUi("reservations.segment.confirmed"), rows: reservations.filter((r) => r.status === "confirmed") },
                          { key: "history", label: trUi("ui.historique"), rows: reservations.filter((r) => ["completed", "cancelled", "no_show"].includes(r.status)) },
                        ].filter((group) => group.rows.length > 0).map((group) => {
                          const groupVisual = STATUS_VISUALS[group.key === "history" ? "completed" : group.key] ?? STATUS_VISUALS.completed;
                          return (
                            <section key={group.key} aria-labelledby={`reservation-group-${group.key}`}>
                              <div className="mb-3 flex items-center justify-between px-0.5">
                                <h2 id={`reservation-group-${group.key}`} className={cn("flex items-center gap-1.5 text-ck-meta font-semibold", groupVisual.groupText)}>
                                  <span aria-hidden="true" className={cn("size-1.5 rounded-full", groupVisual.dot)} />
                                  {group.label}
                                </h2>
                                <span className={cn("rounded-full px-2 py-0.5 text-ck-meta font-semibold tabular-nums", groupVisual.groupCount)}>{group.rows.length}</span>
                              </div>
                              <div className="reservation-card-list grid gap-3 md:grid-cols-2">
                                {group.rows.map((r) => <MobileReservationCard key={r.id} reservation={r} onOpen={() => setSelected(r)} onStatusChange={handleStatusChange} />)}
                              </div>
                            </section>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {mode === "calendar" && <CalendarMonthView reservations={reservations} month={calendarMonth} onMonthChange={setCalendarMonth} onOpen={setSelected} />}
                  {mode === "planning" && <PlanningWeekView reservations={reservations} weekDate={planningWeek} onWeekChange={setPlanningWeek} onOpen={setSelected} />}
                </>
              )}
            </TabsContent>
          ))}
        </Tabs>

        <SheetContent side="bottom" className="reservation-filter-sheet max-h-[88dvh] rounded-t-2xl border-t border-ck-line/60 bg-ck-surface p-0">
          <SheetHeader className="border-b border-ck-line px-5 py-4 text-start">
            <SheetTitle className="text-sm font-bold text-ck-ink">{trUi("ui.filtres_des_reservations")}</SheetTitle>
            <SheetDescription className="text-xs text-ck-muted">{trUi("ui.affinez_la_liste_par_statut_et_par_ordre_d_affichage")}</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 overflow-y-auto px-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-ck-ink">{trUi("ui.statut")}</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger aria-label={trUi("ui.statut")} className="h-11 w-full border-ck-line/60 bg-ck-surface"><SelectValue placeholder={trUi("ui.tous_les_statuts")} /></SelectTrigger>
                <SelectContent><SelectItem value="all">{trUi("ui.tous_les_statuts")}</SelectItem>{Object.keys(RESERVATION_STATUS).map((key) => <SelectItem key={key} value={key}>{trUi(`rstatus.${key}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-ck-ink">{trUi("ui.trier_par")}</Label>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortKey)}>
                <SelectTrigger aria-label={trUi("ui.trier_par")} className="h-11 w-full border-ck-line/60 bg-ck-surface"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.keys(SORT_OPTIONS).map((key) => <SelectItem key={key} value={key}>{trUi(`reservations.sort.${key}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <SheetFooter className="border-t border-ck-line bg-ck-surface px-5 py-4">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" className="h-11" onClick={clearFilters}>{trUi("ui.effacer")}</Button>
              <Button type="button" className="h-11" variant="brand" onClick={() => setFiltersOpen(false)}>{trUi("ui.afficher")} {reservations.length} {trUi(reservations.length > 1 ? "reservations.result_many" : "reservations.result_one")}</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {showForm && (
        <ReservationFormDialog
          reservation={editing}
          initialVehicleId={formVehicleId}
          initialDates={formDates}
          vehicles={vehicles}
          clients={clients}
          restoreFocus={createButtonRef}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); void loadData(); emitCountersRefresh(); }}
        />
      )}

      {selected && (
        <ReservationDetailDialog
          key={`${selected.id}-${selected.updatedAt || selected.createdAt}`}
          reservation={selected}
          onClose={() => setSelected(null)}
          onEdit={() => { setEditing(selected); setSelected(null); setShowForm(true); }}
          onDelete={() => handleDelete(selected.id)}
          onStatusChange={(status) => handleStatusChange(selected, status)}
          onOpenInvoice={onOpenInvoice}
          onUpdated={() => {
            void (async () => {
              const response = await fetch(`/api/reservations/${selected.id}`);
              if (response.ok) setSelected(await response.json());
            })();
            void loadData();
          }}
        />
      )}

      {/* Le bouton flottant mobile « Nouvelle réservation » a été retiré :
          sur mobile, la création passe par le menu de choix du « + » de la
          barre de navigation inférieure (cf. src/app/page.tsx). Le bouton
          desktop de l'en-tête (`hidden lg:inline-flex`) est inchangé. */}
    </PageShell>
  );
}

function ReservationStatusTimeline({ status }: { status: string }) {
  const { t: trUi, lang } = useI18n();
  const steps = [
    { key: "pending", label: "En attente" },
    { key: "confirmed", label: "Confirmée" },
    { key: "active", label: "En cours" },
    { key: "completed", label: "Terminée" },
  ];
  const currentIndex = steps.findIndex((step) => step.key === status);
  const cancelled = status === "cancelled" || status === "no_show";

  if (cancelled) {
    return <div className="flex items-center gap-2 rounded-xl border border-ck-line/60 bg-ck-sunken px-4 py-3 text-xs font-semibold text-ck-ink"><CircleX className="size-4 text-ck-muted" />{trUi("ui.reservation")} {lang === "fr" ? (STATUS_VISUALS[status]?.label.toLocaleLowerCase("fr-FR") || "clôturée") : trUi(`rstatus.${status}`)}</div>;
  }

  return (
    <div className="rounded-xl border border-ck-line/60 bg-ck-surface px-4 py-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-ck-ink">{trUi("ui.suivi_de_la_reservation")}</p>
        <span className="text-ck-meta font-medium text-ck-muted">{trUi("ui.etape")} {Math.max(1, currentIndex + 1)} {trUi("ui.sur_4")}</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {steps.map((step, index) => {
          const done = index < currentIndex || status === "completed";
          const current = index === currentIndex;
          return (
            <div key={step.key} className="relative flex min-w-0 flex-col items-center gap-2 text-center">
              {index < steps.length - 1 && <span className={cn("absolute start-1/2 top-3 h-0.5 w-full", index < currentIndex ? "bg-ck-success-solid" : "bg-ck-hover")} />}
              <span className={cn("relative z-[1] flex size-6 items-center justify-center rounded-full border-2 bg-ck-surface", done ? "border-ck-success-solid bg-ck-success-solid text-ck-on-success" : current ? "border-ck-warning-solid text-ck-warning" : "border-ck-line/60 text-ck-subtle")}>
                {done ? <Check className="size-3.5" /> : <span className={cn("size-1.5 rounded-full", current ? "bg-ck-warning-solid" : "bg-ck-hover")} />}
              </span>
              <span className={cn("max-w-full whitespace-normal break-words text-center text-xs leading-tight font-semibold", current ? "text-ck-ink" : done ? "text-success" : "text-ck-muted")}>{trUi(`rstatus.${step.key}`)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReservationDetailDialog({
  reservation: initialReservation,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
  onOpenInvoice,
  onUpdated,
}: {
  reservation: Reservation;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: string) => void;
  onOpenInvoice?: (id: string) => void;
  onUpdated?: () => void;
}) {
  const { t: trUi, lang } = useI18n();
  const [r, setR] = useState<Reservation>(initialReservation);
  const [departureReminder, setDepartureReminder] = useState<boolean | null>(null);
  const departureNotice = departureReminder === false ? null : (
    <p className="mb-2 flex items-start gap-2 rounded-lg border border-border p-2 text-sm">
      <AppIcon name="warning" tone="warning" size="sm" className="mt-0.5 shrink-0" />
      {departureReminder
        ? lang === "ar" ? "تحقق من تصريح السائق قبل تسليم المركبة." : "Vérifiez la déclaration du conducteur avant la remise du véhicule."
        : lang === "ar" ? "لم يتم التحقق من حالة التصريح." : "Statut de la déclaration non vérifié."}
    </p>
  );
  const [inspections, setInspections] = useState<any[]>([]);
  const [showInspectionForm, setShowInspectionForm] = useState<null | "checkout" | "checkin">(null);
  const [showSignDialog, setShowSignDialog] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [openingInvoice, setOpeningInvoice] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { t } = useI18n();
  // Lecture défensive : les réservations antérieures n'ont pas ce champ
  // (null) et les données importées à la main peuvent être partielles.
  const secondDriver = parseStoredSecondDriver(r.secondDriver);

  // Recharger la réservation depuis l'API
  const refreshReservation = async () => {
    try {
      const res = await fetch(`/api/reservations/${initialReservation.id}`);
      if (res.ok) {
        const updated = await res.json();
        setR(updated);
        onUpdated?.();
      }
    } catch {}
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/reservations/${initialReservation.id}/inspection`);
        if (res.ok) setInspections(await res.json());
      } catch {}
    })();
  }, [initialReservation.id, reloadKey]);

  const checkout = inspections.find((i) => i.type === "checkout");
  const checkin = inspections.find((i) => i.type === "checkin");

  // Détermine quels états des lieux sont possibles
  const canCheckout = !checkout && ["confirmed", "active"].includes(r.status);
  const canCheckin = !checkin && r.status === "active";

  const handleInspectionSaved = () => {
    setShowInspectionForm(null);
    setReloadKey((k) => k + 1);
    // Recharger la réservation (statut peut avoir changé)
    refreshReservation();
  };

  const openInvoice = async () => {
    if (!onOpenInvoice || openingInvoice) return;
    setOpeningInvoice(true);
    try {
      const res = await fetch("/api/invoices/from-reservation", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id }),
      });
      if (!res.ok) throw new Error();
      const invoice = await res.json();
      onOpenInvoice(invoice.id);
      emitCountersRefresh();
    } catch {
      toast.error(trUi("message.erreur_lors_de_la_creation_de_la_facture"));
    } finally {
      setOpeningInvoice(false);
    }
  };

  // Envoyer le lien de signature au client via le site public
  const handleSendSignLink = async () => {
    setSendingLink(true);
    try {
      const res = await fetch(`/api/reservations/${r.id}/send-signature-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        toast.success(trUi("message.lien_de_signature_envoye_au_client_par_email"));
      } else {
        toast.error(localizeApiError(data?.error, lang) || trUi("message.echec_de_l_envoi_du_lien"));
      }
    } catch {
      toast.error(trUi("message.impossible_d_envoyer_le_lien_de_signature"));
    } finally {
      setSendingLink(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent layout="sections" className="max-w-4xl" data-reservation-detail="">
        <DialogHeader className="border-b border-ck-line px-5 py-4 pe-12 text-start">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="truncate text-xl font-bold text-ck-ink">{trUi("ui.reservation")}</DialogTitle>
              <DialogDescription className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ck-muted">
                <span className="font-mono font-semibold text-ck-ink">{r.reference}</span>
                <span aria-hidden="true">·</span>
                <span>{localizedCreatedAt(r.createdAt, lang)}</span>
              </DialogDescription>
            </div>
            <StatusPill status={r.status} />
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4 px-5 py-5">
          <DetailOverview items={[
            { label: trUi("ui.client"), value: r.client.companyName || `${r.client.firstName} ${r.client.lastName}` },
            { label: trUi("ui.vehicule"), value: `${r.vehicle.brand} ${r.vehicle.model}` },
            { label: trUi("ui.depart"), value: formatDate(r.startDate) },
            { label: trUi("ui.total_ttc"), value: formatMAD(r.totalTTC) },
          ]} />
          <div className="overflow-hidden rounded-xl border border-ck-line/60 bg-ck-surface shadow-ck-1 ">
            <div className="relative h-36 overflow-hidden bg-ck-raised sm:h-44">
              <VehicleImage vehicle={r.vehicle} alt={`${r.vehicle.brand} ${r.vehicle.model}`} className="h-full w-full object-cover" fallback={<CarFront className="size-14 text-ck-muted" />} />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 text-ck-on-ink">
                <div className="min-w-0">
                  <p className="truncate text-xl font-bold tracking-tight text-ck-on-ink">{r.vehicle.brand} {r.vehicle.model}</p>
                  <PlateBadge plate={r.vehicle.plate} className="mt-1" />
                </div>
                <span className="shrink-0 rounded-sm bg-ck-ink/60 px-1.5 py-0.5 text-ck-meta font-semibold text-ck-on-ink">{r.vehicle.year}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="text-xs font-medium text-ck-muted">{r.vehicle.category.name} · {fuelLabel(r.vehicle.fuelType)}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ck-ink"><CarFront className="size-3.5" /> {formatNumber(r.vehicle.mileage)} {trUi("ui.km")}</span>
            </div>
          </div>

          <ReservationStatusTimeline status={r.status} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Card className="rounded-xl border-ck-line/60 p-4 shadow-none">
              <div className="flex items-center gap-2 text-ck-micro font-bold text-ck-muted"><UserRound className="size-3.5" /> {trUi("ui.client")}</div>
              <p className="mt-2 truncate text-sm font-bold text-ck-ink">{r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}</p>
              <a href={`tel:${r.client.phone}`} className="mt-1.5 flex items-center gap-1.5 text-xs text-ck-ink hover:text-ck-ink"><Phone className="size-3.5" />{r.client.phone}</a>
              {r.client.email && <a href={`mailto:${r.client.email}`} className="mt-1 flex items-center gap-1.5 truncate text-xs text-ck-muted hover:text-ck-ink"><Mail className="size-3.5 shrink-0" /><span className="truncate">{r.client.email}</span></a>}
              {r.client.cin && <p className="mt-1.5 font-mono text-ck-meta text-ck-muted">{trUi("ui.cin_f8d647")} {r.client.cin}</p>}
            </Card>
            <Card className="rounded-xl border-ck-line/60 p-4 shadow-none">
              <div className="flex items-center gap-2 text-ck-micro font-bold text-ck-muted"><CalendarDays className="size-3.5" /> {trUi("ui.periode_de_location")}</div>
              <p className="mt-2 text-sm font-bold text-ck-ink">{formatDate(r.startDate)} <span className="inline-block rtl:-scale-x-100">→</span> {formatDate(r.endDate)}</p>
              <p className="mt-1 text-xs text-ck-muted">{formatDateTime(r.startDate)} {trUi("ui.au")} {formatDateTime(r.endDate)}</p>
              <span className="mt-2 inline-flex rounded-full bg-ck-hover px-2 py-1 text-ck-meta font-semibold text-ck-ink">{lang === "ar" ? new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" }).format(reservationDays(r)) : `${reservationDays(r)} jours`}</span>
            </Card>
            {secondDriver && (
              <Card className="rounded-xl border-ck-line/60 p-4 shadow-none sm:col-span-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-2 text-ck-micro font-bold text-ck-muted">
                    <UserRound className="size-3.5" /> {t("reservation.second_driver.title")}
                  </div>
                  <span className="rounded-full bg-ck-hover px-2 py-0.5 text-ck-meta font-semibold text-ck-ink">
                    {t("reservation.second_driver.free")}
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-bold text-ck-ink">{displaySecondDriverName(secondDriver)}</p>
                <div className="mt-1.5 grid gap-1 text-xs text-ck-ink sm:grid-cols-2">
                  <p className="flex items-center gap-1.5 text-ck-ink">
                    <span className="text-ck-muted">{t("reservation.second_driver.id")} ·</span>
                    <span className="font-mono text-ck-micro">{secondDriver.idNumber || "—"}</span>
                  </p>
                  <p className="flex items-center gap-1.5 text-ck-ink">
                    <span className="text-ck-muted">{t("reservation.second_driver.license")} ·</span>
                    <span className="font-mono text-ck-micro">{secondDriver.licenseNumber || "—"}</span>
                  </p>
                  {secondDriver.phone && (
                    <a href={`tel:${secondDriver.phone}`} title={t("reservation.second_driver.phone")} className="flex items-center gap-1.5 text-xs text-ck-ink hover:text-ck-ink sm:col-span-2">
                      <Phone className="size-3.5" /> {secondDriver.phone}
                    </a>
                  )}
                </div>
              </Card>
            )}
          </div>

        {/* Période */}
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="h-eyebrow">{trUi("ui.depart")}</p>
              <p className="h-data-2 mt-1.5 tabular-nums">{formatDateTime(r.startDate)}</p>
            </div>
            <div className="flex-1 mx-4" />
            <div className="text-center">
              <p className="h-amount-xl tabular-nums">{r.days}</p>
              <p className="h-eyebrow mt-0.5">{trUi("reservations.day_label")}</p>
            </div>
            <div className="flex-1 mx-4" />
            <div className="text-end">
              <p className="h-eyebrow">{trUi("ui.retour")}</p>
              <p className="h-data-2 mt-1.5 tabular-nums">{formatDateTime(r.endDate)}</p>
            </div>
          </div>
        </Card>

        {/* Pricing */}
        <Card className="bg-ck-raised dark:bg-ck-raised">
          <CardContent className="space-y-2 p-4">
            <div className="flex justify-between text-sm">
              <span className="h-meta">{trUi("ui.tarif_journalier_ttc")}</span>
              <Amount variant="muted" className="text-sm">{formatMAD(r.dailyPriceHT)}</Amount>
            </div>
            <div className="flex justify-between text-sm">
              <span className="h-meta">{trUi("reservations.subtotal")} ({lang === "ar" ? new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" }).format(r.days) : `${r.days} jours`})</span>
              <Amount variant="muted" className="text-sm">{formatMAD(r.subtotalHT)}</Amount>
            </div>
            {r.tvaAmount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="h-meta flex items-center gap-1">
                <AppIcon name="tax" size="sm" /> {trUi("reservations.vat")}
              </span>
              <Amount variant="muted" className="text-sm">{formatMAD(r.tvaAmount)}</Amount>
            </div>
            )}
            <div className="pt-2.5 flex items-baseline justify-between gap-3">
              <span className="h-eyebrow">{trUi("ui.total_ttc")}</span>
              <Amount variant="neutral" className="text-[length:var(--type-h3)] leading-8">{formatMAD(r.totalTTC)}</Amount>
            </div>
            {r.tvaAmount <= 0 && r.totalTTC > 0 && (
              <p className="text-ck-meta text-ck-muted">{trUi("ui.tva_20_incluse")}</p>
            )}
            <div className="flex justify-between rounded-md bg-teal-tint px-2 py-1 text-xs">
              {/* Caution retenue (pas encaissée) : sarcelle teal. */}
              <span className="h-meta text-teal">{trUi("ui.caution")}</span>
              <Amount variant="neutral" className="text-teal">{formatMAD(r.depositAmount)}</Amount>
            </div>
            {r.paidAmount > 0 && r.paidAmount < r.totalTTC && (
              <div className="flex justify-between text-xs">
                <span className="font-medium text-ck-danger">{trUi("ui.reste_a_payer")}</span>
                <Amount variant="negative" className="text-sm">{formatMAD(r.totalTTC - r.paidAmount)}</Amount>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Notes */}
        {(r.checkoutNotes || r.checkinNotes || r.options) && (
          <div className="space-y-2">
            {r.options && (() => {
              const opts = parseBookingOptions(r.options);
              return (
                <div className="rounded-lg p-3 bg-ck-surface">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ck-muted">
                    <AppIcon name="document" size="sm" /> {trUi("ui.options")}
                  </p>
                  {opts.labels.length > 0 ? (
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {opts.options.length > 0
                        ? opts.options.map((o, i) => (
                            <li key={i} className="flex justify-between gap-3">
                              <span>{o.label}</span>
                              <span className="text-ck-muted">
                                {o.pricePerDayHT ? `${o.pricePerDayHT} MAD/j` : ""}
                                {o.totalHT ? ` · ${o.totalHT} MAD HT` : ""}
                              </span>
                            </li>
                          ))
                        : opts.labels.map((l, i) => <li key={i}>{l}</li>)}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-ck-muted">{trUi("ui.aucune_option")}</p>
                  )}

                  {/* Lieux transmis par le site public (encodés dans options) */}
                  {(opts.pickupLocation || opts.dropoffLocation) && (
                    <div className="mt-2 space-y-0.5 pt-2 text-sm">
                      {opts.pickupLocation && (
                        <p><span className="text-ck-muted">{trUi("ui.prise_en_charge")}</span> {opts.pickupLocation}</p>
                      )}
                      {opts.dropoffLocation && (
                        <p><span className="text-ck-muted">{trUi("ui.restitution")}</span> {opts.dropoffLocation}</p>
                      )}
                    </div>
                  )}

                  {opts.optionsHT !== null && opts.optionsHT > 0 && (
                    <p className="mt-2 text-xs text-ck-muted">
                      {trUi("ui.options_b95e49")} {opts.optionsHT} MAD HT
                      {opts.source === "website" ? ` · ${trUi("reservations.website_source")}` : ""}
                    </p>
                  )}
                </div>
              );
            })()}
            {r.checkoutNotes && (
              <div className="rounded-lg p-3 bg-ck-surface">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ck-muted">
                  <AppIcon name="document" size="sm" /> {trUi("ui.etat_des_lieux_de_depart")}
                </p>
                <p className="mt-1 text-sm">{r.checkoutNotes}</p>
              </div>
            )}
            {r.checkinNotes && (
              <div className="rounded-lg p-3 bg-ck-surface">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-ck-muted">
                  <AppIcon name="document" size="sm" /> {trUi("ui.etat_des_lieux_de_retour")}
                </p>
                <p className="mt-1 text-sm">{r.checkinNotes}</p>
              </div>
            )}
          </div>
        )}

        {/* Section États des lieux */}
        <div className="rounded-lg p-4 bg-ck-sunken/20">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <AppIcon name="checklist-done" tone="neutral" size="sm" /> {trUi("ui.etats_des_lieux")}
            </h3>
            <span className="text-xs text-ck-muted">
              {inspections.length}/2 {trUi("reservations.completed_inspections")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* État des lieux de départ */}
            <div className={cn(
              "rounded-md p-3 bg-ck-surface",
              checkout ? "bg-success-soft" : ""
            )}>
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <AppIcon name="document" size="sm" /> {trUi("ui.depart_retrait")}
                </p>
                {checkout ? (
                  <AppIcon name="success" tone="success" size="sm" />
                ) : (
                  <AppIcon name="clock" tone="neutral" size="sm" />
                )}
              </div>
              {checkout ? (
                <div className="mt-2 space-y-1 text-xs">
                  <p className="text-ck-muted">
                    {formatDate(checkout.inspectedAt)} · {checkout.inspectedBy}
                  </p>
                  <p>{trUi("ui.kilometrage_5f8c09")} <span className="font-medium">{formatNumber(checkout.mileage)} {trUi("ui.km")}</span></p>
                  <p>{trUi("ui.carburant_6176ea")} <span className="font-medium">{checkout.fuelLevel}/8</span></p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => window.open(`/api/reservations/${r.id}/inspection-pdf?inspectionId=${checkout.id}&lang=${lang}`, "_blank", "noopener,noreferrer")}
                    >
                      <AppIcon name="document" size="sm" /> {trUi("reservations.inspection_pdf")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  {canCheckout && departureNotice}
                  <Button
                    size="sm"
                    variant={canCheckout ? "ink" : "ghost"}
                    disabled={!canCheckout}
                    className="gap-1.5 w-full text-xs"
                    onClick={() => setShowInspectionForm("checkout")}
                  >
                    <AppIcon name="add" size="sm" /> {trUi("ui.faire_l_etat_des_lieux_de_depart")}
                  </Button>
                  {!canCheckout && (
                    <p className="mt-1 text-ck-meta text-ck-muted">{trUi("ui.disponible_apres_confirmation")}</p>
                  )}
                </div>
              )}
            </div>

            {/* État des lieux de retour */}
            <div className={cn(
              "rounded-md p-3 bg-ck-surface",
              checkin ? "bg-success-soft" : ""
            )}>
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  <AppIcon name="document" size="sm" /> {trUi("ui.retour_restitution")}
                </p>
                {checkin ? (
                  <AppIcon name="success" tone="success" size="sm" />
                ) : (
                  <AppIcon name="clock" tone="neutral" size="sm" />
                )}
              </div>
              {checkin ? (
                <div className="mt-2 space-y-1 text-xs">
                  <p className="text-ck-muted">
                    {formatDate(checkin.inspectedAt)} · {checkin.inspectedBy}
                  </p>
                  <p>{trUi("ui.kilometrage_5f8c09")} <span className="font-medium">{formatNumber(checkin.mileage)} {trUi("ui.km")}</span></p>
                  <p>{trUi("ui.carburant_6176ea")} <span className="font-medium">{checkin.fuelLevel}/8</span></p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => window.open(`/api/reservations/${r.id}/inspection-pdf?inspectionId=${checkin.id}&lang=${lang}`, "_blank", "noopener,noreferrer")}
                    >
                      <AppIcon name="document" size="sm" /> {trUi("reservations.inspection_pdf")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <Button
                    size="sm"
                    variant={canCheckin ? "ink" : "ghost"}
                    disabled={!canCheckin}
                    className="gap-1.5 w-full text-xs"
                    onClick={() => setShowInspectionForm("checkin")}
                  >
                    <AppIcon name="add" size="sm" /> {trUi("ui.faire_l_etat_des_lieux_de_retour")}
                  </Button>
                  {!canCheckin && (
                    <p className="mt-1 text-ck-meta text-ck-muted">{trUi("ui.disponible_quand_la_location_est_active")}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions secondaires ; les décisions principales restent dans le pied fixe du tiroir. */}
        <div className="flex flex-wrap gap-2">
          {r.status === "confirmed" && (
            <Button type="button" size="sm" variant="outline" onClick={() => {
              if (confirm(lang === "ar" ? "إلغاء هذا الحجز؟" : "Annuler cette réservation ?")) onStatusChange("cancelled");
            }}>{lang === "ar" ? "إلغاء الحجز" : "Annuler la réservation"}</Button>
          )}
          {/* Contrat PDF */}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-brand hover:bg-brand-soft"
            onClick={() => window.open(`/api/reservations/${r.id}/contract?lang=${lang}`, "_blank")}
          >
            <AppIcon name="document" size="sm" /> {trUi("ui.contrat_pdf")}
          </Button>
          {/* Signature électronique du contrat (badge basé sur signedAt, qui
              est dans le payload ; clientSignature est omise globalement) */}
          <Button
            size="sm"
            variant={r.signedAt ? "outline" : "brand"}
            className={cn(
              "gap-1.5",
              r.signedAt
                ? "text-success hover:bg-success-soft"
                : ""
            )}
            onClick={() => setShowSignDialog(true)}
          >
            {r.signedAt ? (
              <>
                <AppIcon name="success" size="sm" /> {trUi("ui.signe")}
              </>
            ) : (
              <>
                <AppIcon name="signature" size="sm" /> {trUi("ui.faire_signer")}
              </>
            )}
          </Button>
          {/* Envoyer le lien de signature au client (site public) */}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 text-ck-info hover:bg-ck-info-soft"
            onClick={handleSendSignLink}
            disabled={sendingLink}
          >
            {sendingLink ? (
              <>
                <AppIcon name="loading" size="sm" className="animate-spin" /> {trUi("ui.envoi_en_cours")}
              </>
            ) : (
              <>
                <AppIcon name="send" size="sm" /> {trUi("ui.envoyer_le_lien")}
              </>
            )}
          </Button>
          {/* Envoyer le lien de signature par WhatsApp + copier le lien
              (lien généré côté serveur ; masqué si contrat déjà signé) */}
          <WhatsAppSignatureActions
            reservationId={r.id}
            clientFirstName={r.client.firstName}
            clientPhone={r.client.phone}
            secondDriver={secondDriver}
            signedAt={r.signedAt}
          />
          {onOpenInvoice && r.status !== "completed" && (
            <Button size="sm" variant="outline" disabled={openingInvoice} onClick={openInvoice}>
              <AppIcon name="receipt" size="sm" /> {lang === "ar" ? "إنشاء أو فتح الفاتورة" : "Créer ou ouvrir la facture"}
            </Button>
          )}
          {/* Reçu de caution (prise) */}
          {r.depositAmount > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-ck-warning hover:bg-ck-warning-soft"
              onClick={() => window.open(`/api/reservations/${r.id}/deposit-receipt?action=take&lang=${lang}`, "_blank", "noopener,noreferrer")}
            >
              <AppIcon name="security" size="sm" /> {trUi("reservations.deposit_receipt_take")}
            </Button>
          )}
          {/* Reçu de caution (restitution) */}
          {r.depositAmount > 0 && (r.status === "completed" || r.status === "active") && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-ck-info hover:bg-ck-info-soft"
              onClick={() => window.open(`/api/reservations/${r.id}/deposit-receipt?action=return&lang=${lang}`, "_blank", "noopener,noreferrer")}
            >
              <AppIcon name="security" size="sm" /> {trUi("reservations.deposit_receipt_return")}
            </Button>
          )}
        </div>

        {/* Déclaration préalable Tasrih-Saeq (saisie manuelle sur le portail) */}
        <div className="mt-4 rounded-xl p-4 bg-ck-surface">
          <TasrihPreDeclarationPanel key={`${r.id}:${r.startDate}:${r.endDate}:${r.status}`} reservationId={r.id} onDepartureReminder={setDepartureReminder} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ck-line pt-3">
          <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <AppIcon name="delete" size="sm" /> {trUi("common.delete")}
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onEdit}>
            <AppIcon name="edit" size="sm" /> {trUi("ui.modifier_la_reservation")}
          </Button>
        </div>
      </DialogBody>
      <DialogFooter className="block">
        {r.status === "confirmed" && departureNotice}
        {r.status === "pending" ? (
          <div className="grid grid-cols-1 sm:grid-cols-[0.8fr_1.5fr] gap-2">
            <Button type="button" variant="destructive-outline" className="h-11 gap-1.5" onClick={() => onStatusChange("cancelled")}><X className="size-4" />{trUi("common.cancel")}</Button>
            <Button type="button" className="min-h-11 whitespace-normal gap-1.5 bg-ck-success-solid font-semibold text-ck-on-success hover:bg-ck-success-solid" onClick={() => onStatusChange("confirmed")}><Check className="size-4" />{trUi("ui.confirmer_la_reservation")}</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-11" onClick={onClose}>{trUi("common.close")}</Button>
            {r.status === "confirmed" ? (
              <Button type="button" className="h-11 gap-1.5 bg-info-solid text-on-info hover:bg-info-solid" onClick={() => canCheckout ? setShowInspectionForm("checkout") : onStatusChange("active")}><Check className="size-4" />{lang === "ar" ? "تسجيل تسليم المفاتيح" : "Enregistrer la remise des clés"}</Button>
            ) : r.status === "active" ? (
              <Button type="button" className="h-11 gap-1.5 bg-ck-success-solid text-ck-on-success hover:bg-ck-success-solid" onClick={() => canCheckin ? setShowInspectionForm("checkin") : onStatusChange("completed")}><Check className="size-4" />{lang === "ar" ? "تسجيل الإرجاع" : "Enregistrer le retour"}</Button>
            ) : r.status === "completed" && onOpenInvoice ? (
              <Button type="button" className="min-h-11 gap-1.5" variant="brand" disabled={openingInvoice} onClick={openInvoice}>
                <AppIcon name="receipt" size="sm" /> {lang === "ar" ? "إنشاء أو فتح الفاتورة" : "Créer ou ouvrir la facture"}
              </Button>
            ) : (
              <Button type="button" className="h-11 gap-1.5" variant="brand" onClick={onEdit}><Pencil className="size-4" />{trUi("common.edit")}</Button>
            )}
          </div>
        )}
      </DialogFooter>
      </DialogContent>

      {/* Formulaire d'état des lieux */}
      {showInspectionForm && (
        <InspectionFormDialog
          reservationId={r.id}
          type={showInspectionForm}
          vehicle={{
            brand: r.vehicle.brand,
            model: r.vehicle.model,
            plate: r.vehicle.plate,
            mileage: r.vehicle.mileage,
            fuelType: r.vehicle.fuelType,
          }}
          clientName={r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}
          departureNotice={departureNotice}
          defaultMileage={showInspectionForm === "checkout" ? (r.vehicle.mileage || 0) : (r.startMileage || r.vehicle.mileage || 0)}
          onClose={() => setShowInspectionForm(null)}
          onSaved={handleInspectionSaved}
        />
      )}

      {/* Dialog de signature du contrat */}
      {showSignDialog && (
        <ContractSignDialog
          reservationId={r.id}
          reservationRef={r.reference}
          clientName={r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}
          clientFirstName={r.client.firstName}
          clientPhone={r.client.phone}
          secondDriver={secondDriver}
          existingClientSignature={r.clientSignature}
          signedAt={r.signedAt}
          existingOwnerSignature={r.ownerSignature}
          ownerSignedAt={r.ownerSignedAt}
          onClose={() => setShowSignDialog(false)}
          onSigned={() => {
            setShowSignDialog(false);
            refreshReservation();
          }}
        />
      )}
    </Dialog>
  );
}

function ReservationFormDialog({
  reservation,
  initialVehicleId,
  initialDates,
  vehicles,
  clients,
  restoreFocus,
  onClose,
  onSaved,
}: {
  reservation: Reservation | null;
  initialVehicleId?: string;
  initialDates?: AvailabilityDates;
  vehicles: any[];
  clients: any[];
  restoreFocus: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: trUi, lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [vehicleId, setVehicleId] = useState(reservation?.vehicleId || initialVehicleId || "");
  // Sans dates sélectionnées, les deux champs partent du MÊME relevé de l'horloge de Casablanca, effectué
  // une seule fois à l'ouverture du dialog (`useState` paresseux). Ce
  // composant n'est pas rendu côté serveur (monté sur clic) : aucune valeur
  // figée au build ni divergence d'hydratation possible. Rien ne les réécrit
  // ensuite — une date corrigée par l'agent reste celle qu'il a saisie, et une
  // réservation existante revient telle quelle (voir `@/lib/reservation-dates`).
  const [dates, setDates] = useState(() => !reservation && initialDates ? datesDepuisDisponibilite(initialDates) : champsDatesReservation(reservation));
  const startDate = dates.depart;
  const endDate = dates.retour;
  const majDate = (champ: "depart" | "retour") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDates((actuelles) => ({ ...actuelles, [champ]: e.target.value }));
  const isEdit = !!reservation;
  // Départ déjà passé : un simple signalement, jamais un blocage ni un
  // `min` — une prise en charge convenue par téléphone se régularise après.
  const departPasse = isEdit ? null : alerteDepartDejaPasse(startDate);

  const preview = (() => {
    if (!vehicleId || !startDate || !endDate) return null;
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return null;
    const days = Math.max(1, Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return null;
    const rates = effectiveVehicleRates(vehicle);
    const dailyPriceHT = dailyRateForDuration(rates, days);
    const { total } = computeBookingPrice(dailyPriceHT, days);
    const depositAmount = suggestedDeposit(dailyPriceHT);
    return { dailyPriceHT, days, subtotalHT: total, tvaAmount: 0, totalTTC: total, depositAmount };
  })();

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const formData = new FormData(e.currentTarget);
      const data = Object.fromEntries(formData.entries());
      const url = isEdit ? `/api/reservations/${reservation!.id}` : "/api/reservations";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success(isEdit ? trUi("reservations.saved_edit") : trUi("reservations.saved_create"));
        onSaved();
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("reservations.save_error"));
      }
    } catch {
      toast.error(lang === "fr"
        ? "Impossible de confirmer l’enregistrement. Vérifiez le dossier avant de réessayer."
        : "تعذر تأكيد الحفظ. تحقق من الملف قبل إعادة المحاولة.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !savingRef.current) onClose(); }}>
      <DialogContent layout="sections" className="max-w-2xl" data-reservation-form="" showCloseButton={!saving}
        onEscapeKeyDown={event => { if (savingRef.current) event.preventDefault(); }}
        onPointerDownOutside={event => { if (savingRef.current) event.preventDefault(); }}
        onCloseAutoFocus={event => {
          if (!isEdit && restoreFocus.current) {
            event.preventDefault();
            restoreFocus.current.focus({ preventScroll: true });
          }
        }}>
        <DialogHeader>
          <DialogTitle>{isEdit ? trUi("ui.modifier_la_reservation") : trUi("dash.new_reservation")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.les_tarifs_sont_ttc_tva_20_incluse_le_tarif_degressif_est_ca")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} data-dialog-form="">
          <DialogBody className="space-y-4">
          {/* Véhicule + Client */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="vehicleId">{trUi("ui.vehicule_a16214")}</Label>
              <Select name="vehicleId" value={vehicleId} onValueChange={setVehicleId}>
                <SelectTrigger id="vehicleId" className="w-full"><SelectValue placeholder={trUi("ui.selectionner")} /></SelectTrigger>
                <SelectContent>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.brand} {v.model} · {v.plate} ({v.category.name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clientId">{trUi("reservations.client_required")}</Label>
              <Select name="clientId" defaultValue={reservation?.clientId || ""}>
                <SelectTrigger id="clientId" className="w-full"><SelectValue placeholder={trUi("ui.selectionner")} /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.companyName || `${c.firstName} ${c.lastName}`} {c.cin ? `· CIN ${c.cin}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Dates — une seule colonne sur mobile (champs pleine largeur) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="startDate">{trUi("ui.date_de_depart")}</Label>
              <Input
                id="startDate"
                name="startDate"
                type="datetime-local"
                required
                value={startDate}
                onChange={majDate("depart")}
              />
              {/* Sous le champ, jamais à sa place : le pré-remplissage reste
                  une proposition, et l'avertissement d'heure passée ne bloque
                  pas l'envoi. Même emplacement pour les deux messages → aucune
                  hauteur gagnée/perdue à 375 px quand l'agent change la date. */}
              {!isEdit && initialDates && <p className="text-xs text-ck-muted">{trUi("ui.dates_selectionnees_verifiez_les_heures_proposees_heure_du_m")}</p>}
              {!isEdit && (departPasse ? (
                <p
                  role="status"
                  className="tone-warning flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-xs leading-snug"
                >
                  <AppIcon name="warning" className="mt-px" />
                  <span>
                    {trUi("reservations.past_departure").replace("{time}", `\u2068${departPasse.horloge}\u2069`)}
                  </span>
                </p>
              ) : !initialDates ? (
                <p className="text-xs text-ck-muted">
                  {trUi("ui.pre_rempli_sur_aujourd_hui_heure_du_maroc_modifiable")}
                </p>
              ) : null)}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="endDate">{trUi("ui.date_de_retour")}</Label>
              <Input
                id="endDate"
                name="endDate"
                type="datetime-local"
                required
                value={endDate}
                onChange={majDate("retour")}
              />
            </div>
          </div>

          {/* Statut + Paiement — une colonne sur mobile */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="status">{trUi("ui.statut")}</Label>
              <Select name="status" defaultValue={reservation?.status || "confirmed"}>
                <SelectTrigger id="status" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(RESERVATION_STATUS).map((k) => (
                    <SelectItem key={k} value={k}>{trUi(`rstatus.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentStatus">{trUi("ui.paiement")}</Label>
              <Select name="paymentStatus" defaultValue={reservation?.paymentStatus || "unpaid"}>
                <SelectTrigger id="paymentStatus" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(PAYMENT_STATUS).map((k) => (
                    <SelectItem key={k} value={k}>{trUi(`payment.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentMethod">{trUi("ui.methode")}</Label>
              <Select name="paymentMethod" defaultValue={reservation?.paymentMethod || ""}>
                <SelectTrigger id="paymentMethod" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {Object.keys(PAYMENT_METHOD).map((k) => (
                    <SelectItem key={k} value={k}>{trUi(`payment_method.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Aperçu pricing */}
          {preview && (
            <Card className="bg-ck-raised dark:bg-ck-raised">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-ck-muted">
                  <AppIcon name="wallet" size="sm" /> {trUi("ui.apercu_tarification_calcule")}
                </div>
                <div className="mt-2 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-ck-muted">{trUi("reservations.rate_days").replace("{days}", lang === "ar" ? new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit: "day", unitDisplay: "long" }).format(preview.days) : String(preview.days))}</span>
                    <span className="font-medium">{formatMAD(preview.dailyPriceHT)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ck-muted">{trUi("ui.sous_total")}</span>
                    <span className="font-medium">{formatMAD(preview.subtotalHT)}</span>
                  </div>
                  <div className="pt-1.5 flex justify-between">
                    <span className="font-semibold">{trUi("ui.total_ttc")}</span>
                    <span className="text-lg font-bold">{formatMAD(preview.totalTTC)}</span>
                  </div>
                  {preview.totalTTC > 0 && (
                    <p className="text-ck-meta text-ck-muted">{trUi("ui.tva_20_incluse")}</p>
                  )}
                  <div className="flex justify-between text-xs text-ck-muted">
                    <span>{trUi("ui.caution_suggeree")}</span>
                    <span>{formatMAD(preview.depositAmount)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="options">{trUi("ui.options_siege_bebe_gps_etc")}</Label>
            <Input id="options" name="options" defaultValue={reservation?.options || ""} placeholder={trUi("ui.siege_bebe_gps")} />
          </div>

          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} aria-busy={saving}>
              {saving ? trUi("common.saving") : isEdit ? trUi("common.save") : trUi("reservations.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
