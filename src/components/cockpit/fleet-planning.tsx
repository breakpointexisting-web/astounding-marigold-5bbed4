"use client";

/* ============================================================
   PLANNING DE LA FLOTTE — vrai Gantt (refonte, phase 4)
   ------------------------------------------------------------
   - Lignes groupées par catégorie (Citadine / SUV / Premium), colonne
     véhicule sticky (vignette 40×28, nom, plaque marocaine `dir="ltr"`).
   - Cases libres neutres (pointillé léger) : on colore l'exception.
   - Réservations = barres continues, coupées au bord de la fenêtre par
     un chevron, nom du client dedans ; couleur par famille de statut.
   - Aujourd'hui : trait vertical + pastille ; week-end teinté ;
     navigation semaine ← → ; densité 48 / 64 px.
   - Survol → tooltip ; clic → panneau latéral ; glisser sur des cases
     libres → création pré-remplie ; chevauchement refusé (retour
     visuel + message) ; clavier (flèches, Entrée) et aria-labels.
   - Conservés : recherche, export CSV, « Ouvrir le calendrier »,
     « 8 véhicules sur 14 » + « Afficher toute la flotte ».
   Le calcul (segments, voies, règle « départ passé ») reste dans
   `@/lib/cockpit/fleet-planning` — aucun appel API nouveau.
   ============================================================ */

import * as React from "react";
import { ChevronLeft, ChevronRight, Download, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkAction } from "@/components/shared/semantic-colors";
import { vehicleImageSrc } from "@/components/shared/vehicle-image";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { RESERVATION_STATUS_LABELS } from "@/lib/cockpit/fleet-rules";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { AvailabilityDates } from "@/lib/rental-availability";
import {
  GANTT_LEGEND_ORDER, ganttLegendCounts, ganttLegendKey, isRangeFree, layoutFleetPlanning, orderGanttRows, planningMonday, planningWindow,
  type FleetPlanningRow, type GanttLegendKey, type PlanningCalendar, type PlanningSegment, type PlanningTone, type PlanningVehicle,
} from "@/lib/cockpit/fleet-planning";
import { MoroccanPlate } from "./pilot/moroccan-plate";
import { CockpitSignature } from "./operations-instruments";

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
  late: { fr: "Retard", ar: "تأخير" },
  pending: { fr: "En attente", ar: "في الانتظار" },
  rented: { fr: "Louée", ar: "مؤجرة" },
  reserved: { fr: "Réservée", ar: "محجوزة" },
  unavailable: { fr: "Indisponible", ar: "غير متاحة" },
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

type Tip = { segment: PlanningSegment; row: FleetPlanningRow; x: number; y: number };
type Drag = { rowId: string; anchor: number; current: number };

function PlanningVehicleThumb({ row, live }: { row: FleetPlanningRow; live: boolean }) {
  const source = row.imageUrl || (live ? vehicleImageSrc(row) : null);
  const [failedSource, setFailedSource] = React.useState<string | null>(null);
  const initials = `${row.brand.trim().charAt(0)}${row.model.trim().charAt(0)}`.toUpperCase();
  const swatch = Array.from(`${row.brand} ${row.model}`).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 5, 0);
  return <span className="gantt-thumb" data-swatch={swatch} aria-hidden="true">
    {source && source !== failedSource
      ? <img src={source} alt="" loading="lazy" onError={() => setFailedSource(source)} />
      : <span>{initials || "•"}</span>}
  </span>;
}

export function FleetPlanning({ now, lang, live, allowed, week, onWeekChange, onOpen, onReserve, onOpenReservation }: {
  week: number; onWeekChange: (offset: number) => void;
  now: string; lang: Locale; live: boolean; allowed: boolean; onOpen: () => void;
  onOpenReservation: (id: string) => void;
  /** Création pré-remplie (véhicule + dates) depuis un glisser sur des cases libres. */
  onReserve?: (vehicleId: string, dates: AvailabilityDates) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const [retry, setRetry] = React.useState(0);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [legendFilter, setLegendFilter] = React.useState<GanttLegendKey | null>(null);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [dense, setDense] = React.useState(true);
  const [tip, setTip] = React.useState<Tip | null>(null);
  const [opened, setOpened] = React.useState<{ segment: PlanningSegment; row: FleetPlanningRow } | null>(null);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [refused, setRefused] = React.useState<{ rowId: string; message: string } | null>(null);
  const [exportCount, setExportCount] = React.useState(0);
  const [focus, setFocus] = React.useState<{ rowId: string; day: number } | null>(null);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const openingCalendarRef = React.useRef(false);
  const today = React.useMemo(() => planningWindow(new Date(now), 0).keys[0], [now]);
  const { keys, months } = React.useMemo(() => planningWindow(planningMonday(new Date(now)), week), [now, week]);
  const monthKey = months.join(",");
  const query = `${monthKey}:${retry}:${now}`;
  const [response, setResponse] = React.useState<{
    query: string;
    payload: { vehicles: PlanningVehicle[]; calendar: PlanningCalendar } | null;
  }>();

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
        if (!Array.isArray(vehicles) || calendar.some(month => !Array.isArray(month.events) || !Array.isArray(month.blocks))) {
          throw new Error("Invalid calendar data");
        }
        if (!controller.signal.aborted) setResponse({ query, payload: { vehicles, calendar: {
          events: calendar.flatMap(month => month.events), blocks: calendar.flatMap(month => month.blocks),
        } } });
      })
      .catch(() => { if (!controller.signal.aborted) setResponse({ query, payload: null }); });
    return () => controller.abort();
  }, [live, allowed, monthKey, query]);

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
  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", numberingSystem: "latn", ...options });
  const summary = fmt({ day: "numeric", month: "short", year: "numeric" });
  const weekday = fmt({ weekday: "short" });
  const dayNumber = fmt({ day: "numeric", month: "short" });
  const payload = live && allowed && response?.query === query ? response.payload : undefined;
  // Démo : même calcul que le live (layoutFleetPlanning) sur le jeu de démonstration.
  const demo = React.useMemo(() => (live ? null : buildDemoPlanning(new Date(now))), [live, now]);
  const source = live ? payload : demo;
  const rows = React.useMemo(() => source ? layoutFleetPlanning(source.vehicles, source.calendar, keys, today, now) : [],
    [source, keys, today, now]);
  const todayIndex = keys.indexOf(today);
  const counts = ganttLegendCounts(rows);
  // Sur un écran étroit, montrer le jour courant à côté de la colonne véhicule fixe.
  const hasRows = rows.length > 0;
  React.useEffect(() => {
    const grid = gridRef.current;
    const scroller = grid?.parentElement;
    if (!grid || !scroller || !hasRows) return;
    const dayWidth = grid.querySelector(".gantt-day-head")?.getBoundingClientRect().width ?? 0;
    scroller.scrollLeft = (rtl ? -1 : 1) * Math.max(0, todayIndex) * dayWidth;
  }, [hasRows, todayIndex, rtl, week]);

  const normalizedQuery = normalizeText(searchQuery);
  const filteredRows = rows.filter(row => {
    if (legendFilter && !row.segments.some(s => ganttLegendKey(s.tone) === legendFilter)) return false;
    if (!normalizedQuery) return true;
    return normalizeText([row.vehicle, row.plate, row.category ?? "",
      ...row.segments.map(s => [s.client ?? "", s.reference ?? "", labels[s.tone][lang]].join(" "))].join(" ")).includes(normalizedQuery);
  });
  const groups = orderGanttRows(filteredRows, todayIndex, expanded ? undefined : 8, locale);
  const visibleRows = groups.flatMap(group => group.rows);
  const hasFocusRow = focus && visibleRows.some(row => row.id === focus.rowId);
  const hasFilters = normalizedQuery.length > 0 || legendFilter !== null;
  const rowCount = fr
    ? `${visibleRows.length} véhicule${visibleRows.length > 1 ? "s" : ""} sur ${hasFilters ? `${filteredRows.length} correspondant${filteredRows.length > 1 ? "s" : ""} (${rows.length} au total)` : rows.length}`
    : `${visibleRows.length} مركبة من ${hasFilters ? `${filteredRows.length} مطابقة (${rows.length} إجمالاً)` : rows.length}`;
  const loading = live && allowed && payload === undefined;

  const range = (s: PlanningSegment) => {
    const start = s.from ?? keys[s.start];
    const end = s.to ?? keys[s.end];
    if (s.tone === "overdue" && !s.from && s.to) return `${tx("Retour prévu", "موعد الإرجاع")} : ${summary.format(date(s.to))}`;
    if (s.from && !s.to && s.tone === "unavailable") return `${tx("Depuis le", "منذ")} ${summary.format(date(start))} · ${tx("fin non renseignée", "النهاية غير محددة")}`;
    return start === end ? summary.format(date(start)) : summary.formatRange(date(start), date(end));
  };
  const segmentLabel = (row: FleetPlanningRow, s: PlanningSegment) =>
    [row.vehicle, labels[s.tone][lang], s.client, range(s), s.amount != null ? formatMAD(s.amount) : null].filter(Boolean).join(" · ");

  const changeWeek = (offset: number) => { onWeekChange(offset); setTip(null); setDrag(null); setRefused(null); };
  const resetFilters = () => { setSearchQuery(""); setLegendFilter(null); setExpanded(false); setFiltersOpen(true); requestAnimationFrame(() => searchRef.current?.focus()); };

  /* ---------- création par glisser / clavier ---------- */
  const commitRange = (row: FleetPlanningRow, a: number, b: number) => {
    if (!onReserve) return;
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
    setFocus({ rowId, day });
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLElement>(`[data-cell="${rowId}:${day}"]`)?.focus());
  };
  const openSegment = (segment: PlanningSegment, row: FleetPlanningRow, origin: HTMLElement) => {
    returnFocusRef.current = origin;
    openingCalendarRef.current = false;
    setTip(null);
    setOpened({ segment, row });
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
      else if (isRangeFree(row, day, day)) commitRange(row, day, day);
    } else return;
    event.preventDefault();
  };

  const showTip = (event: React.SyntheticEvent<HTMLElement>, row: FleetPlanningRow, segment: PlanningSegment) => {
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ row, segment,
      x: Math.max(138, Math.min(window.innerWidth - 138, box.left + box.width / 2)),
      y: box.bottom + 174 > window.innerHeight ? Math.max(8, box.top - 168) : box.bottom + 8,
    });
  };

  React.useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [tip]);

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

  const rowHeight = dense ? 48 : 64;
  const pct = (n: number) => `${(n / keys.length) * 100}%`;

  return (
    <section className="fleet-planning gantt" aria-labelledby="fleet-planning-title" aria-busy={loading || undefined} dir={direction}>
      <header className="gantt-head">
        <div>
          <h2 id="fleet-planning-title" tabIndex={-1}>{tx("Planning de flotte", "تخطيط الأسطول")}</h2>
        </div>
        <div className="gantt-nav">
          <Button variant="outline" size="icon" className="gantt-icon-btn" onClick={() => changeWeek(week - 1)}
            aria-label={tx("Semaine précédente", "الأسبوع السابق")}><ChevronLeft className="pilot-dir" aria-hidden="true" /></Button>
          <strong aria-live="polite" dir="auto">{summary.formatRange(date(keys[0]), date(keys[6]))}</strong>
          <Button variant="outline" size="icon" className="gantt-icon-btn" onClick={() => changeWeek(week + 1)}
            aria-label={tx("Semaine suivante", "الأسبوع التالي")}><ChevronRight className="pilot-dir" aria-hidden="true" /></Button>
          <Button variant="outline" className="gantt-btn" disabled={week === 0} onClick={() => changeWeek(0)}>{tx("Aujourd’hui", "اليوم")}</Button>
          <LinkAction onClick={onOpen}>{tx("Ouvrir le calendrier", "فتح التقويم")}</LinkAction>
        </div>
      </header>

      {(!live || allowed) && rows.length > 0 && <div className="desk-filters">
        <button type="button" className="desk-filter-toggle" aria-expanded={filtersOpen} aria-controls="desk-fleet-controls" onClick={() => setFiltersOpen(value => !value)}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          {tx("Recherche et filtres", "البحث والفلاتر")}{hasFilters && ` (${Number(!!legendFilter) + Number(!!normalizedQuery)})`}
        </button>
        <div className="gantt-toolbar" id="desk-fleet-controls">
        <div className="gantt-legend" role="group" aria-label={tx("Filtrer par statut", "تصفية حسب الحالة")}>
          {GANTT_LEGEND_ORDER.filter(key => counts[key] > 0 || key === legendFilter).map(key => (
            <button key={key} type="button" className="gantt-chip" data-legend={key} aria-pressed={legendFilter === key}
              onClick={() => { setLegendFilter(value => value === key ? null : key); setExpanded(false); }}>
              <i aria-hidden="true" />{legendLabels[key][lang]}<b>{counts[key]}</b>
            </button>
          ))}
        </div>
        <div className="gantt-tools">
          <label className="gantt-search">
            <Search size={16} aria-hidden="true" />
            <input ref={searchRef} type="search" value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setExpanded(false); }}
              placeholder={tx("Véhicule, plaque ou client", "المركبة أو اللوحة أو العميل")}
              aria-label={tx("Filtrer le planning de la flotte", "تصفية تخطيط الأسطول")} />
            {searchQuery && <button type="button" onClick={() => { setSearchQuery(""); searchRef.current?.focus(); }} aria-label={tx("Effacer la recherche", "مسح البحث")}><X size={14} aria-hidden="true" /></button>}
          </label>
          <div className="gantt-density" role="group" aria-label={tx("Densité", "الكثافة")}>
            <button type="button" aria-pressed={dense} onClick={() => setDense(true)}>{tx("Compact", "مضغوط")}</button>
            <button type="button" aria-pressed={!dense} onClick={() => setDense(false)}>{tx("Confort", "مريح")}</button>
          </div>
          <Button variant="outline" className="gantt-btn" aria-label={tx("Exporter CSV", "تصدير CSV")} disabled={filteredRows.length === 0} onClick={exportCsv}>
            <Download size={16} aria-hidden="true" />CSV
          </Button>
          <p className="gantt-export-feedback" role="status" aria-live="polite">{exportCount > 0 && tx("Téléchargement du CSV lancé", "بدأ تنزيل ملف CSV")}</p>
        </div>
        </div>
      </div>}

      {loading ? <div className="gantt-message" role="status">
        <p>{tx("Chargement du planning…", "جارٍ تحميل التخطيط…")}</p><Skeleton className="h-24" />
      </div> : live && !allowed ? <p className="gantt-message">{tx("Le détail du planning est réservé aux personnes autorisées.", "تفاصيل التخطيط متاحة للمستخدمين المصرح لهم.")}</p>
      : payload === null ? <div className="gantt-message" role="status">
        <p>{tx("Le planning est indisponible.", "التخطيط غير متاح.")}</p>
        <Button variant="outline" onClick={() => setRetry(value => value + 1)}>{tx("Réessayer", "إعادة المحاولة")}</Button>
      </div> : rows.length === 0 ? <p className="gantt-message">{tx("Aucun véhicule à afficher.", "لا توجد مركبات لعرضها.")}</p>
      : filteredRows.length === 0 ? <div className="gantt-message" role="status">
        <p>{tx("Aucun véhicule ne correspond aux filtres actifs.", "لا توجد مركبة مطابقة للفلاتر النشطة.")}</p>
        <Button variant="outline" onClick={resetFilters}>{tx("Réinitialiser les filtres", "إعادة ضبط الفلاتر")}</Button>
      </div> : <>
        <p className="sr-only" id="gantt-help">{!onReserve ? tx(
          "Flèches pour se déplacer, Entrée pour ouvrir le détail.", "استعمل الأسهم للتنقل ومفتاح الإدخال لعرض التفاصيل.") : tx(
          "Flèches pour se déplacer entre les jours et les véhicules, Entrée pour ouvrir une réservation ou créer une réservation sur un jour libre. Glisser sur des cases libres pour pré-remplir une période.",
          "استعمل الأسهم للتنقل بين الأيام والمركبات، ومفتاح الإدخال لفتح حجز أو إنشاء حجز في يوم متاح. اسحب على الخانات المتاحة لتعبئة فترة.")}</p>
        <div className="gantt-scroll ck-scroll" tabIndex={-1}>
          <div className="gantt-grid" ref={gridRef} role="grid" aria-describedby="gantt-help"
            aria-label={tx(`Planning de la flotte du ${summary.formatRange(date(keys[0]), date(keys[6]))}`, "تخطيط الأسطول")}
            aria-rowcount={visibleRows.length + groups.length + 1} style={{ ["--gantt-row" as string]: `${rowHeight}px` }}>
            <div className="gantt-row gantt-row-head" role="row">
              <div className="gantt-identity" role="columnheader">{tx("Véhicule", "المركبة")}</div>
              <div className="gantt-days">
                {keys.map((key, day) => <div key={key} role="columnheader" className="gantt-day-head" data-weekend={isWeekend(key)} data-today={day === todayIndex}
                  aria-current={day === todayIndex ? "date" : undefined}>
                  <small>{weekday.format(date(key))}</small><b>{dayNumber.format(date(key))}</b>
                  {day === todayIndex && <span className="gantt-today-dot" aria-label={tx("Aujourd’hui", "اليوم")} />}
                </div>)}
              </div>
            </div>
            {groups.map(group => <div role="rowgroup" key={group.category ?? "none"}>
              <div className="gantt-group" role="row">
                <div role="rowheader" aria-colspan={keys.length + 1}>
                  <span>{group.category ? CATEGORY_LABELS[group.category]?.[lang] ?? group.category : tx("Sans catégorie", "بدون فئة")}</span>
                  <b>{group.rows.length}</b>
                </div>
              </div>
              {group.rows.map(row => {
                const isRefused = refused?.rowId === row.id;
                return <div className="gantt-row" role="row" key={row.id} data-refused={isRefused || undefined}
                  style={{ ["--gantt-lanes" as string]: row.lanes }}>
                  <div className="gantt-identity" role="rowheader">
                    <PlanningVehicleThumb row={row} live={live} />
                    <span className="gantt-name">
                      <strong>{row.vehicle}</strong>
                      <MoroccanPlate plate={row.plate} size="sm" />
                    </span>
                  </div>
                  <div className="gantt-days gantt-track">
                    {keys.map((key, day) => {
                      const covering = row.segments.filter(s => s.start <= day && s.end >= day);
                      const free = covering.length > 0 && covering.every(s => s.tone === "free");
                      const busy = covering.find(s => s.tone !== "free");
                      const selected = drag?.rowId === row.id && dragRange && day >= dragRange[0] && day <= dragRange[1];
                      const status = busy ? `${labels[busy.tone][lang]}${busy.client ? ` · ${busy.client}` : ""}` : free ? tx("Libre", "متاحة") : tx("Passé", "منقضٍ");
                      return <div key={key} role="gridcell" suppressHydrationWarning className="gantt-cell" data-cell={`${row.id}:${day}`}
                        data-weekend={isWeekend(key)} data-today={day === todayIndex} data-free={(free && !!onReserve) || undefined} data-selected={selected || undefined}
                        tabIndex={(hasFocusRow ? focus.rowId === row.id && focus.day === day : row === visibleRows[0] && day === Math.max(0, todayIndex)) ? 0 : -1}
                        aria-label={`${row.vehicle}, ${weekday.format(date(key))} ${dayNumber.format(date(key))} : ${status}`}
                        aria-selected={selected || undefined}
                        onFocus={() => setFocus({ rowId: row.id, day })}
                        onKeyDown={event => onCellKey(event, row, day)}
                        onPointerDown={event => { if (!onReserve || !free || event.button !== 0 || event.pointerType === "touch") return; event.preventDefault(); setRefused(null); setDrag({ rowId: row.id, anchor: day, current: day }); }}
                        onPointerEnter={() => { if (drag?.rowId === row.id) setDrag({ ...drag, current: day }); }}
                        onPointerUp={event => {
                          // Un balayage tactile est annulé par le navigateur ; un toucher ouvre le jour libre.
                          if (event.pointerType === "touch") {
                            if (free && event.isPrimary) commitRange(row, day, day);
                          } else if (drag?.rowId === row.id) {
                            commitRange(row, drag.anchor, day);
                            setDrag(null);
                          }
                        }} />;
                    })}
                    {todayIndex >= 0 && <span className="gantt-today-line" aria-hidden="true" style={{ insetInlineStart: pct(todayIndex + 0.5) }} />}
                    {row.segments.filter(s => s.tone !== "free").map(s => (
                      <button key={s.id} type="button" suppressHydrationWarning className="gantt-bar" data-legend={ganttLegendKey(s.tone)} data-tone={s.tone}
                        data-clip-start={s.clippedStart || undefined} data-clip-end={s.clippedEnd || undefined} tabIndex={-1}
                        style={{ insetInlineStart: pct(s.start), width: `calc(${pct(s.end - s.start + 1)} - ${(s.clippedStart ? 0 : 3) + (s.clippedEnd ? 0 : 3)}px)`, top: `calc(${s.lane} * var(--gantt-lane) + (var(--gantt-lane) - var(--gantt-bar-height)) / 2)` }}
                        aria-label={segmentLabel(row, s)}
                        onPointerEnter={event => { if (event.pointerType !== "touch") showTip(event, row, s); }} onPointerLeave={() => setTip(null)}
                        onClick={event => openSegment(s, row, event.currentTarget)}>
                        {s.clippedStart && <ChevronLeft className="gantt-clip pilot-dir" size={14} aria-hidden="true" />}
                        <span>{s.client ?? labels[s.tone][lang]}</span>
                        {s.clippedEnd && <ChevronRight className="gantt-clip pilot-dir" size={14} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                </div>;
              })}
            </div>)}
          </div>
        </div>
        <p className="gantt-refused" role="status" aria-live="polite">{refused?.message}</p>
        <footer className="gantt-footer">
          <span role="status">{rowCount}</span>
          {filteredRows.length > 8 && <Button variant="outline" className="gantt-btn" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            {expanded ? tx("Réduire", "عرض أقل") : tx("Afficher toute la flotte", "عرض الأسطول كاملاً")}
          </Button>}
        </footer>
      </>}

      {tip && <div className="gantt-tip" role="tooltip" style={{ left: tip.x, top: tip.y }} dir={direction}>
        <strong>{tip.segment.client ?? tip.row.vehicle}</strong>
        <span>{range(tip.segment)}</span>
        {tip.segment.amount != null && <span dir="ltr">{formatMAD(tip.segment.amount)}</span>}
        {tip.segment.paymentStatus && <span>{tx("Solde", "الرصيد")} : {paymentLabels[tip.segment.paymentStatus]?.[lang] ?? tip.segment.paymentStatus}</span>}
        <em data-legend={ganttLegendKey(tip.segment.tone)}>{labels[tip.segment.tone][lang]}</em>
      </div>}

      <Sheet open={opened !== null} onOpenChange={open => { if (!open) setOpened(null); }}>
        <SheetContent side={rtl ? "left" : "right"} dir={direction} className="gantt-sheet" closeLabel={tx("Fermer", "إغلاق")}
          onCloseAutoFocus={event => {
            if (!openingCalendarRef.current && returnFocusRef.current?.isConnected) {
              event.preventDefault();
              returnFocusRef.current.focus();
            }
          }}>
          {opened && <>
            {/* Les libellés aria (dates, MAD) passent par Intl : le serveur et le
                navigateur peuvent différer d'un espace insécable. */}
            <SheetHeader>
              <CockpitSignature />
              <SheetTitle>{opened.segment.client ?? labels[opened.segment.tone][lang]}</SheetTitle>
              <SheetDescription>{tx("Détails du planning", "تفاصيل التخطيط")}</SheetDescription>
            </SheetHeader>
            <dl className="gantt-sheet-body">
              <div><dt>{tx("Statut", "الحالة")}</dt><dd><span className="gantt-status" data-legend={ganttLegendKey(opened.segment.tone)}>{labels[opened.segment.tone][lang]}</span></dd></div>
              <div><dt>{tx("Véhicule", "المركبة")}</dt><dd>{opened.row.vehicle} <MoroccanPlate plate={opened.row.plate} size="sm" /></dd></div>
              <div><dt>{tx("Période", "الفترة")}</dt><dd>{range(opened.segment)}</dd></div>
              {opened.segment.reference && <div><dt>{tx("Référence", "المرجع")}</dt><dd className="pilot-ref">{opened.segment.reference}</dd></div>}
              {opened.segment.amount != null && <div className="gantt-sheet-amount"><dt>{tx("Montant TTC", "المبلغ شامل الضريبة")}</dt><dd dir="ltr">{formatMAD(opened.segment.amount)}</dd></div>}
              {opened.segment.paymentStatus && <div><dt>{tx("Solde", "الرصيد")}</dt><dd>{paymentLabels[opened.segment.paymentStatus]?.[lang] ?? opened.segment.paymentStatus}</dd></div>}
            </dl>
            <div className="gantt-sheet-actions">
              {opened.segment.reservationId && <Button className="gantt-btn" onClick={() => {
                const id = opened.segment.reservationId;
                if (!id) return;
                openingCalendarRef.current = true;
                setOpened(null);
                onOpenReservation(id);
              }}>{tx("Ouvrir la réservation", "فتح الحجز")}</Button>}
              <Button variant="outline" className="gantt-btn" onClick={() => { openingCalendarRef.current = true; setOpened(null); onOpen(); }}>{tx("Ouvrir dans le calendrier", "فتح في التقويم")}</Button>
            </div>
          </>}
        </SheetContent>
      </Sheet>
    </section>
  );
}
