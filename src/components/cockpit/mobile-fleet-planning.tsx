"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Download, Search, SlidersHorizontal, X } from "lucide-react";
import { AvailabilityRangeForm } from "@/components/shared/availability-range-form";
import { formatCount } from "@/lib/cockpit/dashboard-cockpit";
import { GANTT_LEGEND_ORDER, ganttLegendKey, type FleetPlanningRow, type GanttLegendKey, type PlanningCalendar, type PlanningSegment } from "@/lib/cockpit/fleet-planning";
import { projectMobileDay, type MobileDayGroup } from "@/lib/cockpit/mobile-planning";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { AvailabilityDates } from "@/lib/rental-availability";
import { MoroccanPlate } from "./pilot/moroccan-plate";
import { PlanningLoading } from "./dashboard-loading";

type Group = { category: string | null; rows: FleetPlanningRow[] };
type Props = {
  lang: Locale; keys: string[]; today: string; selectedDay: number; period: string;
  rows: FleetPlanningRow[]; filteredRows: FleetPlanningRow[]; groups: Group[];
  counts: Record<GanttLegendKey, number>; legendFilter: GanttLegendKey | null;
  labels: Record<GanttLegendKey, Record<Locale, string>>;
  search: string; expanded: boolean; remaining: number;
  collapsed: Set<string | null>; loading: boolean; restricted: boolean; failed: boolean; revalidating: boolean;
  mode: "day" | "vehicle"; onMode: (mode: "day" | "vehicle") => void;
  onSelectDay: (index: number) => void; onWeek: (offset: number) => void; week: number;
  onPickDate: (key: string) => void; onSearch: (query: string) => void;
  onStatus: (status: GanttLegendKey | null) => void; onReset: () => void;
  onExpanded: () => void; onCategory: (category: string | null) => void;
  onOpen: () => void; onGrid: () => void; onExport: () => void; onRetry: () => void;
  onAvailability?: (dates: AvailabilityDates) => void; availabilityAnchor?: string;
  onSegment: (segment: PlanningSegment, row: FleetPlanningRow, origin: HTMLElement) => void;
  eventFor: (segment: PlanningSegment) => PlanningCalendar["events"][number] | undefined;
  segmentStatus: (row: FleetPlanningRow, segment: PlanningSegment) => string;
  segmentLabel: (row: FleetPlanningRow, segment: PlanningSegment) => string;
  range: (segment: PlanningSegment) => string;
  categoryLabel: (category: string | null) => string;
};

const groupLabels: Record<MobileDayGroup, Record<Locale, string>> = {
  departures: { fr: "Départs", ar: "المغادرات" }, returns: { fr: "Retours", ar: "الإرجاعات" },
  ongoing: { fr: "Locations en cours", ar: "الكراءات الجارية" }, late: { fr: "Retards", ar: "التأخيرات" },
  unavailable: { fr: "Immobilisations et indisponibilités", ar: "التوقفات وعدم التوفر" },
  reserved: { fr: "Réservations", ar: "الحجوزات" }, completed: { fr: "Terminées", ar: "المنتهية" },
};
const groupOrder: MobileDayGroup[] = ["departures", "returns", "ongoing", "late", "unavailable", "reserved", "completed"];
const civilDate = (key: string) => new Date(`${key}T12:00:00Z`);

export function MobileFleetPlanning(p: Props) {
  const { lang, keys, today, selectedDay, rows, filteredRows, groups, mode } = p;
  const fr = lang === "fr";
  const tx = (a: string, b: string) => fr ? a : b;
  const searchRef = React.useRef<HTMLInputElement>(null);
  const allFiltersRef = React.useRef<HTMLButtonElement>(null);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [availabilityOpen, setAvailabilityOpen] = React.useState(false);
  const [openVehicle, setOpenVehicle] = React.useState<string>();
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const detailsId = React.useId();
  const locale = fr ? "fr-MA" : "ar-MA";
  const fmt = React.useMemo(() => ({
    weekday: new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }),
    day: new Intl.DateTimeFormat(locale, { day: "numeric", numberingSystem: "latn", timeZone: "UTC" }),
    full: new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }),
    clock: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", numberingSystem: "latn", timeZone: "Africa/Casablanca" }),
  }), [locale]);
  const previewRows = React.useMemo(() => groups.flatMap(group => group.rows), [groups]);
  const canPreview = !p.loading && !p.failed && !p.restricted && rows.length > 0;
  const dayGroups = React.useMemo(() => projectMobileDay(previewRows, keys, selectedDay), [previewRows, keys, selectedDay]);
  const activeFilters = !!p.search.trim() || p.legendFilter !== null;
  const hasEvents = groupOrder.some(group => dayGroups[group].length > 0);
  const scope = tx(`${formatCount(previewRows.length)} sur ${formatCount(filteredRows.length)} véhicules affichés`, `${formatCount(previewRows.length)} من ${formatCount(filteredRows.length)} مركبة معروضة`);
  const scopeNote = p.remaining > 0 ? tx("Aperçu limité aux véhicules affichés.", "معاينة محدودة بالمركبات المعروضة.") : tx("Période affichée uniquement.", "الفترة المعروضة فقط.");

  const clockFor = (segment: PlanningSegment, group: MobileDayGroup) => {
    const event = p.eventFor(segment);
    const value = group === "departures" ? event?.startDate : group === "returns" ? event?.endDate : undefined;
    if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))) return null;
    return fmt.clock.format(new Date(value));
  };
  const eventButton = (row: FleetPlanningRow, segment: PlanningSegment, group?: MobileDayGroup) => {
    const time = group ? clockFor(segment, group) : null;
    const showClock = group === "departures" || group === "returns";
    return <button key={`${row.id}:${segment.id}`} type="button" className="mobile-planning-event" data-clock={showClock || undefined} aria-haspopup="dialog"
      aria-label={`${time ? `${time} · ` : ""}${p.segmentLabel(row, segment)}`} onClick={event => p.onSegment(segment, row, event.currentTarget)}>
      {showClock && <span className="mobile-event-time" dir="ltr">{time ?? "—"}</span>}
      <span className="mobile-event-body"><strong><bdi>{row.vehicle}</bdi></strong><MoroccanPlate plate={row.plate} size="sm" />
        <span>{segment.client && <><bdi>{segment.client}</bdi> · </>}{p.segmentStatus(row, segment)}</span>
      </span><ChevronRight size={16} className="pilot-dir" aria-hidden="true" />
    </button>;
  };

  return <div className="mobile-planning" dir={fr ? "ltr" : "rtl"}>
    <header className="mobile-planning-head">
      <div><h2 id="fleet-planning-title" tabIndex={-1}><span className="panel-heading-icon" aria-hidden="true"><CalendarDays size={20} /></span><span>{tx("Planning de la flotte", "تخطيط الأسطول")}</span></h2>
        {!p.loading && !p.failed && !p.restricted && <p>{tx(`${formatCount(rows.length)} véhicules chargés`, `${formatCount(rows.length)} مركبة محمّلة`)}</p>}</div>
      <button type="button" className="mobile-planning-icon" onClick={p.onOpen} aria-label={tx("Ouvrir le calendrier", "فتح التقويم")}><CalendarDays size={18} aria-hidden="true" /></button>
      <details className="mobile-planning-more"><summary aria-label={tx("Autres actions du planning", "إجراءات التخطيط الأخرى")}>···</summary>
        <div><button type="button" onClick={p.onGrid}>{tx("Grille hebdomadaire", "الجدول الأسبوعي")}</button>
          <button type="button" onClick={p.onExport} disabled={!filteredRows.length}><Download size={15} aria-hidden="true" /> {tx("Exporter CSV", "تصدير CSV")}</button></div>
      </details>
    </header>
    {p.revalidating && <p className="gantt-refreshing" role="status">{tx("Actualisation du planning : disponibilités à confirmer.", "جارٍ تحديث التخطيط: يجب تأكيد التوفر.")}</p>}
    {canPreview && !detailsOpen && <div className="mobile-planning-preview">
      <p>{tx("Aperçu", "نظرة عامة")} · <bdi>{p.period}</bdi></p>
      {previewRows.slice(0, 2).map(row => {
        const segments = row.segments.filter(segment => segment.tone !== "free");
        const statuses = [...new Set(segments.filter(segment => segment.start <= selectedDay && segment.end >= selectedDay).map(segment => p.segmentStatus(row, segment)))];
        return <div className="mobile-planning-preview-row" key={row.id}>
          <span className="mobile-vehicle-title"><strong><bdi>{row.vehicle}</bdi></strong><MoroccanPlate plate={row.plate} size="sm" /></span>
          <span className="mobile-vehicle-timeline" role="img" aria-label={segments.length ? segments.map(segment => `${p.segmentStatus(row, segment)} : ${p.range(segment)}`).join(" ; ") : tx("Aucune période affichée", "لا توجد فترة معروضة")}>
            <span className="mobile-timeline-days" aria-hidden="true">{keys.map((key, index) => <bdi key={key} data-selected={index === selectedDay || undefined} data-today={key === today || undefined}>{fmt.day.format(civilDate(key))}</bdi>)}</span>
            <span className="mobile-timeline-lanes" aria-hidden="true" style={{ gridTemplateRows: `repeat(${row.lanes}, 8px)` }}>
              {segments.map(segment => <span key={segment.id} className="mobile-timeline-bar" data-legend={ganttLegendKey(segment.tone)} data-start={segment.clippedStart || undefined} data-end={segment.clippedEnd || undefined}
                style={{ gridColumn: `${segment.start + 1} / ${segment.end + 2}`, gridRow: segment.lane + 1 }} />)}
            </span>
          </span>
          <small>{statuses.length ? statuses.join(" · ") : tx("Aucune période pour ce jour", "لا توجد فترة لهذا اليوم")}</small>
        </div>;
      })}
      {!previewRows.length && <p>{tx("Aucun véhicule ne correspond aux filtres actifs.", "لا توجد مركبة مطابقة للفلاتر النشطة.")}</p>}
    </div>}
    {canPreview && <button type="button" className="mobile-planning-disclosure" aria-expanded={detailsOpen} aria-controls={detailsId}
      onClick={() => {
        if (!detailsOpen && !p.expanded && filteredRows.length > 8) p.onExpanded();
        setDetailsOpen(value => !value);
      }}>
      {detailsOpen ? tx("Réduire le planning", "إخفاء تفاصيل التخطيط") : tx("Afficher tout le planning", "عرض التخطيط كاملاً")}
      <ChevronDown size={18} aria-hidden="true" />
    </button>}
    <div id={detailsId} className="mobile-planning-details" hidden={canPreview && !detailsOpen}>
    <div className="mobile-planning-modes" role="group" aria-label={tx("Vue du planning", "عرض التخطيط")}>
      <button type="button" aria-pressed={mode === "day"} onClick={() => p.onMode("day")}>{tx("Par journée", "حسب اليوم")}</button>
      <button type="button" aria-pressed={mode === "vehicle"} onClick={() => p.onMode("vehicle")}>{tx("Par véhicule", "حسب المركبة")}</button>
    </div>
    <div className="mobile-week-heading">
      <button type="button" onClick={() => p.onWeek(p.week - 1)} aria-label={tx("Semaine précédente", "الأسبوع السابق")}><ChevronLeft className="pilot-dir" size={17} /></button>
      <strong aria-live="polite">{p.period}</strong>
      <button type="button" onClick={() => p.onWeek(p.week + 1)} aria-label={tx("Semaine suivante", "الأسبوع التالي")}><ChevronRight className="pilot-dir" size={17} /></button>
      <button type="button" onClick={() => p.onWeek(0)} disabled={p.week === 0 && selectedDay === 0}>{tx("Aujourd’hui", "اليوم")}</button>
    </div>
    <div className="mobile-week-days" role="group" aria-label={tx("Choisir un jour", "اختيار يوم")}>
      {keys.map((key, index) => <button key={key} type="button" aria-label={fmt.full.format(civilDate(key))}
        aria-pressed={selectedDay === index} aria-current={key === today ? "date" : undefined} onClick={() => p.onSelectDay(index)}>
        <span>{fmt.weekday.format(civilDate(key))}</span><bdi>{fmt.day.format(civilDate(key))}</bdi>{key === today && <i aria-hidden="true" />}
      </button>)}
    </div>
    <div className="mobile-planning-shortcuts">
      <label className="mobile-date-picker"><CalendarDays size={16} aria-hidden="true" /><span>{tx("Choisir une date", "اختيار تاريخ")}</span>
        <input type="date" value={keys[selectedDay]} aria-label={tx("Choisir une date du planning", "اختيار تاريخ التخطيط")} onChange={e => { if (e.target.value) p.onPickDate(e.target.value); }} onBlur={e => { if (!e.currentTarget.value) e.currentTarget.value = keys[selectedDay]; }} />
      </label>
      {p.onAvailability && <Dialog.Root open={availabilityOpen} onOpenChange={setAvailabilityOpen}>
        <Dialog.Trigger className="mobile-availability">{tx("Vérifier une période", "التحقق من فترة")} <ArrowUpRight size={15} aria-hidden="true" /></Dialog.Trigger>
        <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content className="mobile-sheet mobile-planning-sheet" dir={fr ? "ltr" : "rtl"} aria-describedby={undefined}>
          <div className="mobile-sheet-heading"><Dialog.Title>{tx("Vérifier une période", "التحقق من فترة")}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={tx("Fermer", "إغلاق")}>×</Dialog.Close></div>
          <div className="mobile-sheet-body"><AvailabilityRangeForm today={today} lang={lang} submitLabel={tx("Consulter les disponibilités", "عرض التوفر")} onApply={dates => { setAvailabilityOpen(false); p.onAvailability?.(dates); }} /></div>
        </Dialog.Content></Dialog.Portal>
      </Dialog.Root>}
      {!p.onAvailability && p.availabilityAnchor && <a className="mobile-availability" href={p.availabilityAnchor}>{tx("Vérifier une date", "التحقق من تاريخ")} <ArrowUpRight size={15} aria-hidden="true" /></a>}
    </div>
    {rows.length > 0 && !p.loading && !p.restricted && <div className="mobile-planning-search">
      <div><Search size={16} aria-hidden="true" /><input ref={searchRef} type="search" value={p.search} onChange={e => p.onSearch(e.target.value)}
        placeholder={tx("Véhicule, plaque ou client", "المركبة أو اللوحة أو العميل")} aria-label={tx("Filtrer le planning de la flotte", "تصفية تخطيط الأسطول")} />
        {p.search && <button type="button" onClick={() => { p.onSearch(""); searchRef.current?.focus(); }} aria-label={tx("Effacer la recherche", "مسح البحث")}><X size={15} /></button>}</div>
      <Dialog.Root open={filtersOpen} onOpenChange={setFiltersOpen}><Dialog.Trigger className="mobile-planning-filter" data-active={activeFilters || undefined} aria-label={tx(activeFilters ? "Filtres actifs" : "Filtres du planning", activeFilters ? "فلاتر نشطة" : "فلاتر التخطيط")}><SlidersHorizontal size={18} /></Dialog.Trigger>
        <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content className="mobile-sheet mobile-planning-sheet" dir={fr ? "ltr" : "rtl"} aria-describedby={undefined}>
          <div className="mobile-sheet-heading"><Dialog.Title>{tx("Filtres du planning", "فلاتر التخطيط")}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={tx("Fermer", "إغلاق")}>×</Dialog.Close></div>
          <div className="mobile-sheet-body mobile-filter-options"><p>{tx("Véhicules concernés sur la période, selon la recherche. Leurs autres périodes restent visibles.", "المركبات المعنية خلال الفترة وفق البحث. تبقى فتراتها الأخرى ظاهرة.")}</p>
            <button ref={allFiltersRef} type="button" aria-pressed={p.legendFilter === null} onClick={() => p.onStatus(null)}>{tx("Tous", "الكل")}</button>
            {GANTT_LEGEND_ORDER.filter(key => p.counts[key] || key !== "completed" || key === p.legendFilter).map(key => <button key={key} type="button" aria-pressed={p.legendFilter === key} disabled={p.counts[key] === 0 && p.legendFilter !== key} onClick={() => p.onStatus(p.legendFilter === key ? null : key)}>{p.labels[key][lang]} <bdi>{formatCount(p.counts[key])}</bdi></button>)}
            <button type="button" disabled={!activeFilters} onClick={() => { p.onReset(); allFiltersRef.current?.focus(); }}>{tx("Réinitialiser", "إعادة الضبط")}</button>
            <Dialog.Close className="mobile-filter-done">{tx("Voir les résultats", "عرض النتائج")}</Dialog.Close>
          </div>
        </Dialog.Content></Dialog.Portal>
      </Dialog.Root>
    </div>}
    {p.loading ? <div className="gantt-message" role="status"><p>{tx("Chargement du planning : disponibilités non confirmées.", "جارٍ تحميل التخطيط: لم يتم تأكيد التوفر بعد.")}</p><PlanningLoading /></div>
      : p.restricted ? <p className="gantt-message">{tx("Le détail du planning est réservé aux personnes autorisées.", "تفاصيل التخطيط متاحة للمستخدمين المصرح لهم.")}</p>
      : p.failed ? <div className="gantt-message" role="status"><p>{tx("Le planning est indisponible.", "التخطيط غير متاح.")}</p><button type="button" className="gantt-btn" onClick={p.onRetry}>{tx("Réessayer", "إعادة المحاولة")}</button></div>
      : !rows.length ? <p className="gantt-message">{tx("Aucun véhicule à afficher.", "لا توجد مركبات لعرضها.")}</p>
      : !filteredRows.length ? <div className="gantt-message" role="status"><p>{tx("Aucun véhicule ne correspond aux filtres actifs.", "لا توجد مركبة مطابقة للفلاتر النشطة.")}</p><button type="button" className="gantt-btn" onClick={() => { p.onReset(); searchRef.current?.focus(); }}>{tx("Réinitialiser les filtres", "إعادة ضبط الفلاتر")}</button></div>
      : <>
        <div className="mobile-planning-scope"><span>{scope}</span><small>{scopeNote}</small></div>
        {mode === "day" ? <div className="mobile-daily-agenda">
          <h3><time dateTime={keys[selectedDay]}>{fmt.full.format(civilDate(keys[selectedDay]))}</time></h3>
          <div className="mobile-day-summary" role="group" aria-label={tx("Mouvements de l’aperçu", "حركات المعاينة")}>
            <span>{tx("Départs", "المغادرات")} <bdi>{formatCount(dayGroups.departures.length)}</bdi></span>
            <span>{tx("Retours", "الإرجاعات")} <bdi>{formatCount(dayGroups.returns.length)}</bdi></span>
          </div>
          {!hasEvents && <p className="mobile-planning-empty">{tx("Aucun événement dans cet aperçu. La disponibilité reste à vérifier.", "لا توجد أحداث في هذه المعاينة. يجب التحقق من التوفر.")}</p>}
          {groupOrder.filter(group => dayGroups[group].length).map(group => <section className="mobile-event-group" key={group}>
            <h4>{groupLabels[group][lang]} <span>{formatCount(dayGroups[group].length)}</span></h4>
            {[...dayGroups[group]].sort((a, b) => {
              const instant = (segment: PlanningSegment) => {
                const event = p.eventFor(segment);
                const value = group === "departures" ? event?.startDate : group === "returns" ? event?.endDate : undefined;
                return value && !/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? Date.parse(value) : Infinity;
              };
              return instant(a.segment) - instant(b.segment);
            }).map(({ row, segment }) => eventButton(row, segment, group))}
          </section>)}
        </div> : <div className="mobile-vehicle-groups">{groups.map(group => <section key={JSON.stringify(group.category)}>
          <button type="button" className="mobile-category" aria-expanded={!p.collapsed.has(group.category)} onClick={() => p.onCategory(group.category)}>
            <span>{p.categoryLabel(group.category)}</span><bdi>{formatCount(group.rows.length)}</bdi><ChevronDown size={15} aria-hidden="true" />
          </button>
          {!p.collapsed.has(group.category) && group.rows.map(row => {
            const segments = row.segments.filter(segment => segment.tone !== "free");
            const selectedStatuses = [...new Set(segments.filter(segment => segment.start <= selectedDay && segment.end >= selectedDay).map(segment => p.segmentStatus(row, segment)))];
            const accessiblePeriods = segments.length ? segments.map(segment => `${p.segmentStatus(row, segment)} : ${p.range(segment)}`).join(" ; ") : tx("Aucune période affichée", "لا توجد فترة معروضة");
            return <div className="mobile-vehicle-row" key={row.id}>
              <button type="button" className="mobile-vehicle-summary" aria-label={`${row.vehicle} · ${row.plate} · ${accessiblePeriods}`} aria-expanded={openVehicle === row.id} onClick={() => setOpenVehicle(openVehicle === row.id ? undefined : row.id)}>
                <span className="mobile-vehicle-title"><strong><bdi>{row.vehicle}</bdi></strong><MoroccanPlate plate={row.plate} size="sm" /></span>
                <span className="mobile-vehicle-timeline" aria-label={segments.length ? segments.map(segment => `${p.segmentStatus(row, segment)} : ${p.range(segment)}`).join(" ; ") : tx("Aucune période affichée", "لا توجد فترة معروضة")}>
                  <span className="mobile-timeline-days" aria-hidden="true">{keys.map((key, index) => <bdi key={key} data-selected={index === selectedDay || undefined} data-today={key === today || undefined}>{fmt.day.format(civilDate(key))}</bdi>)}</span>
                  <span className="mobile-timeline-lanes" aria-hidden="true" style={{ gridTemplateRows: `repeat(${row.lanes}, 8px)` }}>
                    {segments.map(segment => <span key={segment.id} className="mobile-timeline-bar" data-legend={ganttLegendKey(segment.tone)} data-start={segment.clippedStart || undefined} data-end={segment.clippedEnd || undefined}
                      style={{ gridColumn: `${segment.start + 1} / ${segment.end + 2}`, gridRow: segment.lane + 1 }} />)}
                  </span>
                </span><span className="mobile-vehicle-more">{selectedStatuses.length > 0 && <span>{selectedStatuses.join(" · ")} · </span>}{segments.length ? tx(`${formatCount(segments.length)} période${segments.length === 1 ? "" : "s"}`, `${formatCount(segments.length)} فترات`) : tx("Aucune période affichée", "لا توجد فترة معروضة")} <ChevronDown size={15} aria-hidden="true" /></span>
              </button>
              {openVehicle === row.id && <div className="mobile-vehicle-events">{segments.length ? segments.map(segment => eventButton(row, segment)) : <p>{tx("Aucune période affichée pour cette fenêtre.", "لا توجد فترة معروضة في هذه النافذة.")}</p>}</div>}
            </div>;
          })}
        </section>)}</div>}
        {filteredRows.length > 8 && <button type="button" className="mobile-planning-expand" aria-expanded={p.expanded} onClick={p.onExpanded}>{p.expanded ? tx("Réduire la liste", "عرض أقل") : tx(`Afficher les ${formatCount(p.remaining)} autres véhicules`, `عرض المركبات المتبقية (${formatCount(p.remaining)})`)} <ChevronDown size={16} aria-hidden="true" /></button>}
      </>}
    </div>
  </div>;
}
