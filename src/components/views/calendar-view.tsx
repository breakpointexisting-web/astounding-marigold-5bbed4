"use client";

import { CalendarAvailability } from "@/components/views/calendar-availability";
import type { AvailabilityDates } from "@/lib/rental-availability";
import { useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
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
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { useI18n } from "@/lib/i18n";
import { useIsMobile } from "@/hooks/use-mobile";
import { CalendarMobile } from "@/components/views/calendar-mobile";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { plural } from "@/lib/cockpit/dashboard-cockpit";

/* ------------------------------------------------------------------
   FRISE (timeline) — refonte visuelle uniquement.
   La logique métier (fetch /api/calendar, statuts, handlers) est inchangée :
   RESERVATION_STATUS reste la source de vérité pour les libellés ; la palette
   ci-dessous ne concerne QUE les barres de la frise et suit le mapping
   unique : Confirmée = violet, En cours = bleu, Terminée = vert,
   En attente = ambre (warning), No-show / En retard = rouge danger,
   Immobilisé = ardoise plein (jamais hachuré, jamais bordeaux).
   Chaque entrée porte fond + texte (jamais `text-white` nu sur un aplat) :
   le 1er token reste le fond (utilisé par les pastilles mobiles).
   ------------------------------------------------------------------ */
export const BAR_TONES: Record<string, string> = {
  confirmed: "bg-reserved-solid text-on-reserved hover:bg-reserved-solid",
  active: "bg-info-solid text-on-info hover:bg-info-solid",
  completed: "bg-success-solid text-on-success hover:bg-success-solid",
  // En attente = ambre (mapping unique pending → warning, phase 2 § 6) :
  // encre sur warning-solid 8,96:1 (C0-1 : blanc sur gris 2,58:1) +
  // filet warning-600 (exception phase 2 § 6 : tout aplat warning-solid
  // sur fond clair porte un filet 1 px).
  pending: "bg-warning-solid text-on-warning border border-warning hover:bg-warning-solid",
  no_show: "bg-danger-solid text-on-danger hover:bg-danger-solid",
  overdue: "bg-danger-solid text-on-danger hover:bg-danger-solid",
};

type RangeMode = "week" | "14d" | "month";
type Density = "comfort" | "compact";

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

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

export function CalendarView({ availability, onReserve }: { availability?: AvailabilityDates; onReserve?: (vehicleId: string, dates: AvailabilityDates) => void } = {}) {
  const { lang, dir, t } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [currentDate, setCurrentDate] = useState(() => availability ? new Date(`${availability.from}T12:00:00`) : new Date());
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [blocks, setBlocks] = useState<ImmobilisationBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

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

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const frame = window.requestAnimationFrame(async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const res = await fetch(`/api/calendar?month=${monthKey}`, { signal });
        if (!res.ok) throw new Error("Calendrier indisponible");
        const data = await res.json();
        if (signal.aborted) return;
        setEvents(data.events || []);
        setBlocks(data.blocks || []);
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
  }, [monthKey, retryCount]);

  // Jours du mois (la fenêtre de la frise est toujours contenue dans ce mois :
  // le fetch mensuel existant couvre donc tout ce qui est affiché).
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  const days: number[] = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Fenêtre affichée : 7 / 14 jours ancrés sur le jour courant, ou mois entier.
  const step = mode === "week" ? 7 : mode === "14d" ? 14 : daysInMonth;
  const anchorDay = currentDate.getDate();
  const windowDays =
    mode === "month"
      ? days
      : days.slice(anchorDay - 1, Math.min(daysInMonth, anchorDay - 1 + step));
  const colCount = windowDays.length;

  // Événements pour un jour donné (inchangé)
  const dayBounds = (day: number) => ({
    start: new Date(year, month, day, 0, 0, 0),
    end: new Date(year, month, day, 23, 59, 59),
  });
  const getEventsForDay = (day: number): CalEvent[] => {
    const { start, end } = dayBounds(day);
    return events.filter((e) => new Date(e.startDate) <= end && new Date(e.endDate) >= start);
  };
  const getBlocksForDay = (day: number): ImmobilisationBlock[] => {
    const { start, end } = dayBounds(day);
    return blocks.filter((b) => new Date(b.startDate) <= end && new Date(b.endDate) >= start);
  };

  const today = new Date();
  const isToday = (day: number) =>
    today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => setCurrentDate(new Date());
  // Navigation de la frise : réutilise setCurrentDate (le fetch mensuel suit).
  const goPrev = () =>
    mode === "month" ? prevMonth() : setCurrentDate(new Date(year, month, anchorDay - step));
  const goNext = () =>
    mode === "month" ? nextMonth() : setCurrentDate(new Date(year, month, anchorDay + step));

  // Libellés d'en-tête de la fenêtre affichée
  const rangeFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { day: "numeric", month: "short" });
  const weekdayFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { weekday: "short" });
  const dayLabelFmt = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const rangeLabel =
    mode === "month"
      ? monthLabel
      : `${rangeFmt.format(new Date(year, month, windowDays[0]))} – ${rangeFmt.format(new Date(year, month, windowDays[colCount - 1]))} ${year}`;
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
  const monthRevenue = events.reduce((s, e) => s + (e.status !== "cancelled" ? e.totalTTC : 0), 0);
  const activeCount = events.filter((e) => e.status === "active").length;
  const confirmedCount = events.filter((e) => e.status === "confirmed").length;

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
    for (const e of events) rowFor(e.vehicle).events.push(e);
    for (const b of blocks) rowFor(b.vehicle).blocks.push(b);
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

  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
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

  // Position verticale d'une barre selon densité + couloir.
  const barGeom = (lane: number, multi: boolean) => {
    if (!compact) {
      if (!multi) return "top-1/2 h-7 -translate-y-1/2";
      return lane === 0 ? "top-1.5 h-6" : "top-8.5 h-6";
    }
    if (!multi) return "top-1/2 h-5 -translate-y-1/2";
    return lane === 0 ? "top-0.75 h-4.5" : "top-6.75 h-4.5";
  };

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
  const selectedDayEvents = selectedDay ? getEventsForDay(selectedDay) : [];
  const selectedDayBlocks = selectedDay ? getBlocksForDay(selectedDay) : [];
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
            <PlateBadge plate={block.vehicle.plate} compact />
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
              {e.reference} · {formatDate(e.startDate)} <span className="inline-block rtl:-scale-x-100">→</span> {formatDate(e.endDate)} ({e.days}j)
            </p>
            <p className="h-amount-sm">{formatMAD(e.totalTTC)}</p>
          </div>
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
    { label: tx("Confirmée", "مؤكدة"), dot: "bg-reserved-solid", icon: "check" },
    { label: tx("En cours", "جارية"), dot: "bg-info-solid", icon: "calendar" },
    { label: tx("En retard", "متأخرة"), dot: "bg-danger-solid", icon: "danger" },
    { label: tx("No-show", "لم يحضر"), dot: "bg-danger-solid", icon: "error" },
    { label: tx("Terminée", "منتهية"), dot: "bg-success-solid", icon: "success" },
    { label: tx("En attente", "قيد الانتظار"), dot: "bg-warning-solid", icon: "pending" },
    { label: tx("Immobilisé", "متوقفة"), dot: "bg-slate-solid", icon: "maintenance" },
  ] satisfies { label: string; dot: string; icon: AppIconName }[];

  const headerTitle = tx("Calendrier", "التقويم");
  const headerSubtitle = tx("Réservations et immobilisations", "الحجوزات وتوقف المركبات");
  const headerActions = <Button variant="outline" onClick={goToday}>{tx("Aujourd'hui", "اليوم")}</Button>;

  return (
    <PageShell
      dir={dir}
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={headerTitle} subtitle={headerSubtitle} mobileActions={headerActions} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={headerTitle} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >
      {availability && <CalendarAvailability initial={availability} lang={lang}
        onNavigateDate={from => setCurrentDate(new Date(`${from}T12:00:00`))} onReserve={onReserve} />}
      {loadError ? <SectionLoadError title={tx("Calendrier indisponible", "التقويم غير متاح")}
        retryLabel={tx("Réessayer", "إعادة المحاولة")} onRetry={() => setRetryCount(count => count + 1)} /> : <>
      {/* Stats rapides (desktop) — la version mobile compacte vit dans CalendarMobile */}
      <div className="dispatch-metrics hidden gap-3 lg:grid lg:grid-cols-4">
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Réservations", "الحجوزات")}</p>
          <p className="h-amount-lg mt-1 tabular-nums">{events.length}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("En cours", "جارية")}</p>
          <p className="h-amount-lg mt-1 tabular-nums text-success">{activeCount}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Revenus mois", "مداخيل الشهر")}</p>
          <p className="h-amount-lg mt-1">{formatMAD(monthRevenue)}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Immobilisés", "متوقفة")}</p>
          <p className="h-amount-lg mt-1 tabular-nums text-destructive">{blocks.filter((b) => b.active).length}</p>
        </Card>
      </div>

      {/* Vue mobile (< lg) : Agenda / Véhicules — mêmes données, mêmes handlers,
          réutilise notamment setSelectedDay (identique au clic sur une barre). */}
      <CalendarMobile
        tx={tx}
        ar={ar}
        events={events}
        blocks={blocks}
        rows={rows}
        year={year}
        month={month}
        daysInMonth={daysInMonth}
        currentDate={currentDate}
        setCurrentDate={setCurrentDate}
        onToday={goToday}
        setSelectedDay={setSelectedDay}
        getEventsForDay={getEventsForDay}
        getBlocksForDay={getBlocksForDay}
        barTone={barTone}
        stats={{
          total: events.length,
          active: activeCount,
          revenue: monthRevenue,
          blocked: blocks.filter((b) => b.active).length,
        }}
      />

      {/* Frise horizontale (desktop uniquement, cf. CalendarMobile ci-dessus) :
          lignes = véhicules, colonnes = jours. Largeur resserrée (plus de
          pleine largeur) pour rester lisible sur grand écran. Les détails du
          jour ne réservent plus 25 % de l'écran : ils s'ouvrent dans un
          panneau latéral coulissant. */}
      <div className="dispatch-calendar-frame hidden min-w-0 lg:block">
          <div className="overflow-hidden rounded-xl border border-line/60 bg-surface-card shadow-hairline dark:shadow-none">
            {/* En-tête de fenêtre : navigation + bascules vue / densité */}
            <div className="flex flex-col gap-2 border-b border-line/60 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center justify-center gap-1 sm:justify-start">
                  <Button variant="outline" size="sm" onClick={goPrev} aria-label={prevLabel}>
                    <AppIcon name="chevron-left" size="sm" />
                    <span className="hidden lg:inline">{prevLabel}</span>
                  </Button>
                  <span className="h-data-1 min-w-0 truncate text-center tabular-nums" title={rangeLabel}>
                    <span className="md:hidden">{mode === "week" ? `${tx("Semaine du", "أسبوع")} ` : ""}</span>
                    {rangeLabel}
                  </span>
                  <Button variant="outline" size="sm" onClick={goNext} aria-label={nextLabel}>
                    <span className="hidden lg:inline">{nextLabel}</span>
                    <AppIcon name="chevron-right" size="sm" />
                  </Button>
                </div>
                <div className="hidden items-center gap-2 md:flex">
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
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 md:hidden">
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
              </div>
            </div>

            {/* Piste défilante */}
            <div className="relative">
              <div
                ref={scrollerRef}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
                className={cn("overflow-x-auto scrollbar-thin transition-opacity")}
              >
                {/* Semaine mobile : la piste se cale sur 7 colonnes tapables ;
                    sinon gabarit 900 / 1100 px avec défilement horizontal. */}
                <div className={cn("min-w-225 md:min-w-275", isMobile && mode === "week" && "min-w-0")}>
                  {/* En-tête des jours */}
                  <div className="sticky top-0 z-30 flex border-b border-line/60 bg-surface-card">
                    <div className="sticky start-0 z-20 flex h-12 w-35 shrink-0 items-center border-e border-line/60 bg-surface-card px-3 md:w-55">
                      <span className="text-ck-micro font-semibold text-ck-muted">
                        {tx("Véhicule", "المركبة")}
                      </span>
                    </div>
                    <div className="flex flex-1">
                      {windowDays.map((d) => {
                        const t = isToday(d);
                        return (
                          <div
                            key={d}
                            className={cn(
                              "flex h-12 min-w-12 flex-1 flex-col items-center justify-center border-s border-line md:min-w-14",
                              t && "border-s-2 border-s-ink bg-surface-hover"
                            )}
                          >
                            <span className={cn("text-ck-micro font-semibold", t ? "text-ink" : "text-ck-muted")}>
                              {weekdayFmt.format(new Date(year, month, d))}
                            </span>
                            <span className={cn("text-sm font-semibold tabular-nums", t ? "text-ink" : "text-ink")}>
                              {d}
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
                        <div key={i} className={cn("flex border-b border-line", compact ? "h-12" : "h-16")}>
                          <div className="flex w-35 shrink-0 flex-col justify-center gap-1.5 border-e border-line/60 bg-surface-card px-3 md:w-55">
                            <Skeleton className="h-3.5 w-24 rounded-md" />
                            <Skeleton className="h-3 w-16 rounded-md" />
                          </div>
                          <div className="flex flex-1 items-center px-4">
                            <Skeleton className="h-7 w-1/3 rounded-full" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {rows.map((row) => {
                    const segs = buildSegs(row);
                    const multi = segs.some((s) => s.lane > 0);
                    const busy = new Set<number>();
                    for (const s of segs) for (let i = s.first; i <= s.last; i++) busy.add(windowDays[i]);
                    return (
                      <div key={row.plate} className={cn("flex border-b border-line", compact ? "h-12" : "h-16")}>
                        {/* Colonne véhicule collante */}
                        <div className="sticky start-0 z-20 flex w-35 shrink-0 flex-col justify-center border-e border-line/60 bg-surface-card px-3 md:w-55">
                          <p className="truncate text-sm font-medium text-ink">
                            {row.brand} {row.model}
                          </p>
                          {!compact && (
                            <PlateBadge plate={row.plate} compact className="mt-0.5 self-start" />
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
                                onClick={() => setSelectedDay(selectedDay === d ? null : d)}
                                aria-pressed={selectedDay === d}
                                aria-label={`${row.brand} ${row.model} · ${row.plate} · ${dayLabelFmt.format(new Date(year, month, d))} · ${free ? tx("Libre", "متاح") : tx("Événement affiché", "حدث معروض")}`}
                                title={free ? tx("Libre", "متاح") : undefined}
                                className={cn(
                                  "group relative min-w-12 flex-1 border-s border-line bg-surface-card transition-colors hover:bg-surface-hover focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand md:min-w-14",
                                  t && "border-s-2 border-s-ink bg-surface-hover",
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
                                    {tx("Libre", "متاح")}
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
                                    onClick={() => setSelectedDay(windowDays[s.first])}
                                    title={`${tx("Immobilisé", "متوقفة")} · ${b.vehicle.plate} · ${b.reference}`}
                                    aria-label={`${tx("Immobilisé", "متوقفة")} · ${b.vehicle.brand} ${b.vehicle.model} · ${b.vehicle.plate} · ${b.reference}`}
                                    className={cn(
                                      "pointer-events-auto absolute flex items-center gap-1 overflow-hidden rounded-full bg-slate-solid px-2 text-xs font-medium text-on-slate shadow-sm dark:shadow-none hover:bg-slate-solid",
                                      barGeom(s.lane, multi)
                                    )}
                                    style={{ insetInlineStart: left, width }}
                                  >
                                    <AppIcon name="maintenance" size="sm" />
                                    <span className="hidden min-w-0 truncate md:inline">{tx("Immobilisé", "متوقفة")} · <span dir="ltr">{b.vehicle.plate}</span></span>
                                  </button>
                                );
                              }
                              const e = s.event!;
                              const span = s.last - s.first + 1;
                                const status = eventStatus(e);
                                const eventLabel = `${status} · ${e.vehicle.brand} ${e.vehicle.model} · ${e.vehicle.plate} · ${e.client.name} · ${e.reference} · ${formatDate(e.startDate)} → ${formatDate(e.endDate)}`;
                              return (
                                <button
                                  key={`e-${e.id}`}
                                  type="button"
                                  onClick={() => setSelectedDay(windowDays[s.first])}
                                  title={eventLabel}
                                  aria-label={eventLabel}
                                  className={cn(
                                    "pointer-events-auto absolute flex items-center gap-1 overflow-hidden rounded-full px-2 text-xs font-medium shadow-sm dark:shadow-none",
                                    barTone(e),
                                    barGeom(s.lane, multi)
                                  )}
                                  style={{ insetInlineStart: left, width }}
                                >
                                  <AppIcon name={eventIcon(e)} size="sm" />
                                  {/* Les barres courtes affichent l'icône et le début du statut. */}
                                  <span className="hidden min-w-0 truncate md:block">
                                    {span >= 3 ? `${status} · ${e.client.name}` : status}
                                  </span>
                                  {/* Mobile : pastille + 2 lettres */}
                                  <span className="flex items-center gap-1 md:hidden">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/80" />
                                    {initialsOf(e.client.name)}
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
            </div>

            {/* Légende */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-3 py-2 sm:px-4">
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
            </div>
          </div>
      </div>

      <Dialog open={selectedDay !== null} onOpenChange={(o) => { if (!o) setSelectedDay(null); }}>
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
