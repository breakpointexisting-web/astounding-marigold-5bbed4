"use client";

import { WorkspaceCommandBar, WorkspaceMetricStrip, WorkspacePageHeader, WorkspaceSearch } from "@/components/shared/workspace-register";
import { CalendarAvailability } from "@/components/views/calendar-availability";
import type { AvailabilityDates } from "@/lib/rental-availability";
import { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate } from "@/lib/format";
import { RESERVATION_STATUS } from "@/lib/constants";
import { ReservationStatusBadge } from "@/components/shared/badges";
import { SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PlateBadge } from "@/components/cockpit/ck-primitives";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { useI18n } from "@/lib/i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import { CalendarMobile } from "@/components/views/calendar-mobile";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/cockpit/dashboard-cockpit";
import { calendarDayBounds, calendarRowGeometry, shiftContinuousCalendarWindow } from "@/lib/calendar-planning-layout";
import { dateDuJourMaroc, FUSEAU_MAROC, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";

/* Le premier token est partagé par les barres et les pastilles de l'agenda. */
export const BAR_TONES: Record<string, string> = {
  confirmed: "calendar-tone-confirmed",
  active: "calendar-tone-active",
  completed: "calendar-tone-completed",
  pending: "calendar-tone-pending",
  no_show: "calendar-tone-danger",
  overdue: "calendar-tone-danger",
};

type RangeMode = "week" | "14d" | "month";
type Density = "comfort" | "compact";

const CALENDAR_DAY_COLUMN_WIDTH = 84;
const CALENDAR_VEHICLE_COLUMN_WIDTH = 240;
const CALENDAR_MOBILE_VEHICLE_COLUMN_WIDTH = 110;

interface ImmobilisationBlock {
  id: string;
  reference: string;
  startDate: string;
  endDate: string;
  openEnded: boolean;
  active: boolean;
  vehicle: { brand: string; model: string; plate: string };
}

interface CalEvent {
  id: string;
  reference: string;
  status: string;
  startDate: string;
  endDate: string;
  days: number;
  totalTTC: number;
  paymentStatus: string;
  vehicle: { brand: string; model: string; plate: string };
  client: { name: string };
}

/* Contrôle segmenté (Semaine | 14 jours | Mois / Confort | Compact) — purement visuel. */
function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-line/60 bg-surface-hover p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={cn(
            "flex min-h-11 min-w-11 items-center rounded-md px-3 text-ck-meta font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
            value === o.value
              ? "bg-surface-card text-ink shadow-sm dark:shadow-none"
              : "text-ck-muted hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CalendarView({ availability, onReserve, onOpenReservation }: { availability?: AvailabilityDates; onReserve?: (vehicleId: string, dates: AvailabilityDates) => void; onOpenReservation?: (id: string) => void } = {}) {
  const { lang, dir, t } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [currentDate, setCurrentDate] = useState(() => {
    if (availability) return new Date(`${availability.from}T12:00:00`);
    const now = jourCivilMaroc(new Date());
    return new Date(now.annee, now.mois - 1, now.jour, 12);
  });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [blocks, setBlocks] = useState<ImmobilisationBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [desktopView, setDesktopView] = useState<"timeline" | "month">("timeline");
  const [mobileTimeline, setMobileTimeline] = useState(false);

  /* --- État purement visuel de la frise (aucune incidence sur les données) --- */
  // null = défaut responsif : 7 jours sur mobile, 14 jours sur desktop.
  const [viewMode, setViewMode] = useState<RangeMode | null>(null);
  const [density, setDensity] = useState<Density>("comfort");
  const isMobile = useIsMobile();
  const mode: RangeMode = viewMode ?? (isMobile ? "week" : "14d");
  const compact = density === "compact";

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthLabel = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { month: "long", year: "numeric" }).format(currentDate);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const anchorDay = currentDate.getDate();
  const span = mode === "week" ? 7 : mode === "14d" ? 14 : 0;
  const includeNext = anchorDay + Math.max(span, isMobile ? 7 : 0) - 1 > daysInMonth;
  const adjacentKey = (offset: number) => {
    const d = new Date(year, month + offset, 1, 12);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  // La requête mensuelle existante peut commencer en UTC avant minuit marocain.
  // Charger aussi le mois précédent évite de perdre les événements de la première heure.
  const previousKey = adjacentKey(-1);
  const nextKey = includeNext ? adjacentKey(1) : "";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const frame = window.requestAnimationFrame(async () => {
      setLoading(true);
      setLoadError(false);
      setEvents([]);
      setBlocks([]);
      try {
        const results = await Promise.all([previousKey, monthKey, nextKey].filter(Boolean).map(async key => {
          const res = await fetch(`/api/calendar?month=${key}`, { signal });
          if (!res.ok) throw new Error("Calendrier indisponible");
          return res.json() as Promise<{ events: CalEvent[]; blocks: ImmobilisationBlock[] }>;
        }));
        if (signal.aborted) return;
        const bookings = new Map<string, CalEvent>();
        const unavailable = new Map<string, ImmobilisationBlock>();
        for (const data of results) {
          for (const event of data.events || []) bookings.set(event.id, event);
          for (const block of data.blocks || []) {
            const previous = unavailable.get(block.id);
            if (!previous || new Date(block.endDate) > new Date(previous.endDate)) unavailable.set(block.id, block);
          }
        }
        setEvents([...bookings.values()]);
        setBlocks([...unavailable.values()]);
      } catch {
        if (!signal.aborted) {
          setEvents([]);
          setBlocks([]);
          setLoadError(true);
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    });
    return () => { window.cancelAnimationFrame(frame); controller.abort(); };
  }, [monthKey, previousKey, nextKey, retryCount]);

  // Le calendrier mensuel et les fenêtres glissantes partagent les mêmes données.
  const days: number[] = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Fenêtre affichée : 7 / 14 jours ancrés sur le jour courant, ou mois entier.
  const step = mode === "week" ? 7 : mode === "14d" ? 14 : daysInMonth;
  const windowDays =
    mode === "month"
      ? days
      : Array.from({ length: step }, (_, index) => anchorDay + index);
  const colCount = windowDays.length;

  // Événements pour un jour donné (inchangé)
  const boundsCache = useMemo(() => {
    const [y, m] = monthKey.split("-").map(Number);
    const length = new Date(y, m, 0).getDate() + 14;
    return Array.from({ length }, (_, index) => calendarDayBounds(y, m - 1, index + 1));
  }, [monthKey]);
  const dayBounds = (day: number) => boundsCache[day - 1];
  const query = search.trim().toLocaleLowerCase();
  const matchesVehicle = (v: { brand: string; model: string; plate: string }) =>
    !query || `${v.brand} ${v.model} ${v.plate}`.toLocaleLowerCase().includes(query);
  const visibleEvents = events.filter(e => (statusFilter === "all" || e.status === statusFilter) && (matchesVehicle(e.vehicle) || !query || `${e.client.name} ${e.reference}`.toLocaleLowerCase().includes(query)));
  const visibleBlocks = blocks.filter(b => (statusFilter === "all" || statusFilter === "blocked") && (matchesVehicle(b.vehicle) || !query || b.reference.toLocaleLowerCase().includes(query)));
  const getEventsForDay = (day: number): CalEvent[] => {
    const { start, end } = dayBounds(day);
    return visibleEvents.filter((e) => new Date(e.startDate) <= end && new Date(e.endDate) >= start);
  };
  const getBlocksForDay = (day: number): ImmobilisationBlock[] => {
    const { start, end } = dayBounds(day);
    return visibleBlocks.filter((b) => new Date(b.startDate) <= end && new Date(b.endDate) >= start);
  };

  const today = new Date();
  const todayCivil = jourCivilMaroc(today);
  const isToday = (day: number) => {
    const normalized = new Date(Date.UTC(year, month, day));
    return todayCivil.jour === normalized.getUTCDate() && todayCivil.mois === normalized.getUTCMonth() + 1 && todayCivil.annee === normalized.getUTCFullYear();
  };

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => setCurrentDate(new Date(todayCivil.annee, todayCivil.mois - 1, todayCivil.jour, 12));
  // Navigation de la frise : réutilise setCurrentDate (le fetch mensuel suit).
  const goPrev = () =>
    mode === "month" ? prevMonth() : setCurrentDate(shiftContinuousCalendarWindow(currentDate, step, -1));
  const goNext = () =>
    mode === "month" ? nextMonth() : setCurrentDate(shiftContinuousCalendarWindow(currentDate, step, 1));

  // Libellés d'en-tête de la fenêtre affichée
  const rangeFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { day: "numeric", month: "short" });
  const weekdayFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { weekday: "short" });
  const dayLabelFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const eventDateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU_MAROC, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const windowEnd = new Date(year, month, windowDays[colCount - 1]);
  const rangeLabel =
    mode === "month"
      ? monthLabel
      : `${rangeFmt.format(new Date(year, month, windowDays[0]))}${windowEnd.getFullYear() !== year ? ` ${year}` : ""} – ${rangeFmt.format(windowEnd)} ${windowEnd.getFullYear()}`;
  const prevLabel =
    mode === "week"
      ? tx("Semaine précédente", "الأسبوع السابق")
      : mode === "14d"
        ? tx("14 jours précédents", "١٤ يوماً سابقة")
        : tx("Mois précédent", "الشهر السابق");
  const nextLabel =
    mode === "week"
      ? tx("Semaine suivante", "الأسبوع التالي")
      : mode === "14d"
        ? tx("14 jours suivants", "١٤ يوماً تالية")
        : tx("Mois suivant", "الشهر التالي");

  // Stats du mois (inchangées)
  const monthlyEvents = events.filter(e => new Date(e.startDate) <= dayBounds(daysInMonth).end && new Date(e.endDate) >= dayBounds(1).start);
  const monthRevenue = monthlyEvents.reduce((s, e) => s + (e.status !== "cancelled" ? e.totalTTC : 0), 0);
  const activeCount = monthlyEvents.filter((e) => e.status === "active").length;

  /* --- Lignes véhicules + segments de barres (géométrie d'affichage) --- */
  // Lignes dérivées des données chargées (aucun fetch supplémentaire).
  const rows = (() => {
    const map = new Map<string, { plate: string; brand: string; model: string; events: CalEvent[]; blocks: ImmobilisationBlock[] }>();
    const rowFor = (v: { brand: string; model: string; plate: string }) => {
      let r = map.get(v.plate);
      if (!r) {
        r = { plate: v.plate, brand: v.brand, model: v.model, events: [], blocks: [] };
        map.set(v.plate, r);
      }
      return r;
    };
    const start = dayBounds(windowDays[0]).start;
    const end = dayBounds(windowDays[colCount - 1]).end;
    for (const e of visibleEvents) if (new Date(e.startDate) <= end && new Date(e.endDate) >= start) rowFor(e.vehicle).events.push(e);
    for (const b of visibleBlocks) if (new Date(b.startDate) <= end && new Date(b.endDate) >= start) rowFor(b.vehicle).blocks.push(b);
    return [...map.values()].sort((a, b) => a.plate.localeCompare(b.plate));
  })();

  // Index [first..last] d'une plage dans la fenêtre affichée (réutilise dayBounds).
  const windowRange = (startIso: string, endIso: string): { first: number; last: number } | null => {
    const s = new Date(startIso);
    const e = new Date(endIso);
    let first = -1;
    let last = -1;
    for (let i = 0; i < colCount; i++) {
      const b = dayBounds(windowDays[i]);
      if (s <= b.end && e >= b.start) {
        if (first === -1) first = i;
        last = i;
      }
    }
    return first === -1 ? null : { first, last };
  };

  const startOfToday = instantEnMaroc(todayCivil);
  const isOverdue = (e: CalEvent) => e.status !== "completed" && new Date(e.endDate) < startOfToday;
  const barTone = (e: CalEvent) => BAR_TONES[isOverdue(e) ? "overdue" : e.status] || BAR_TONES.pending;
  const eventStatus = (e: CalEvent) => {
    const key = `rstatus.${e.status}`;
    const translated = t(key);
    const fallback = e.status === "no_show"
      ? tx("No-show", "لم يحضر")
      : RESERVATION_STATUS[e.status as keyof typeof RESERVATION_STATUS]?.label ?? e.status;
    const status = translated === key ? fallback : translated;
    return isOverdue(e) && e.status !== "no_show" ? `${tx("En retard", "متأخرة")} · ${status}` : status;
  };
  const eventIcon = (e: CalEvent): AppIconName => {
    if (e.status === "no_show") return "error";
    if (isOverdue(e)) return "danger";
    if (e.status === "confirmed") return "check";
    if (e.status === "active") return "calendar";
    if (e.status === "completed") return "success";
    return "pending";
  };

  interface RowSeg {
    kind: "event" | "block";
    first: number;
    last: number;
    lane: number;
    event?: CalEvent;
    block?: ImmobilisationBlock;
  }

  const buildSegs = (row: (typeof rows)[number]): RowSeg[] => {
    const ranged: Omit<RowSeg, "lane">[] = [];
    for (const b of row.blocks) {
      const r = windowRange(b.startDate, b.endDate);
      if (r) ranged.push({ kind: "block", first: r.first, last: r.last, block: b });
    }
    for (const e of row.events) {
      const r = windowRange(e.startDate, e.endDate);
      if (r) ranged.push({ kind: "event", first: r.first, last: r.last, event: e });
    }
    ranged.sort((a, b) => a.first - b.first);
    // Répartition en « couloirs » pour les (rares) chevauchements d'un même véhicule.
    const laneEnd: number[] = [];
    return ranged.map((seg) => {
      let lane = laneEnd.findIndex((end) => end < seg.first);
      if (lane === -1) {
        lane = laneEnd.length;
        laneEnd.push(seg.last);
      } else {
        laneEnd[lane] = seg.last;
      }
      return { ...seg, lane };
    });
  };

  // Une ligne grandit pour chaque chevauchement : aucune barre ne masque une autre.

  /* --- Glissement horizontal en bord de piste (mobile) = semaine préc./suiv. --- */
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (ev: React.TouchEvent) => {
    const t = ev.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (ev: React.TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    const el = scrollerRef.current;
    if (!start || !el || !isMobile || mode === "month") return;
    const t = ev.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const atStart = el.scrollLeft <= 2;
    const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0 && atStart) goPrev();
      else if (dx < 0 && atEnd) goNext();
    }
  };

  // Événements du jour sélectionné (inchangé)
  const selectedDayEvents = selectedDay ? getEventsForDay(selectedDay).filter(e => !selectedEventId || e.id === selectedEventId) : [];
  const selectedDayBlocks = selectedDay && !selectedEventId ? getBlocksForDay(selectedDay) : [];
  const selectDay = (day: number | null) => { setSelectedEventId(null); setSelectedDay(day); };
  const selectEvent = (event: CalEvent, day: number) => { setSelectedEventId(event.id); setSelectedDay(day); };
  // « Voir tout » local : 3 éléments dépliés, pas de défilement interne.
  const [showAllDayEvents, setShowAllDayEvents] = useState(false);

  /* Corps du panneau « détails du jour », partagé entre la carte desktop
     et le tiroir mobile (mêmes données, mêmes handlers). */
  const detailBody = !selectedDay ? (
    <EmptyState icon="calendar" title="Cliquez sur un jour pour voir les détails" compact />
  ) : selectedDayEvents.length === 0 && selectedDayBlocks.length === 0 ? (
    <EmptyState icon="success" title={tx("Aucune réservation ni immobilisation ce jour", "لا حجوزات ولا توقف للمركبات هذا اليوم")} compact />
  ) : (
    <div className="space-y-2">
      {selectedDayBlocks.map((block) => (
        <div key={`block-${block.id}`} className="rounded-lg bg-ds-slate-soft p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="h-data-1">{block.vehicle.brand} {block.vehicle.model}</p>
            <span className="status-chip h-badge tone-slate">{tx("Immobilisé", "متوقفة")}</span>
          </div>
          <p className="mt-1 flex items-center gap-1.5">
            <bdi><PlateBadge plate={block.vehicle.plate} compact /></bdi>
            <span className="h-ref">{block.reference}</span>
          </p>
          <p className="h-meta mt-1 tabular-nums">
            {formatDate(block.startDate)} <span className="inline-block rtl:-scale-x-100">→</span> {block.openEnded ? tx("durée indéterminée", "مدة غير محددة") : formatDate(block.endDate)}
          </p>
        </div>
      ))}
      {(showAllDayEvents ? selectedDayEvents : selectedDayEvents.slice(0, 3)).map((e) => (
        <div key={e.id} className="rounded-lg p-3 hover:bg-surface-card-hover transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="h-data-1 truncate">{e.vehicle.brand} {e.vehicle.model}</p>
            <ReservationStatusBadge status={e.status as keyof typeof RESERVATION_STATUS} />
          </div>
          <p className="h-data-2 mt-1 flex items-center gap-1.5 truncate">
            <AppIcon name="client" tone="neutral" size="sm" className="shrink-0" />
            <span className="truncate">{e.client.name}</span>
          </p>
          <div className="mt-1.5 flex items-end justify-between gap-2">
            <p className="h-ref tabular-nums">
              <bdi dir="ltr">{e.reference} · {eventDateFmt.format(new Date(e.startDate))} → {eventDateFmt.format(new Date(e.endDate))}</bdi> ({e.days} {ar ? "يوم" : "j"})
            </p>
            <p className="h-amount-sm">{formatMAD(e.totalTTC)}</p>
          </div>
          {onOpenReservation && <Button variant="outline" size="sm" className="mt-3" onClick={() => onOpenReservation(e.id)}>{tx("Ouvrir la réservation", "فتح الحجز")}</Button>}
        </div>
      ))}
      {selectedDayEvents.length > 3 && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full gap-1 text-xs text-muted-foreground"
          onClick={() => setShowAllDayEvents((v) => !v)}
          aria-expanded={showAllDayEvents}
        >
          {showAllDayEvents ? "Réduire" : `Voir tout (${selectedDayEvents.length})`}
        </Button>
      )}
    </div>
  );

  const legendItems = [
    { label: tx("Confirmée", "مؤكدة"), dot: "calendar-tone-confirmed", icon: "check" },
    { label: tx("En cours", "جارية"), dot: "calendar-tone-active", icon: "calendar" },
    { label: tx("En retard", "متأخرة"), dot: "calendar-tone-danger", icon: "danger" },
    { label: tx("No-show", "لم يحضر"), dot: "calendar-tone-danger", icon: "error" },
    { label: tx("Terminée", "منتهية"), dot: "calendar-tone-completed", icon: "success" },
    { label: tx("En attente", "قيد الانتظار"), dot: "calendar-tone-pending", icon: "pending" },
    { label: tx("Immobilisé", "متوقفة"), dot: "calendar-tone-maintenance", icon: "maintenance" },
  ] satisfies { label: string; dot: string; icon: AppIconName }[];

  const headerTitle = tx("Calendrier", "التقويم");
  const headerActions = <Button variant="outline" onClick={goToday}>{tx("Aujourd'hui", "اليوم")}</Button>;
  const todayKey = dateDuJourMaroc(today);
  const todayLoaded = todayCivil.annee === year && todayCivil.mois === month + 1;
  const todayStarts = events.filter(e => dateDuJourMaroc(new Date(e.startDate)) === todayKey).length;
  const todayReturns = events.filter(e => dateDuJourMaroc(new Date(e.endDate)) === todayKey).length;

  return (
    <PageShell
      dir={dir} className="workspace-register calendar-workspace"
      header={<WorkspacePageHeader title={headerTitle} category={tx("Gestion locative", "إدارة التأجير")} description={tx("Réservations et immobilisations", "الحجوزات وتوقف المركبات")} actions={headerActions} />}
    >
      {availability && <CalendarAvailability initial={availability} lang={lang}
        onNavigateDate={from => setCurrentDate(new Date(`${from}T12:00:00`))} onReserve={onReserve} />}
      {loadError ? <SectionLoadError title={tx("Calendrier indisponible", "التقويم غير متاح")}
        retryLabel={tx("Réessayer", "إعادة المحاولة")} onRetry={() => setRetryCount(count => count + 1)} /> : <>
      <WorkspaceMetricStrip label={tx("Synthèse du mois affiché", "ملخص الشهر المعروض")} busy={loading} items={[
        { id: "reservations", label: tx("Réservations du mois", "حجوزات الشهر"), value: loading ? "—" : monthlyEvents.length },
        { id: "active", label: tx("En cours ce mois", "الجارية هذا الشهر"), value: loading ? "—" : activeCount, tone: "success" },
        { id: "starts", label: tx("Départs aujourd’hui", "مغادرات اليوم"), value: loading || !todayLoaded ? "—" : todayStarts },
        { id: "returns", label: tx("Retours aujourd’hui", "عودات اليوم"), value: loading || !todayLoaded ? "—" : todayReturns, tone: "info" },
        { id: "blocked", label: tx("Immobilisations actives", "المركبات المتوقفة"), value: loading ? "—" : blocks.filter(b => b.active && new Date(b.startDate) <= dayBounds(daysInMonth).end && new Date(b.endDate) >= dayBounds(1).start).length, tone: "warning" },
        { id: "total", label: tx("Réservations TTC du mois", "حجوزات الشهر شاملة الضريبة"), value: loading ? "—" : formatMAD(monthRevenue) },
      ]} />
      <WorkspaceCommandBar label={tx("Recherche du planning", "بحث الجدول")} className="calendar-command-bar">
        <WorkspaceSearch label={tx("Rechercher un véhicule, une plaque, un client ou une référence", "البحث عن مركبة أو لوحة أو عميل أو مرجع")} placeholder={tx("Véhicule, plaque, client…", "مركبة أو لوحة أو عميل…")} clearLabel={tx("Effacer la recherche", "مسح البحث")} value={search} onChange={setSearch} />
        <label className="workspace-sort"><span className="sr-only">{tx("Filtrer les événements", "تصفية الأحداث")}</span>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="all">{tx("Tous", "الكل")}</option>
            <option value="active">{tx("En cours", "جارية")}</option>
            <option value="confirmed">{tx("Confirmées", "مؤكدة")}</option>
            <option value="pending">{tx("En attente", "قيد الانتظار")}</option>
            <option value="completed">{tx("Terminées", "منتهية")}</option>
            <option value="no_show">{tx("No-show", "لم يحضر")}</option>
            <option value="blocked">{tx("Immobilisations", "توقف المركبات")}</option>
          </select>
        </label>
      </WorkspaceCommandBar>

      {/* Vue mobile (< lg) : Agenda / Véhicules — mêmes données, mêmes handlers,
          réutilise notamment setSelectedDay (identique au clic sur une barre). */}
      <CalendarMobile
        tx={tx}
        ar={ar}
        rows={rows}
        year={year}
        month={month}
        daysInMonth={daysInMonth}
        currentDate={currentDate}
        setCurrentDate={setCurrentDate}
        onToday={goToday}
        setSelectedDay={selectDay}
        onSelectEvent={selectEvent}
        showTimeline={mobileTimeline}
        onShowTimeline={setMobileTimeline}
        getEventsForDay={getEventsForDay}
        getBlocksForDay={getBlocksForDay}
        barTone={barTone}
      />

      {/* Frise horizontale (desktop uniquement, cf. CalendarMobile ci-dessus) :
          lignes = véhicules, colonnes = jours. Largeur resserrée (plus de
          pleine largeur) pour rester lisible sur grand écran. Les détails du
          jour ne réservent plus 25 % de l'écran : ils s'ouvrent dans un
          panneau latéral coulissant. */}
      <div className={cn("calendar-planning-workspace min-w-0", mobileTimeline ? "block" : "hidden lg:block")}>
          <div className="calendar-board">
            {/* En-tête de fenêtre : navigation + bascules vue / densité */}
            <div className="calendar-board-header flex flex-col gap-4 p-4 sm:p-5">
              <div className="calendar-board-heading">
                <div>
                  <p className="calendar-board-kicker">{tx("VUE D’ENSEMBLE", "نظرة عامة")}</p>
                  <h2>{tx("Planning des véhicules", "جدول المركبات")}</h2>
                  <p>{tx("Une ligne par véhicule · Sélectionnez un jour pour voir le détail", "سطر لكل مركبة · اختر يوماً لعرض التفاصيل")}</p>
                </div>
                <span className="calendar-board-count">{ar ? `${rows.length} مركبة` : `${rows.length} véhicule${rows.length > 1 ? "s" : ""} sur la période`}</span>
              </div>
              <div className="calendar-board-controls">
                <div className="calendar-range">
                  <Button variant="outline" size="sm" onClick={desktopView === "month" ? prevMonth : goPrev} aria-label={desktopView === "month" ? tx("Mois précédent", "الشهر السابق") : prevLabel}>
                    <AppIcon name="chevron-left" size="sm" className="rtl:-scale-x-100" />
                  </Button>
                  <span className="calendar-range-label" title={desktopView === "month" ? monthLabel : rangeLabel}>{desktopView === "month" ? monthLabel : rangeLabel}</span>
                  <Button variant="outline" size="sm" onClick={desktopView === "month" ? nextMonth : goNext} aria-label={desktopView === "month" ? tx("Mois suivant", "الشهر التالي") : nextLabel}>
                    <AppIcon name="chevron-right" size="sm" className="rtl:-scale-x-100" />
                  </Button>
                  <input className="calendar-date-jump" type="date" aria-label={tx("Choisir une date", "اختر تاريخاً")}
                    value={`${year}-${String(month + 1).padStart(2, "0")}-${String(anchorDay).padStart(2, "0")}`}
                    onChange={event => { if (event.target.value) setCurrentDate(new Date(`${event.target.value}T12:00:00`)); }} />
                </div>
                <div className="calendar-view-controls">
                  <Segmented ariaLabel={tx("Vue du planning", "عرض الجدول")} value={desktopView} onChange={setDesktopView} options={[
                    { value: "timeline", label: tx("Planning", "الجدول") },
                    { value: "month", label: tx("Calendrier", "التقويم") },
                  ]} />
                  {desktopView === "timeline" && <>
                  <Segmented
                    ariaLabel={tx("Période affichée", "الفترة المعروضة")}
                    value={mode}
                    onChange={setViewMode}
                    options={[
                      { value: "week", label: tx("Semaine", "أسبوع") },
                      { value: "14d", label: tx("14 jours", "١٤ يوماً") },
                      { value: "month", label: tx("Mois", "شهر") },
                    ]}
                  />
                  <Segmented
                    ariaLabel={tx("Densité d'affichage", "كثافة العرض")}
                    value={density}
                    onChange={setDensity}
                    options={[
                      { value: "comfort", label: tx("Confort", "مريح") },
                      { value: "compact", label: tx("Compact", "مضغوط") },
                    ]}
                  />
                  </>}
                </div>
              </div>
            </div>

            {/* Légende */}
            {desktopView === "timeline" && <div className="calendar-legend flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
              <span className="h-eyebrow">{tx("Légende", "مفتاح")} :</span>
              {legendItems.map((item) => (
                <span key={item.label} className="flex items-center gap-1.5 text-ck-meta font-medium text-ink">
                  <span className={cn("h-2.5 w-2.5 rounded-full", item.dot)} aria-hidden="true" />
                  <AppIcon name={item.icon} size="sm" />
                  {item.label}
                </span>
              ))}
              <span className="ms-auto hidden text-ck-meta text-ck-muted md:block">
                {tx("Glissez horizontalement pour voir plus de jours", "اسحب أفقياً لعرض المزيد من الأيام")}
              </span>
            </div>}

            {desktopView === "month" && <div className="calendar-month-grid" aria-label={monthLabel}>
              {Array.from({ length: (new Date(year, month, 1).getDay() + 6) % 7 }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
              {days.map(day => {
                const bookings = getEventsForDay(day).length;
                const unavailable = getBlocksForDay(day).length;
                return <button type="button" key={day} onClick={() => selectDay(day)} className={cn("calendar-month-day", isToday(day) && "calendar-month-today")}>
                  <span>{weekdayFmt.format(new Date(year, month, day))} <strong>{day}</strong></span>
                  <small>{ar ? `${bookings} حجز` : plural(bookings, "réservation")}</small>
                  {unavailable > 0 && <small>{ar ? `${unavailable} توقف` : plural(unavailable, "immobilisation")}</small>}
                </button>;
              })}
            </div>}

            {/* Piste défilante */}
            {desktopView === "timeline" && <div className="relative">
              <div
                ref={scrollerRef}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
                className={cn("overflow-x-auto scrollbar-thin transition-opacity")}
              >
                {/* Semaine mobile : la piste se cale sur 7 colonnes tapables ;
                    sinon la largeur est calculée avec défilement horizontal. */}
                <div style={{ minWidth: (isMobile ? CALENDAR_MOBILE_VEHICLE_COLUMN_WIDTH : CALENDAR_VEHICLE_COLUMN_WIDTH) + colCount * CALENDAR_DAY_COLUMN_WIDTH }}>
                  {/* En-tête des jours */}
                  <div className="sticky top-0 z-30 flex border-b border-line/60 bg-surface-card">
                    <div className="calendar-identity-heading sticky start-0 z-20 flex h-[72px] w-60 shrink-0 items-center border-e border-line/60 bg-surface-card px-4">
                      <span>
                        {tx("Véhicule", "المركبة")}
                      </span>
                    </div>
                    <div className="flex flex-1">
                      {windowDays.map((d) => {
                        const t = isToday(d);
                        return (
                          <div
                            key={d}
                            data-weekend={[0, 6].includes(new Date(year, month, d).getDay()) || undefined}
                            className={cn(
                              "calendar-day-heading flex h-[72px] min-w-[84px] flex-1 flex-col items-center justify-center border-s border-line",
                              t && "calendar-day-today"
                            )}
                          >
                            <span className={cn("text-ck-micro font-semibold", t ? "text-ink" : "text-ck-muted")}>
                              {weekdayFmt.format(new Date(year, month, d))}
                            </span>
                            <span className={cn("text-sm font-semibold tabular-nums", t ? "text-ink" : "text-ink")}>
                              {new Date(year, month, d).getDate()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Lignes véhicules — squelette fidèle pendant le chargement (C1-6) */}
                  {loading && (
                    <div aria-hidden="true">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className={cn("flex border-b border-line", compact ? "h-14" : "h-20")}>
                          <div className="calendar-vehicle-identity flex w-28 shrink-0 flex-col justify-center gap-1.5 border-e border-line/60 bg-surface-card px-3 md:w-60">
                            <Skeleton className="h-3.5 w-24 rounded-md" />
                            <Skeleton className="h-3 w-16 rounded-md" />
                          </div>
                          <div className="flex flex-1 items-center px-4">
                            <Skeleton className="h-9 w-1/3 rounded-full" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {rows.map((row) => {
                    const segs = buildSegs(row);
                    const laneCount = Math.max(1, ...segs.map(s => s.lane + 1));
                    const geometry = calendarRowGeometry(laneCount, compact, isMobile);
                    const busy = new Set<number>();
                    for (const s of segs) for (let i = s.first; i <= s.last; i++) busy.add(windowDays[i]);
                    return (
                      <div key={row.plate} className="calendar-vehicle-row flex border-b border-line" style={{ height: geometry.height }}>
                        {/* Colonne véhicule collante */}
                        <div className="calendar-vehicle-identity sticky start-0 z-20 flex w-60 shrink-0 flex-col justify-center border-e border-line/60 bg-surface-card px-4">
                          <p className="truncate text-sm font-semibold text-ink">
                            {row.brand} {row.model}
                          </p>
                          {!compact && (
                            <bdi><PlateBadge plate={row.plate} compact className="mt-0.5 self-start" /></bdi>
                          )}
                        </div>
                        {/* Piste des jours + barres */}
                        <div className="relative flex flex-1">
                          {windowDays.map((d, i) => {
                            const t = isToday(d);
                            const free = !busy.has(d);
                            return (
                              <button
                                type="button"
                                key={d}
                                data-weekend={[0, 6].includes(new Date(year, month, d).getDay()) || undefined}
                                onClick={() => selectDay(selectedDay === d ? null : d)}
                                aria-pressed={selectedDay === d}
                                aria-label={`${row.brand} ${row.model} · ${row.plate} · ${dayLabelFmt.format(new Date(year, month, d))} · ${free ? tx("Aucun événement affiché", "لا أحداث معروضة") : tx("Événement affiché", "حدث معروض")}`}
                                title={free ? tx("Aucun événement affiché", "لا أحداث معروضة") : undefined}
                                className={cn(
                                  "calendar-day-cell group relative min-w-[84px] flex-1 border-s border-line bg-surface-card transition-colors hover:bg-surface-hover focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                                  t && "calendar-day-today",
                                  selectedDay === d && "bg-surface-hover"
                                )}
                              >
                                {free && (
                                  <span className={cn(
                                    // « Libre » n'était visible qu'au survol :
                                    // invisible au tactile (phase 6, critique
                                    // P1-6). Il s'affiche aussi quand le jour
                                    // est sélectionné (tap), sans bruit visuel
                                    // sur les autres cellules libres.
                                    "pointer-events-none absolute inset-0 flex items-center justify-center text-ck-meta text-ck-subtle opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                                    selectedDay === d && "opacity-100",
                                  )}>
                                    {tx("Aucun événement", "لا أحداث")}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                          {/* Barres de réservation / immobilisation */}
                          <div className="pointer-events-none absolute inset-0 z-10">
                            {segs.map((s) => {
                              const left = `${(s.first / colCount) * 100}%`;
                              const width = `${((s.last - s.first + 1) / colCount) * 100}%`;
                              if (s.kind === "block") {
                                const b = s.block!;
                                return (
                                  <button
                                    key={`b-${b.id}`}
                                    type="button"
                                    onClick={() => selectDay(windowDays[s.first])}
                                    title={`${tx("Immobilisé", "متوقفة")} · ${b.vehicle.plate} · ${b.reference}`}
                                    aria-label={`${tx("Immobilisé", "متوقفة")} · ${b.vehicle.brand} ${b.vehicle.model} · ${b.vehicle.plate} · ${b.reference}`}
                                    className="calendar-event pointer-events-auto absolute flex items-center gap-1.5 overflow-hidden bg-slate-solid px-3 text-[13px] font-medium text-on-slate hover:bg-slate-solid"
                                    data-status="maintenance"
                                    style={{ insetInlineStart: left, width, top: geometry.top(s.lane), height: geometry.barHeight }}
                                  >
                                    <AppIcon name="maintenance" size="sm" />
                                    <span className="hidden min-w-0 truncate md:inline">{tx("Immobilisé", "متوقفة")} · <span dir="ltr">{b.vehicle.plate}</span></span>
                                  </button>
                                );
                              }
                              const e = s.event!;
                              const span = s.last - s.first + 1;
                                const status = eventStatus(e);
                                const eventLabel = `${status} · ${e.vehicle.brand} ${e.vehicle.model} · ${e.vehicle.plate} · ${e.client.name} · ${e.reference} · ${eventDateFmt.format(new Date(e.startDate))} → ${eventDateFmt.format(new Date(e.endDate))} · ${formatMAD(e.totalTTC)}`;
                              return (
                                <button
                                  key={`e-${e.id}`}
                                  type="button"
                                  onClick={() => selectEvent(e, windowDays[s.first])}
                                  title={eventLabel}
                                  aria-label={eventLabel}
                                  className={cn(
                                    "calendar-event pointer-events-auto absolute flex items-center gap-1.5 overflow-hidden px-3 text-[13px] font-medium",
                                    barTone(e)
                                  )}
                                  data-status={isOverdue(e) ? "overdue" : e.status}
                                  style={{ insetInlineStart: left, width, top: geometry.top(s.lane), height: geometry.barHeight }}
                                >
                                  <AppIcon name={eventIcon(e)} size="sm" />
                                  {/* Les barres courtes affichent l'icône et le début du statut. */}
                                  <span className="hidden min-w-0 truncate md:block">
                                    {span >= 2 ? `${e.client.name} · ${e.reference}` : e.client.name}
                                  </span>
                                  <span className="flex min-w-0 items-center gap-1 md:hidden">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/80" />
                                    <span className="truncate">{e.client.name}</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {rows.length === 0 && !loading && (
                    <EmptyState
                      icon="calendar"
                      title={tx("Aucune réservation ni immobilisation sur cette période", "لا حجوزات ولا توقف للمركبات في هذه الفترة")}
                      className="m-3"
                    />
                  )}
                </div>
              </div>
            </div>}


          </div>
      </div>

      <Dialog open={selectedDay !== null} onOpenChange={(o) => { if (!o) selectDay(null); }}>
        <DialogContent layout="sections" className="max-w-lg">
          <DialogHeader className="border-b border-line p-4 pe-12 text-start">
            <DialogTitle className="text-sm">
              {selectedDay ? formatDate(new Date(year, month, selectedDay)) : tx("Sélectionnez un jour", "اختر يوماً")}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedDay
                ? ar
                  ? `${selectedDayEvents.length} حجز · ${selectedDayBlocks.length} توقف`
                  : `${plural(selectedDayEvents.length, "réservation")} · ${plural(selectedDayBlocks.length, "immobilisation")}`
                : tx("Cliquez sur un jour du calendrier", "انقر على يوم في التقويم")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="p-4">{detailBody}</DialogBody>
        </DialogContent>
      </Dialog>
      </>}
    </PageShell>
  );
}
