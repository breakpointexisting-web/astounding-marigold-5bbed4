"use client";

import * as React from "react";
import { ArrowUpRight, ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Download, Search, Wrench, X } from "lucide-react";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { Content as PopoverContent } from "@radix-ui/react-popover";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import { PlanningLoading } from "./dashboard-loading";
import type { Locale, PlanningRow } from "@/lib/cockpit/dashboard-types";
import { RESERVATION_STATUS_LABELS } from "@/lib/cockpit/fleet-rules";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { FUSEAU_MAROC } from "@/lib/date-maroc";
import type { AvailabilityDates } from "@/lib/rental-availability";
import {
  GANTT_LEGEND_ORDER, ganttLegendCounts, ganttLegendKey, isRangeFree, layoutFleetPlanning, orderGanttRows, planningWindow,
  type FleetPlanningRow, type GanttLegendKey, type PlanningCalendar, type PlanningSegment, type PlanningTone, type PlanningVehicle,
} from "@/lib/cockpit/fleet-planning";
import { MoroccanPlate } from "./pilot/moroccan-plate";
import { MobileFleetPlanning } from "./mobile-fleet-planning";
import { InstrumentPixels } from "./instrument-pixels";
import { daysDiff } from "@/lib/cockpit/dashboard-period";

const labels: Record<PlanningTone, Record<Locale, string>> = {
  free: { fr: "Disponible", ar: "متاحة" },
  rented: RESERVATION_STATUS_LABELS.rented,
  reserved: RESERVATION_STATUS_LABELS.reserved,
  departure_due: RESERVATION_STATUS_LABELS.departure_due,
  pending: RESERVATION_STATUS_LABELS.pending,
  departure_late: RESERVATION_STATUS_LABELS.departure_late,
  no_show: RESERVATION_STATUS_LABELS.no_show,
  overdue: RESERVATION_STATUS_LABELS.overdue,
  unavailable: { fr: "Indisponible", ar: "غير متاحة" },
  completed: RESERVATION_STATUS_LABELS.completed,
};

const legendLabels: Record<GanttLegendKey, Record<Locale, string>> = {
  late: { fr: "Départ / retour en retard", ar: "مغادرة أو إرجاع متأخر" },
  pending: { fr: "En attente / départ", ar: "في الانتظار · انطلاق مرتقب" },
  rented: { fr: "Louée", ar: "مؤجرة" },
  reserved: { fr: "Réservée", ar: "محجوزة" },
  unavailable: { fr: "Indisponible / maintenance", ar: "غير متاحة · صيانة" },
  completed: { fr: "Terminée", ar: "منتهية" },
};

const paymentLabels: Record<string, Record<Locale, string>> = {
  paid: { fr: "Soldé", ar: "مسدد" },
  partial: { fr: "Acompte versé", ar: "دفعة جزئية" },
  unpaid: { fr: "À encaisser", ar: "للتحصيل" },
};

const CATEGORY_LABELS: Record<string, Record<Locale, string>> = {
  Citadine: { fr: "Citadine", ar: "سيارة حضرية" },
  SUV: { fr: "SUV", ar: "دفع رباعي" },
  Premium: { fr: "Premium", ar: "فاخرة" },
};

const date = (key: string) => new Date(`${key}T12:00:00Z`);
const isWeekend = (key: string) => { const d = date(key).getUTCDay(); return d === 0 || d === 6; };

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function filterPlanningVehicles(rows: FleetPlanningRow[], searchQuery: string, legendFilter: GanttLegendKey | null, lang: Locale) {
  const normalizedQuery = normalizeText(searchQuery);
  const matches = rows.filter(row => {
    if (!normalizedQuery) return true;
    return normalizeText([row.vehicle, row.plate, row.category ?? "",
      ...row.segments.map(s => [s.client ?? "", s.reference ?? "", labels[s.tone][lang]].join(" "))].join(" ")).includes(normalizedQuery);
  });
  // Filter vehicles, never segments: every occupied day still blocks selection and appears in the CSV.
  const counts = ganttLegendCounts(matches);
  const filteredRows = legendFilter
    ? matches.filter(row => row.segments.some(s => ganttLegendKey(s.tone) === legendFilter))
    : matches;
  return { filteredRows, counts, total: matches.length };
}

const phoneQuery = "(max-width: 600px)";
function subscribePhone(notify: () => void) {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
function phoneSnapshot() { return window.matchMedia(phoneQuery).matches; }
function serverPhoneSnapshot() { return false; }

type Drag = { rowId: string; anchor: number; current: number };
type PlanningResponse = { query: string; asOf: string; payload: { vehicles: PlanningVehicle[]; calendar: PlanningCalendar } | null };

export function planningResponseState(response: PlanningResponse | undefined, query: string, now: string, allowed: boolean, live: boolean) {
  const payload = allowed && response?.query === query ? response.payload : undefined;
  return { payload, revalidating: live && allowed && payload != null && response?.asOf !== now };
}

export function FleetPlanning({ now, lang, live, allowed, preview, onOpen, onOpenReservation, onReserve, onVehicles, onAvailabilitySearch, availabilityAnchor }: {
  now: string; lang: Locale; live: boolean; allowed: boolean; preview: PlanningRow[]; onOpen: () => void;
  onOpenReservation?: (id: string) => void;
  /** Création pré-remplie (véhicule + dates) depuis un glisser sur des cases libres. */
  onVehicles?: (vehicles: readonly PlanningVehicle[]) => void;
  onReserve?: (vehicleId: string, dates: AvailabilityDates) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
  availabilityAnchor?: string;
}) {
  const phone = React.useSyncExternalStore(subscribePhone, phoneSnapshot, serverPhoneSnapshot);
  const [mobileMode, setMobileMode] = React.useState<"day" | "vehicle" | "grid">("day");
  const [selectedDay, setSelectedDay] = React.useState(0);
  const [week, setWeek] = React.useState(0);
  const requestedWeek = React.useRef<number | null>(null);
  const [revealedCategory, setRevealedCategory] = React.useState<string>();
  const [overlayHost, setOverlayHost] = React.useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState<Set<string | null>>(new Set());
  const toggleCategory = (category: string | null) => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(category)) next.delete(category);
    else next.add(category);
    return next;
  });
  const [retry, setRetry] = React.useState(0);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [legendFilter, setLegendFilter] = React.useState<GanttLegendKey | null>(null);
  const [dense, setDense] = React.useState(true);
  const [selection, setOpened] = React.useState<{ rowId: string; segmentId: string } | null>(null);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [refused, setRefused] = React.useState<{ rowId: string; message: string } | null>(null);
  const [exportCount, setExportCount] = React.useState(0);
  const [focus, setFocus] = React.useState<{ rowId: string; day: number } | null>(null);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const restoreFocusRef = React.useRef(true);
  const detailId = React.useId();
  const today = React.useMemo(() => planningWindow(new Date(now), 0).keys[0], [now]);
  const { keys, months } = React.useMemo(() => planningWindow(new Date(now), week), [now, week]);
  const monthKey = months.join(",");
  const query = `${monthKey}:${retry}`;
  const [response, setResponse] = React.useState<PlanningResponse>();

  React.useEffect(() => {
    if (!live || !allowed) return;
    const controller = new AbortController();
    const options = { signal: controller.signal, cache: "no-store" } as const;
    const read = async <T,>(url: string): Promise<T> => {
      const res = await fetch(url, options);
      if (!res.ok) throw new Error("Planning unavailable");
      return res.json() as Promise<T>;
    };
    Promise.all([read<PlanningVehicle[]>("/api/vehicles"), ...monthKey.split(",").map(month =>
      read<PlanningCalendar>(`/api/calendar?month=${month}`))])
      .then(([vehicles, ...calendar]) => {
        if (!controller.signal.aborted) setResponse({ query, asOf: now, payload: { vehicles, calendar: {
          events: calendar.flatMap(month => month.events), blocks: calendar.flatMap(month => month.blocks),
        } } });
      })
      .catch(() => { if (!controller.signal.aborted) setResponse({ query, asOf: now, payload: null }); });
    return () => controller.abort();
  }, [live, allowed, monthKey, query, now]);

  React.useEffect(() => {
    if (!exportCount) return;
    const timer = window.setTimeout(() => setExportCount(0), 4000);
    return () => window.clearTimeout(timer);
  }, [exportCount]);

  const fr = lang === "fr";
  const tx = (frText: string, arText: string) => fr ? frText : arText;
  const rtl = lang === "ar";
  const direction = rtl ? "rtl" : "ltr";
  const locale = rtl ? "ar-MA" : "fr-MA";
  const crossesYear = keys[0].slice(0, 4) !== keys.at(-1)?.slice(0, 4);
  const crossesMonth = keys[0].slice(0, 7) !== keys.at(-1)?.slice(0, 7);
  const { summary, monthName, fullDay, weekday, dayNumber, eventClock, bookingYear, bookingDay, eventDate } = React.useMemo(() => {
    const fmt = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, { timeZone: "UTC", numberingSystem: "latn", ...options });
    return {
      summary: fmt({ day: "numeric", month: "short", year: "numeric" }),
      monthName: fmt({ month: "short", ...(crossesYear && { year: "numeric" }) }),
      fullDay: fmt({ dateStyle: "full" }),
      weekday: fmt({ weekday: "short" }),
      dayNumber: fmt({ day: "numeric", month: "short" }),
      eventClock: fmt({ timeZone: FUSEAU_MAROC, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
      bookingYear: fmt({ year: "numeric", timeZone: FUSEAU_MAROC }),
      bookingDay: fmt({ day: "numeric", month: "short", timeZone: FUSEAU_MAROC }),
      eventDate: fmt({ day: "numeric", month: "short", year: "numeric", timeZone: FUSEAU_MAROC }),
    };
  }, [locale, crossesYear]);
  // Same authorised period: keep the old schedule visible while making its age explicit.
  const { payload, revalidating } = planningResponseState(response, query, now, allowed, live);
  const photoVehicles = allowed && live ? payload?.vehicles : undefined;
  React.useEffect(() => { onVehicles?.(photoVehicles ?? []); }, [photoVehicles, onVehicles]);
  // Démo : même calcul que le live (layoutFleetPlanning) sur le jeu de démonstration.
  const demo = React.useMemo(() => (live ? null : buildDemoPlanning(new Date(now))), [live, now]);
  // Focus, dragging and popovers don't change the schedule or its event index.
  const source = payload ?? demo;
  const rows = React.useMemo(() => source
    ? layoutFleetPlanning(source.vehicles, source.calendar, keys, today, now) : [],
  [source, keys, today, now]);
  void preview;
  const todayIndex = keys.indexOf(today);
  const reservations = React.useMemo(() => new Map(source?.calendar.events.map(event => [event.id, event])), [source]);
  const eventFor = (segment: PlanningSegment) => reservations.get(segment.id)
    ?? (segment.id.startsWith("late-") ? reservations.get(segment.id.slice(5)) : undefined);
  const dateTime = (instant: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(instant)) return summary.format(date(instant));
    const time = new Date(instant);
    return Number.isFinite(time.getTime()) ? `${eventDate.format(time)} · ${eventClock.format(time)}` : "—";
  };
  const bookingRange = (start: string, end: string) => {
    const from = new Date(start), to = new Date(end);
    const sameDay = eventDate.format(from) === eventDate.format(to);
    const crossesYear = bookingYear.format(from) !== bookingYear.format(to);
    const endpoint = (instant: Date) => (
      <time dateTime={instant.toISOString()}>
        {sameDay ? eventClock.format(instant) : (crossesYear ? eventDate : bookingDay).format(instant)}
        {!dense && !sameDay && <small>{eventClock.format(instant)}</small>}
      </time>
    );
    return <span className="gantt-booking-times">
      {endpoint(from)}<ArrowRight className="pilot-dir" size={14} aria-hidden="true" />{endpoint(to)}
    </span>;
  };

  const { filteredRows, counts } = React.useMemo(() =>
    filterPlanningVehicles(rows, searchQuery, legendFilter, lang), [rows, searchQuery, legendFilter, lang]);
  const groups = React.useMemo(() => orderGanttRows(filteredRows, todayIndex, expanded ? undefined : 8, locale),
    [filteredRows, todayIndex, expanded, locale]);
  const visibleRows = groups.flatMap(group => collapsed.has(group.category) ? [] : group.rows);
  const focusedRowVisible = focus && visibleRows.some(row => row.id === focus.rowId);
  const hasFilters = searchQuery.trim().length > 0 || legendFilter !== null;
  const vehicleCount = (count: number) => tx(`${count} véhicule${count > 1 ? "s" : ""}`, `${count} مركبة`);
  const rowCount = tx(
    `${vehicleCount(visibleRows.length)} affiché${visibleRows.length > 1 ? "s" : ""} sur ${rows.length}${hasFilters ? ` · ${filteredRows.length} correspondent aux filtres` : ""}`,
    `${visibleRows.length} مركبة معروضة من أصل ${rows.length}${hasFilters ? ` · ${filteredRows.length} مطابقة للفلاتر` : ""}`,
  );
  const remaining = filteredRows.length - groups.reduce((sum, group) => sum + group.rows.length, 0);
  const loading = live && allowed && payload === undefined;

  const range = (s: PlanningSegment) => {
    const start = s.from ?? keys[s.start];
    const end = s.to ?? keys[s.end];
    if (s.tone === "overdue" && !s.from && s.to) return `${tx("Retour prévu", "موعد الإرجاع")} : ${summary.format(date(s.to))}`;
    if (s.from && !s.to && s.tone === "unavailable") return `${tx("Depuis le", "منذ")} ${summary.format(date(start))} · ${tx("fin non renseignée", "النهاية غير محددة")}`;
    return start === end ? summary.format(date(start)) : summary.formatRange(date(start), date(end));
  };
  // Live blocks are claim immobilisations. Demo blocks can also describe workshop visits.
  const isMaintenance = (row: FleetPlanningRow, s: PlanningSegment) =>
    s.tone === "unavailable" && row.status === "maintenance" && (!live || !s.id.startsWith("block-"));
  const segmentStatus = (row: FleetPlanningRow, s: PlanningSegment) =>
    isMaintenance(row, s)
      ? tx("Maintenance", "صيانة") : labels[s.tone][lang];
  const segmentLabel = (row: FleetPlanningRow, s: PlanningSegment) =>
    [row.vehicle, segmentStatus(row, s), s.client, s.reference, range(s), s.amount != null ? formatMAD(s.amount) : null].filter(Boolean).join(" · ");

  // Runs only once the existing loading gate has mounted the matching grid.
  React.useLayoutEffect(() => {
    if (requestedWeek.current !== week || !gridRef.current) return;
    requestedWeek.current = null;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches || document.hidden) return;
    const grid = gridRef.current;
    const easing = getComputedStyle(grid).getPropertyValue("--ck-ease").trim() || "ease-out";
    const animation = grid.animate([{ opacity: .8 }, { opacity: 1 }], {
      duration: 180, easing,
    });
    const cancel = () => animation.cancel();
    const unsubscribe = () => preference.removeEventListener("change", cancel);
    preference.addEventListener("change", cancel, { once: true });
    void animation.finished.then(unsubscribe, unsubscribe);
    return () => { unsubscribe(); cancel(); };
  }, [week, loading, payload]);

  const changeWeek = (offset: number) => { requestedWeek.current = offset; setWeek(offset); setSelectedDay(0); setOpened(null); setDrag(null); setRefused(null); };
  const pickMobileDate = (key: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(+date(key))) return;
    const difference = daysDiff(date(today), date(key));
    const offset = Math.floor(difference / 7);
    changeWeek(offset);
    setSelectedDay(difference - offset * 7);
  };
  const selectStatus = (status: GanttLegendKey | null) => {
    setLegendFilter(status);
    setExpanded(false);
    setCollapsed(new Set());
  };
  const resetFilters = () => { setSearchQuery(""); selectStatus(null); searchRef.current?.focus(); };

  /* ---------- création par glisser / clavier ---------- */
  const commitRange = (row: FleetPlanningRow, a: number, b: number) => {
    if (revalidating) return;
    const [from, to] = a <= b ? [a, b] : [b, a];
    if (!isRangeFree(row, from, to)) {
      setRefused({ rowId: row.id, message: tx(
        `Chevauchement refusé : ${row.vehicle} n'est pas libre sur toute la période.`,
        `تداخل مرفوض: ${row.vehicle} غير متاحة طوال الفترة.`) });
      return;
    }
    setRefused(null);
    onReserve?.(row.id, { from: keys[from], to: keys[to] });
  };
  const dragRange = drag ? [Math.min(drag.anchor, drag.current), Math.max(drag.anchor, drag.current)] as const : null;
  React.useEffect(() => {
    if (!drag) return;
    const end = () => setDrag(null);
    window.addEventListener("pointerup", end);
    return () => window.removeEventListener("pointerup", end);
  }, [drag]);

  /* ---------- clavier : flèches entre cases, Entrée ---------- */
  const focusCell = (rowId: string, day: number) => {
    // The target is already mounted with tabIndex=-1. onFocus owns the roving tab stop.
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(rowId)}:${day}"]`)?.focus();
  };
  const openSegment = (segment: PlanningSegment, row: FleetPlanningRow, origin: HTMLElement) => {
    returnFocusRef.current = origin;
    restoreFocusRef.current = true;
    setOpened({ segmentId: segment.id, rowId: row.id });
  };
  const onCellKey = (event: React.KeyboardEvent<HTMLDivElement>, row: FleetPlanningRow, day: number) => {
    const index = visibleRows.findIndex(r => r.id === row.id);
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    if (event.key === forward && day < keys.length - 1) focusCell(row.id, day + 1);
    else if (event.key === backward && day > 0) focusCell(row.id, day - 1);
    else if (event.key === "ArrowDown" && index < visibleRows.length - 1) focusCell(visibleRows[index + 1].id, day);
    else if (event.key === "ArrowUp" && index > 0) focusCell(visibleRows[index - 1].id, day);
    else if (event.key === "Enter" || event.key === " ") {
      const segment = row.segments.find(s => s.start <= day && s.end >= day && s.tone !== "free");
      if (segment) openSegment(segment, row, event.currentTarget);
      else commitRange(row, day, day);
    } else return;
    event.preventDefault();
  };

  const exportCsv = () => {
    if (filteredRows.length === 0) return;
    const headers = [tx("Véhicule", "المركبة"), tx("Catégorie", "الفئة"), tx("Plaque", "اللوحة"),
      ...keys.map(key => `${weekday.format(date(key))} ${dayNumber.format(date(key))}`)];
    const lines = [headers.map(escapeCsvCell).join(";"), ...orderGanttRows(filteredRows, todayIndex, undefined, locale).flatMap(g => g.rows).map(row => [
      row.vehicle, row.category ?? "", row.plate,
      ...keys.map((_, day) => {
        const covering = row.segments.filter(s => s.start <= day && s.end >= day);
        if (covering.length === 0) return tx("Aucune période", "لا توجد فترة");
        return covering.map(s => [labels[s.tone][lang], s.client ?? s.reference ?? ""].filter(Boolean).join(" - ")).join(" | ");
      }),
    ].map(escapeCsvCell).join(";"))];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `planning-flotte-${keys[0]}-${keys[6]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportCount(count => count + 1);
  };

  const rowHeight = dense ? 56 : 72;
  const pct = (n: number) => `${(n / keys.length) * 100}%`;
  const period = summary.formatRange(date(keys[0]), date(keys[6]));
  // A refresh may replace or withdraw a booking while its popover is open.
  const selectableRows = phone && mobileMode === "day" ? groups.flatMap(group => group.rows) : visibleRows;
  const selectedRow = selection && selectableRows.find(row => row.id === selection.rowId);
  const selectedSegment = selectedRow && selectedRow.segments.find(segment => segment.id === selection.segmentId);
  const opened = selectedRow && selectedSegment ? { row: selectedRow, segment: selectedSegment } : null;
  if (selection && !opened) setOpened(null);
  const detail = opened && eventFor(opened.segment);
  const duration = detail ? Math.round((Date.parse(detail.endDate) - Date.parse(detail.startDate)) / 60000) : 0;
  const amount = opened?.segment.amount ?? detail?.totalTTC;
  const payment = opened?.segment.paymentStatus ?? detail?.paymentStatus;
  const durationText = (value: number, unit: "day" | "hour" | "minute") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(value);
  const durationParts = [
    Math.floor(duration / 1440) > 0 ? durationText(Math.floor(duration / 1440), "day") : null,
    Math.floor(duration % 1440 / 60) > 0 ? durationText(Math.floor(duration % 1440 / 60), "hour") : null,
    duration % 60 > 0 ? durationText(duration % 60, "minute") : null,
  ].filter(Boolean).join(" ");

  return (
    <section className="gantt" data-density={dense ? "compact" : "comfort"} aria-labelledby="fleet-planning-title" aria-busy={loading || revalidating || undefined} dir={direction}>
      <InstrumentPixels />
      {phone && mobileMode !== "grid" ? <MobileFleetPlanning
        lang={lang} keys={keys} today={today} selectedDay={selectedDay} period={period}
        rows={rows} filteredRows={filteredRows} groups={groups} counts={counts} legendFilter={legendFilter} labels={legendLabels}
        search={searchQuery} expanded={expanded} remaining={remaining} collapsed={collapsed}
        loading={loading} restricted={live && !allowed} failed={payload === null} revalidating={revalidating}
        mode={mobileMode} onMode={mode => { setOpened(null); setMobileMode(mode); }}
        onSelectDay={index => { setOpened(null); setSelectedDay(index); }} onWeek={changeWeek} week={week} onPickDate={pickMobileDate}
        onSearch={query => { setSearchQuery(query); selectStatus(legendFilter); }} onStatus={selectStatus} onReset={resetFilters}
        onExpanded={() => setExpanded(value => !value)} onCategory={toggleCategory} onOpen={onOpen} onGrid={() => { setOpened(null); setMobileMode("grid"); }}
        onExport={exportCsv} onRetry={() => setRetry(value => value + 1)} onAvailability={onAvailabilitySearch} availabilityAnchor={availabilityAnchor}
        onSegment={openSegment} eventFor={eventFor} segmentStatus={segmentStatus} segmentLabel={segmentLabel} range={range}
        categoryLabel={category => category ? CATEGORY_LABELS[category]?.[lang] ?? category : tx("Sans catégorie", "بدون فئة")}
      /> : <>
      {phone && <button type="button" className="gantt-mobile-return" onClick={() => { setOpened(null); setMobileMode("day"); }}>{tx("Retour à l’agenda", "العودة إلى الأجندة")}</button>}
      <header className="gantt-head">
        <div className="gantt-heading">
          <div className="gantt-heading-title">
            <h2 id="fleet-planning-title" tabIndex={-1}><span className="panel-heading-icon" aria-hidden="true"><CalendarDays size={20} /></span><span>{tx("Planning de la flotte", "تخطيط الأسطول")}</span></h2>
            {rows.length > 0 && <span title={tx("Taille totale du parc", "إجمالي الأسطول")}>{vehicleCount(rows.length)}</span>}
          </div>
          {rows.length > 0 && <p>{tx("Sélectionnez une réservation pour voir ses détails.", "اختر حجزاً لعرض تفاصيله.")}</p>}
        </div>
        <button type="button" className="gantt-calendar" onClick={onOpen} aria-label={tx("Ouvrir le calendrier", "فتح التقويم")}>
          <span className="gantt-calendar-full">{tx("Ouvrir le calendrier", "فتح التقويم")}</span>
          <span className="gantt-calendar-short">{tx("Calendrier", "التقويم")}</span><ArrowUpRight className="pilot-dir" size={15} aria-hidden="true" />
        </button>
      </header>
      <div className="gantt-toolbar">
        <div className="gantt-nav">
          <div className="gantt-period">
            <button type="button" className="gantt-icon-btn" onClick={() => changeWeek(week - 1)}
              title={tx("Semaine précédente", "الأسبوع السابق")} aria-label={tx("Semaine précédente", "الأسبوع السابق")}><ChevronLeft size={16} className="pilot-dir" aria-hidden="true" /></button>
            <strong aria-live="polite" dir="auto">{period}</strong>
            <button type="button" className="gantt-icon-btn" onClick={() => changeWeek(week + 1)}
              title={tx("Semaine suivante", "الأسبوع التالي")} aria-label={tx("Semaine suivante", "الأسبوع التالي")}><ChevronRight size={16} className="pilot-dir" aria-hidden="true" /></button>
          </div>
          <button type="button" className="gantt-btn" disabled={week === 0} onClick={() => changeWeek(0)}>{tx("Aujourd’hui", "اليوم")}</button>
        </div>
        {(!live || allowed) && rows.length > 0 && <>
          <div className="gantt-search">
            <Search size={15} aria-hidden="true" />
            <input ref={searchRef} type="search" value={searchQuery} onChange={event => { setSearchQuery(event.target.value); selectStatus(legendFilter); }}
              placeholder={tx("Véhicule, plaque ou client", "المركبة أو اللوحة أو العميل")}
              aria-label={tx("Filtrer le planning de la flotte", "تصفية تخطيط الأسطول")} />
            {searchQuery && <button type="button" onClick={() => { setSearchQuery(""); setCollapsed(new Set()); searchRef.current?.focus(); }} aria-label={tx("Effacer la recherche", "مسح البحث")}><X size={14} aria-hidden="true" /></button>}
          </div>
          <div className="gantt-tools">
            <div className="scheduler-density" role="group" aria-label={tx("Densité", "الكثافة")}>
              <button type="button" aria-pressed={dense} onClick={() => setDense(true)}>{tx("Compact", "مضغوط")}</button>
              <button type="button" aria-pressed={!dense} onClick={() => setDense(false)}>{tx("Confort", "مريح")}</button>
            </div>
            <button type="button" className="gantt-btn" disabled={filteredRows.length === 0} onClick={exportCsv} aria-label={tx("Exporter CSV", "تصدير CSV")}>
              <Download size={15} aria-hidden="true" />CSV
            </button>
            <p className="gantt-export-feedback sr-only" role="status">{exportCount > 0 && tx("Téléchargement du CSV lancé", "بدأ تنزيل ملف CSV")}</p>
          </div>
        </>}
      </div>
      {(!live || allowed) && rows.length > 0 && <div className="gantt-legend" role="group" aria-describedby="gantt-legend-scope" aria-label={tx("Filtrer par statut", "تصفية حسب الحالة")}>
        <span className="gantt-legend-label" aria-hidden="true">{tx("Statuts", "الحالات")}</span>
        <button type="button" className="scheduler-filter" aria-pressed={legendFilter === null}
          onClick={() => selectStatus(null)}>
          {tx("Tous", "الكل")}
        </button>
        <span id="gantt-legend-scope" className="sr-only">{tx(
          "Nombre de véhicules concernés par statut sur la période et dans les résultats de recherche. Un véhicule peut compter dans plusieurs statuts.",
          "عدد المركبات المعنية بكل حالة خلال الفترة وفي نتائج البحث. قد تحسب المركبة في أكثر من حالة.",
        )}</span>
        {GANTT_LEGEND_ORDER.filter(key => counts[key] || key !== "completed" || key === legendFilter).map(key => (
          <button key={key} type="button" className="scheduler-filter" data-legend={key} aria-pressed={legendFilter === key}
            title={tx("Véhicules concernés sur la période, selon la recherche", "المركبات المعنية خلال الفترة وفقاً للبحث")}
            disabled={counts[key] === 0 && legendFilter !== key} onClick={() => selectStatus(legendFilter === key ? null : key)}>
            <i aria-hidden="true" />{legendLabels[key][lang]}<b><span className="sr-only"> · </span>{counts[key]}<span className="sr-only">{tx(" véhicules", " مركبات")}</span></b>
          </button>
        ))}
      </div>}

      {revalidating && <p className="gantt-refreshing" role="status">{tx("Actualisation du planning : disponibilités à confirmer.", "جارٍ تحديث التخطيط: يجب تأكيد التوفر.")}</p>}
      {loading ? <div className="gantt-message" role="status">
        <p>{tx("Chargement du planning : disponibilités non confirmées.", "جارٍ تحميل التخطيط: لم يتم تأكيد التوفر بعد.")}</p><PlanningLoading />
      </div> : live && !allowed ? <p className="gantt-message">{tx("Le détail du planning est réservé aux personnes autorisées.", "تفاصيل التخطيط متاحة للمستخدمين المصرح لهم.")}</p>
      : payload === null ? <div className="gantt-message" role="status">
        <p>{tx("Le planning est indisponible.", "التخطيط غير متاح.")}</p>
        <button type="button" className="gantt-btn" onClick={() => setRetry(value => value + 1)}>{tx("Réessayer", "إعادة المحاولة")}</button>
      </div> : rows.length === 0 ? <p className="gantt-message">{tx("Aucun véhicule à afficher.", "لا توجد مركبات لعرضها.")}</p>
      : filteredRows.length === 0 ? <div className="gantt-message" role="status">
        <p>{tx("Aucun véhicule ne correspond aux filtres actifs.", "لا توجد مركبة مطابقة للفلاتر النشطة.")}</p>
        <button type="button" className="gantt-btn" onClick={resetFilters}>{tx("Réinitialiser les filtres", "إعادة ضبط الفلاتر")}</button>
      </div> : <>
        <p className="sr-only" id="gantt-help">{tx(
          "Flèches pour se déplacer entre les jours et les véhicules, Entrée pour ouvrir une réservation ou créer une réservation sur un jour libre. Glisser sur des cases libres pour pré-remplir une période.",
          "استعمل الأسهم للتنقل بين الأيام والمركبات، ومفتاح الإدخال لفتح حجز أو إنشاء حجز في يوم متاح. اسحب على الخانات المتاحة لتعبئة فترة.")}</p>
        <Tooltip.Provider delayDuration={350}>
          <div className="gantt-scroll ck-scroll" tabIndex={-1} data-dragging={drag !== null || undefined}>
            <div className="gantt-grid" ref={gridRef} role="grid" aria-describedby="gantt-help"
              aria-label={tx(`Planning de la flotte du ${summary.formatRange(date(keys[0]), date(keys[6]))}`, "تخطيط الأسطول")}
              aria-rowcount={visibleRows.length + groups.length + 1} style={{ ["--gantt-row" as string]: `${rowHeight}px` }}>
              <div className="gantt-row gantt-row-head" role="row">
                <div className="gantt-identity" role="columnheader">{tx("Véhicule", "المركبة")}</div>
                <div className="gantt-days">
                  {keys.map((key, day) => <div key={key} role="columnheader" className="gantt-day-head" data-weekend={isWeekend(key)} data-today={day === todayIndex}
                    aria-current={day === todayIndex ? "date" : undefined}>
                    <time dateTime={key}>
                      <span className="sr-only">{fullDay.format(date(key))}</span>
                      <b aria-hidden="true">{date(key).getUTCDate()}</b>
                      <span aria-hidden="true">{weekday.format(date(key))}{crossesMonth && <small>{monthName.format(date(key))}</small>}</span>
                    </time>
                    {day === todayIndex && <span className="gantt-today-mark" aria-hidden="true" />}
                  </div>)}
                </div>
              </div>
              {groups.map(group => <div role="rowgroup" key={JSON.stringify(group.category)}>
                <div className="gantt-group" role="row">
                  <div role="rowheader" aria-colspan={keys.length + 1}>
                    <button type="button" className="gantt-category" aria-expanded={!collapsed.has(group.category)}
                      onClick={() => {
                        setRevealedCategory(collapsed.has(group.category) && group.rows.length <= 12 ? JSON.stringify(group.category) : undefined);
                        toggleCategory(group.category);
                      }}>
                      <ChevronDown size={14} aria-hidden="true" />
                      <span>{group.category ? CATEGORY_LABELS[group.category]?.[lang] ?? group.category : tx("Sans catégorie", "بدون فئة")}</span>
                      <b>{group.rows.length}</b>
                    </button>
                  </div>
                </div>
                {!collapsed.has(group.category) && group.rows.map(row => {
                  const isRefused = refused?.rowId === row.id;
                  return <div className="gantt-row" role="row" key={row.id} data-reveal-row={(revealedCategory === JSON.stringify(group.category) || expanded && filteredRows.length <= 20 && visibleRows.indexOf(row) >= 8) || undefined} data-refused={isRefused || undefined}
                    style={{ ["--gantt-lanes" as string]: row.lanes }}>
                    <div className="gantt-identity" role="rowheader">
                      <div className="gantt-vehicle"><bdi title={row.vehicle}>{row.vehicle}</bdi><MoroccanPlate plate={row.plate} size="sm" /></div>
                      {live && allowed && <VehicleImage key={`${row.id}:${row.updatedAt ?? ""}`} vehicle={row} alt=""
                        className="gantt-photo" fallback={<span />} fallbackClassName="gantt-photo-missing" />}
                    </div>
                    <div className="gantt-days gantt-track">
                      {keys.map((key, day) => {
                        const covering = row.segments.filter(s => s.start <= day && s.end >= day);
                        const free = !revalidating && covering.length > 0 && covering.every(s => s.tone === "free");
                        const busy = covering.find(s => s.tone !== "free");
                        const selected = drag?.rowId === row.id && dragRange && day >= dragRange[0] && day <= dragRange[1];
                        const status = busy ? `${segmentStatus(row, busy)}${busy.client ? ` · ${busy.client}` : ""}` : revalidating ? tx("Disponibilité à confirmer", "التوفر بحاجة إلى تأكيد") : free ? tx("Libre", "متاحة") : tx("Passé", "منقضٍ");
                        return <div key={key} role="gridcell" suppressHydrationWarning className="gantt-cell" data-cell={`${row.id}:${day}`}
                          data-weekend={isWeekend(key)} data-today={day === todayIndex} data-free={free || undefined} data-selected={selected || undefined}
                          tabIndex={(focusedRowVisible ? focus.rowId === row.id && focus.day === day : row === visibleRows[0] && day === Math.max(0, todayIndex)) ? 0 : -1}
                          aria-label={`${row.vehicle}, ${weekday.format(date(key))} ${dayNumber.format(date(key))} : ${status}`}
                          aria-selected={selected || undefined}
                          onFocus={event => { if (event.target === event.currentTarget) setFocus({ rowId: row.id, day }); }}
                          onKeyDown={event => { if (event.target === event.currentTarget) onCellKey(event, row, day); }}
                          onPointerDown={event => { if (!free || event.button !== 0 || event.pointerType === "touch") return; event.preventDefault(); setRefused(null); setDrag({ rowId: row.id, anchor: day, current: day }); }}
                          onPointerEnter={() => { if (drag?.rowId === row.id) setDrag({ ...drag, current: day }); }}
                          onPointerUp={event => {
                            // Un balayage tactile est annulé par le navigateur ; un toucher ouvre le jour libre.
                            if (event.pointerType === "touch") {
                              if (free && event.isPrimary) commitRange(row, day, day);
                            } else if (drag?.rowId === row.id) {
                              commitRange(row, drag.anchor, day);
                              setDrag(null);
                            }
                          }}>
                            {row.segments.filter(s => s.tone !== "free" && s.start === day).map(s => {
                              const event = eventFor(s);
                              const status = segmentStatus(row, s);
                              const visibleStatus = ganttLegendKey(s.tone) === "late" ? <>
                                <span className="gantt-long-delay">{status}</span>
                                <span className="gantt-short-delay">{tx("Retard", "تأخير")}</span>
                              </> : status;
                              const selected = opened?.row.id === row.id && opened.segment.id === s.id;
                              return <Tooltip.Root key={s.id}>
                                <Tooltip.Trigger asChild>
                                  <button type="button" suppressHydrationWarning className="gantt-bar" data-muted={legendFilter !== null && ganttLegendKey(s.tone) !== legendFilter || undefined}
                                    data-legend={ganttLegendKey(s.tone)} data-maintenance={isMaintenance(row, s) || undefined}
                                    data-clip-start={s.clippedStart || undefined} data-clip-end={s.clippedEnd || undefined}
                                    style={{ insetInlineStart: pct(s.start), width: pct(s.end - s.start + 1), top: `calc(${s.lane} * var(--gantt-row) + (var(--gantt-row) - var(--gantt-bar-height)) / 2)` }}
                                    aria-haspopup="dialog" aria-expanded={selected} aria-controls={selected ? detailId : undefined}
                                    aria-label={segmentLabel(row, s)}
                                    onClick={e => openSegment(s, row, e.currentTarget)}>
                                    {s.clippedStart && <ChevronLeft className="pilot-dir" size={14} aria-hidden="true" />}
                                    {isMaintenance(row, s) && <Wrench size={15} aria-hidden="true" />}
                                    <span className="gantt-booking-copy" data-single={!s.client || undefined}>
                                      <bdi>{s.client || visibleStatus}</bdi>
                                      {s.client && <small>{visibleStatus}</small>}
                                    </span>
                                    {(event && s.tone !== "overdue" || s.reference) && <span className="gantt-booking-meta" aria-hidden="true">
                                      {event && s.tone !== "overdue" && bookingRange(event.startDate, event.endDate)}
                                      {s.reference && <bdi className="gantt-bar-ref">{s.reference}</bdi>}
                                    </span>}
                                    {s.clippedEnd && <ChevronRight className="pilot-dir" size={14} aria-hidden="true" />}
                                  </button>
                                </Tooltip.Trigger>
                                {!opened && overlayHost && <Tooltip.Portal container={overlayHost}>
                                  <Tooltip.Content className="gantt-preview" sideOffset={6} collisionPadding={12} dir={direction}>
                                    <strong>{s.client ?? status}</strong>
                                    <span>{row.vehicle} · {event ? `${dateTime(event.startDate)} – ${dateTime(event.endDate)}` : range(s)}</span>
                                    {s.client && <span>{status}</span>}
                                  </Tooltip.Content>
                                </Tooltip.Portal>}
                              </Tooltip.Root>;
                            })}
                        </div>;
                      })}
                    </div>
                  </div>;
                })}
              </div>)}
            </div>
          </div>
        </Tooltip.Provider>
        <p className="gantt-refused" role="status" aria-live="polite">{refused?.message}</p>
        <footer className="gantt-footer">
          <span role="status">{rowCount}</span>
          {filteredRows.length > 8 && <button type="button" className="gantt-btn" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? tx("Réduire", "عرض أقل") : collapsed.size > 0 ? tx("Étendre la liste", "توسيع القائمة") : tx(`Afficher ${remaining === 1 ? "l’autre véhicule" : `les ${remaining} autres véhicules`}`, `عرض المركبات المتبقية (${remaining})`)}
          </button>}
        </footer>
      </>}

      </>}
      <div ref={setOverlayHost} />
      <Popover modal={phone} open={opened !== null} onOpenChange={open => { if (!open) setOpened(null); }}>
        {opened && <PopoverAnchor virtualRef={returnFocusRef} />}
        <PopoverContent id={detailId} aria-labelledby={`${detailId}-title`} dir={direction} className="gantt-detail" collisionPadding={12} sideOffset={8}
          onInteractOutside={() => { if (!phone) restoreFocusRef.current = false; }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (restoreFocusRef.current && returnFocusRef.current?.isConnected) returnFocusRef.current.focus();
          }}>
          {opened && <>
            <div className="gantt-detail-head">
              <div>
                <span className="gantt-detail-status" data-legend={ganttLegendKey(opened.segment.tone)}>{segmentStatus(opened.row, opened.segment)}</span>
                <h3 id={`${detailId}-title`}><bdi>{opened.segment.client || opened.segment.reference || opened.row.vehicle}</bdi></h3>
              </div>
              <button type="button" className="gantt-icon-btn" aria-label={tx("Fermer", "إغلاق")} onClick={() => setOpened(null)}><X size={16} aria-hidden="true" /></button>
            </div>
            <div className="gantt-detail-vehicle">
              {live && allowed && <VehicleImage key={opened.row.id} vehicle={opened.row} alt=""
                className="gantt-photo" fallback={<span />} fallbackClassName="gantt-photo-missing" />}
              <div className="gantt-vehicle">{(opened.segment.client || opened.segment.reference) && <bdi>{opened.row.vehicle}</bdi>}<MoroccanPlate plate={opened.row.plate} size="sm" /></div>
            </div>
            <dl className="gantt-detail-data">
              {detail ? <>
                <div><dt>{tx("Départ", "الانطلاق")}</dt><dd>{dateTime(detail.startDate)}</dd></div>
                <div><dt>{tx("Retour", "الإرجاع")}</dt><dd>{dateTime(detail.endDate)}</dd></div>
              </> : <div><dt>{tx("Période", "الفترة")}</dt><dd>{range(opened.segment)}</dd></div>}
              {detail && duration > 0 && <div><dt>{tx("Durée prévue", "المدة المقررة")}</dt>
                <dd>{durationParts}</dd></div>}
              {opened.segment.client && opened.segment.reference && <div><dt>{tx("Référence", "المرجع")}</dt><dd className="pilot-ref"><bdi>{opened.segment.reference}</bdi></dd></div>}
              {amount != null && <div><dt>{tx("Montant TTC", "المبلغ شامل الضريبة")}</dt><dd><bdi>{formatMAD(amount)}</bdi></dd></div>}
              {payment && <div><dt>{tx("Paiement", "الدفع")}</dt><dd>{paymentLabels[payment]?.[lang] ?? payment}</dd></div>}
            </dl>
            {detail && onOpenReservation && <button type="button" className="gantt-calendar gantt-detail-action"
              onClick={() => { restoreFocusRef.current = false; setOpened(null); onOpenReservation(detail.id); }}>
              {tx("Ouvrir la réservation", "فتح الحجز")}<ArrowRight className="pilot-dir" size={15} aria-hidden="true" />
            </button>}
            <button type="button" className={detail && onOpenReservation ? "gantt-calendar gantt-detail-secondary" : "gantt-calendar gantt-detail-action"} onClick={() => { restoreFocusRef.current = false; setOpened(null); onOpen(); }}>
              {tx("Ouvrir dans le calendrier", "فتح في التقويم")}<ArrowUpRight className="pilot-dir" size={15} aria-hidden="true" />
            </button>
          </>}
        </PopoverContent>
      </Popover>
    </section>
  );
}
