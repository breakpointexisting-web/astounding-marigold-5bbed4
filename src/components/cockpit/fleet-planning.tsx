"use client";

import * as React from "react";
import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight, Download, RotateCcw, Search, X } from "lucide-react";
import { PlateBadge } from "./ck-primitives";
import { Button } from "@/components/ui/button";
import { LinkAction } from "@/components/shared/semantic-colors";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale, PlanningRow } from "@/lib/cockpit/dashboard-types";
import { RESERVATION_STATUS_LABELS } from "@/lib/cockpit/fleet-rules";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { layoutFleetPlanning, planningWindow, type PlanningCalendar, type PlanningSegment, type PlanningTone, type PlanningVehicle } from "@/lib/cockpit/fleet-planning";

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

const date = (key: string) => new Date(`${key}T12:00:00Z`);

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function FleetPlanning({ now, lang, live, allowed, preview, onOpen }: {
  now: string; lang: Locale; live: boolean; allowed: boolean; preview: PlanningRow[]; onOpen: () => void;
}) {
  const [week, setWeek] = React.useState(0);
  const [expanded, setExpanded] = React.useState(false);
  const [retry, setRetry] = React.useState(0);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [toneFilter, setToneFilter] = React.useState<PlanningTone | "all">("all");
  const [sortBy, setSortBy] = React.useState<"default" | "alerts" | "name">("default");
  const viewport = React.useRef<HTMLDivElement>(null);
  const today = planningWindow(new Date(now), 0).keys[0];
  const { keys, months } = planningWindow(new Date(now), week);
  const monthKey = months.join(",");
  const query = `${monthKey}:${retry}`;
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
        if (!controller.signal.aborted) setResponse({ query, payload: { vehicles, calendar: {
          events: calendar.flatMap(month => month.events), blocks: calendar.flatMap(month => month.blocks),
        } } });
      })
      .catch(() => { if (!controller.signal.aborted) setResponse({ query, payload: null }); });
    return () => controller.abort();
  }, [live, allowed, monthKey, query, now]);

  const tx = (fr: string, ar: string) => lang === "fr" ? fr : ar;
  const direction = lang === "ar" ? "rtl" : "ltr";
  const locale = lang === "ar" ? "ar-MA" : "fr-MA";
  const summary = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const dayNumber = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const payload = response?.query === query ? response.payload : undefined;
  // Démo : même calcul que le live (layoutFleetPlanning) sur le jeu de démonstration,
  // pour que la règle « départ passé sans remise des clés » s'applique partout.
  const demo = React.useMemo(() => (live ? null : buildDemoPlanning(new Date(now))), [live, now]);
  const rows = payload ? layoutFleetPlanning(payload.vehicles, payload.calendar, keys, today)
    : demo ? layoutFleetPlanning(demo.vehicles, demo.calendar, keys, today) : [];
  void preview;

  const availableTones: { tone: PlanningTone; count: number }[] = (
    ["overdue", "departure_late", "no_show", "departure_due", "rented", "reserved", "pending", "unavailable", "free", "completed"] as PlanningTone[]
  )
    .map(tone => ({
      tone,
      count: rows.filter(row => row.segments.some(s => s.tone === tone)).length,
    }))
    .filter(entry => entry.count > 0);

  const effectiveTone = toneFilter !== "all" && availableTones.some(entry => entry.tone === toneFilter)
    ? toneFilter
    : "all";
  const normalizedQuery = normalizeText(searchQuery);
  const filteredRows = rows.filter(row => {
    if (effectiveTone !== "all" && !row.segments.some(s => s.tone === effectiveTone)) return false;
    if (!normalizedQuery) return true;
    const haystack = normalizeText(
      [
        row.vehicle,
        row.plate,
        ...row.segments.map(s => [s.client ?? "", s.reference ?? "", labels[s.tone][lang]].join(" ")),
      ].join(" "),
    );
    return haystack.includes(normalizedQuery);
  });

  const sortedRows = React.useMemo(() => {
    if (sortBy === "default") return filteredRows;
    const copy = [...filteredRows];
    if (sortBy === "name") {
      copy.sort((a, b) => a.vehicle.localeCompare(b.vehicle, locale));
    } else if (sortBy === "alerts") {
      const rank = (row: (typeof filteredRows)[number]) => {
        const hasOverdue = row.segments.some(s => s.tone === "overdue") ? 0 : 1;
        const hasOverlap = row.overlap ? 0 : 1;
        return hasOverdue * 2 + hasOverlap;
      };
      copy.sort((a, b) => rank(a) - rank(b) || a.vehicle.localeCompare(b.vehicle, locale));
    }
    return copy;
  }, [filteredRows, sortBy, locale]);

  const hasFilters = normalizedQuery.length > 0 || effectiveTone !== "all" || sortBy !== "default";
  const visible = expanded ? sortedRows : sortedRows.slice(0, 8);
  const rowCount = hasFilters
    ? lang === "fr"
      ? `${visible.length} affiché${visible.length === 1 ? "" : "s"} sur ${sortedRows.length} correspondant${sortedRows.length === 1 ? "" : "s"} (${rows.length} au total)`
      : `عرض ${visible.length} من ${sortedRows.length} مطابقة (${rows.length} إجمالاً)`
    : visible.length === rows.length
      ? lang === "fr"
        ? `${rows.length} véhicule${rows.length === 1 ? "" : "s"}`
        : `${rows.length} مركبة`
      : lang === "fr"
        ? `${visible.length} véhicule${visible.length === 1 ? "" : "s"} sur ${rows.length}`
        : `${visible.length} مركبة من ${rows.length}`;
  const changeWeek = (offset: number) => { setWeek(offset); viewport.current?.scrollTo({ left: 0 }); };
  const resetPlanningFilters = () => {
    setSearchQuery("");
    setToneFilter("all");
    setSortBy("default");
    setExpanded(false);
  };
  const loading = live && allowed && payload === undefined;
  const activeLegends: PlanningTone[] = ["free", "rented", "reserved", "pending", "overdue", "unavailable"];
  for (const tone of ["departure_due", "departure_late", "no_show"] as PlanningTone[]) {
    if (rows.some(row => row.segments.some(s => s.tone === tone))) activeLegends.push(tone);
  }
  if (rows.some(row => row.segments.some(s => s.tone === "completed"))) activeLegends.push("completed");

  const segmentSummary = (s: PlanningSegment) => {
    if (s.tone === "overdue" && !s.from && s.to) return `${tx("Retour prévu", "موعد الإرجاع")}: ${summary.format(date(s.to))}`;
    const start = s.from ?? keys[s.start];
    const end = s.to ?? keys[s.end];
    if (s.from && !s.to && s.tone === "unavailable") return `${summary.format(date(start))} · ${tx("Fin non renseignée", "النهاية غير محددة")}`;
    return start === end ? summary.format(date(start)) : summary.formatRange(date(start), date(end));
  };

  const exportCsv = () => {
    if (sortedRows.length === 0) return;
    const headers = [
      tx("Véhicule", "المركبة"),
      tx("Plaque", "اللوحة"),
      tx("Chevauchement", "تداخل"),
      ...keys.map(key => `${weekday.format(date(key))} ${dayNumber.format(date(key))}`),
    ];
    const lines = [
      headers.map(escapeCsvCell).join(";"),
      ...sortedRows.map(row => {
        const dayCells = keys.map((_, dayIdx) => {
          const covering = row.segments.filter(s => s.start <= dayIdx && s.end >= dayIdx);
          if (covering.length === 0) return tx("Aucune période", "لا توجد فترة");
          return covering
            .map(s => [labels[s.tone][lang], s.client ?? s.reference ?? ""].filter(Boolean).join(" - "))
            .join(" | ");
        });
        return [
          row.vehicle,
          row.plate,
          row.overlap ? tx("Oui", "نعم") : tx("Non", "لا"),
          ...dayCells,
        ].map(escapeCsvCell).join(";");
      }),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `planning-flotte-${keys[0]}-${keys[6]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="fleet-planning" aria-labelledby="fleet-planning-title" aria-busy={loading || undefined}>
      <header className="dispatch-ops-header schedule-heading">
        <div className="schedule-heading-copy">
          <div className="calendar-leaf" aria-hidden="true">
            <small>{new Intl.DateTimeFormat(locale, {month:"short",timeZone:"UTC"}).format(date(keys[0]))}</small>
            <b>{new Intl.DateTimeFormat(locale, {day:"2-digit",timeZone:"UTC"}).format(date(keys[0]))}</b>
          </div>
          <div>
          <h2 id="fleet-planning-title" tabIndex={-1}>{tx("Planning de la flotte · 7 jours", "تخطيط الأسطول · 7 أيام")}</h2>
          <p>{tx("Disponibilités et mouvements par véhicule", "التوافر والحركات حسب المركبة")}</p>
          </div>
        </div>
        <LinkAction onClick={onOpen}>{tx("Ouvrir le calendrier", "فتح التقويم")}</LinkAction>
      </header>

      {(!live || allowed) && <div className="schedule-controls">
        <div className="fleet-planning-toolbar">
          <div className="fleet-planning-range">
            {live && <Button variant="ghost" size="icon" onClick={() => changeWeek(week - 1)}
              aria-label={tx("7 jours précédents", "الأيام السبعة السابقة")}><ChevronLeft className="rtl:rotate-180" /></Button>}
            <strong aria-live="polite">{summary.formatRange(date(keys[0]), date(keys[6]))}</strong>
            {live && <Button variant="ghost" size="icon" onClick={() => changeWeek(week + 1)}
              aria-label={tx("7 jours suivants", "الأيام السبعة التالية")}><ChevronRight className="rtl:rotate-180" /></Button>}
          </div>
          {live && <Button variant="outline" size="sm" disabled={week === 0} onClick={() => changeWeek(0)}>
            {tx("Aujourd’hui", "اليوم")}
          </Button>}
        </div>
        <div className="fleet-planning-legend">
          {activeLegends.map(tone => <span key={tone}><i data-planning-tone={tone} aria-hidden="true" />{labels[tone][lang]}</span>)}
          <span><ArrowUpFromLine aria-hidden="true" />{tx("Départ", "انطلاق")}</span>
          <span><ArrowDownToLine aria-hidden="true" />{tx("Retour", "إرجاع")}</span>
        </div>
      </div>}

      {!loading && (!live || allowed) && payload !== null && rows.length > 0 && (
        <div className="planning-filters">
          <div className="ops-search-field">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setExpanded(false);
              }}
              placeholder={tx("Filtrer véhicule, plaque ou client…", "تصفية المركبة أو اللوحة أو العميل…")}
              aria-label={tx("Filtrer le planning de la flotte", "تصفية تخطيط الأسطول")}
            />
            {searchQuery && (
              <button
                type="button"
                className="ops-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label={tx("Effacer la recherche", "مسح البحث")}
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
          <select
            className="rb-select planning-select"
            aria-label={tx("Filtrer par statut", "تصفية حسب الحالة")}
            value={effectiveTone}
            onChange={(event) => {
              setToneFilter(event.target.value as PlanningTone | "all");
              setExpanded(false);
            }}
          >
            <option value="all">{tx("Tous les statuts", "كل الحالات")}</option>
            {availableTones.map(({ tone, count }) => (
              <option key={tone} value={tone}>
                {labels[tone][lang]} ({count})
              </option>
            ))}
          </select>
          <select
            className="rb-select planning-select"
            aria-label={tx("Trier les véhicules", "ترتيب المركبات")}
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as "default" | "alerts" | "name")}
          >
            <option value="default">{tx("Ordre par défaut", "الترتيب الافتراضي")}</option>
            <option value="alerts">{tx("Retards et alertes d’abord", "التأخيرات والتنبيهات أولاً")}</option>
            <option value="name">{tx("Véhicule (A → Z)", "المركبة (أ ← ي)")}</option>
          </select>
          {hasFilters && (
            <button type="button" className="ops-reset-btn" onClick={resetPlanningFilters}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>{tx("Réinitialiser", "إعادة الضبط")}</span>
            </button>
          )}
          <button
            type="button"
            className="planning-export-btn"
            disabled={sortedRows.length === 0}
            onClick={exportCsv}
          >
            <Download size={13} aria-hidden="true" />
            <span>{tx("Exporter CSV", "تصدير CSV")}</span>
          </button>
        </div>
      )}

      {loading ? <div className="fleet-planning-message" role="status">
        <p>{tx("Chargement du planning…", "جارٍ تحميل التخطيط…")}</p><Skeleton className="h-24" />
      </div> : live && !allowed ? <p className="fleet-planning-message">{tx("Le détail du planning est réservé aux personnes autorisées.", "تفاصيل التخطيط متاحة للمستخدمين المصرح لهم.")}</p>
      : payload === null ? <div className="fleet-planning-message" role="status">
        <p>{tx("Le planning est indisponible.", "التخطيط غير متاح.")}</p>
        <Button variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>{tx("Réessayer", "إعادة المحاولة")}</Button>
      </div> : rows.length === 0 ? <p className="fleet-planning-message">{tx("Aucun véhicule à afficher.", "لا توجد مركبات لعرضها.")}</p>
      : sortedRows.length === 0 ? <div className="fleet-planning-message" role="status">
        <p>{tx("Aucun véhicule ne correspond aux filtres actifs.", "لا توجد مركبة مطابقة للفلاتر النشطة.")}</p>
        <Button variant="outline" size="sm" onClick={resetPlanningFilters}>{tx("Réinitialiser les filtres", "إعادة ضبط الفلاتر")}</Button>
      </div> :
        <>
          <p className="fleet-planning-scroll-hint">{tx("Faites défiler pour voir les 7 jours.", "مرّر لعرض الأيام السبعة.")}</p>
          <div className="fleet-planning-scroll ck-scroll" dir="ltr" ref={viewport} tabIndex={0} role="region"
            aria-label={tx("Planning détaillé, défilement horizontal", "التخطيط المفصل، تمرير أفقي")}>
            <table className="fleet-planning-table">
              <colgroup><col className="fleet-planning-identity-col" />{keys.map(key => <col key={key} />)}</colgroup>
              <thead><tr>
                <th scope="col" dir={direction}>{tx("Véhicule", "المركبة")}</th>
                {keys.map(key => <th scope="col" key={key} dir={direction} data-today={key === today}>
                  <small>{weekday.format(date(key))}</small>
                  <time dateTime={key} aria-current={key === today ? "date" : undefined}>{dayNumber.format(date(key))}</time>
                  {key === today && <small>{tx("Aujourd’hui", "اليوم")}</small>}
                </th>)}
              </tr></thead>
              <tbody>{visible.map(row => <tr key={row.id}>
                <th scope="row" dir={direction}>
                  <strong>{row.vehicle}</strong><PlateBadge plate={row.plate} compact />
                  {row.overlap && <small className="fleet-planning-overlap">{tx("Chevauchement", "تداخل")}</small>}
                </th>
                <td colSpan={7}>
                  <div className="fleet-planning-track" style={{ gridTemplateRows: `repeat(${row.lanes}, auto)` }}>
                    {keys.map((key, index) => <i key={key} aria-hidden="true" data-today={key === today}
                      style={{ gridColumn: index + 1, gridRow: "1 / -1" }} />)}
                    {row.segments.length === 0 && <span className="fleet-planning-no-event" dir={direction}>
                      {tx("Aucune période enregistrée", "لا توجد فترة مسجلة")}
                    </span>}
                    {row.segments.map(s => {
                      const style = { gridColumn: `${s.start + 1} / ${s.end + 2}`, gridRow: s.lane + 1 };
                      const label = labels[s.tone][lang];
                      if (s.tone === "free" || s.id.startsWith("gap-")) return (
                        <span className="fleet-planning-segment" data-planning-tone={s.tone} style={style} key={s.id}><span className="fleet-planning-segment-label" dir={direction}>{label}</span></span>
                      );
                      return <Popover key={s.id}>
                        <PopoverTrigger asChild>
                          <button type="button" className="fleet-planning-segment" data-planning-tone={s.tone}
                            style={style}
                            aria-label={`${row.vehicle} · ${label} · ${segmentSummary(s)}`} title={`${label} · ${segmentSummary(s)}`}>
                            {s.departure && <ArrowUpFromLine className="fleet-planning-departure" aria-hidden="true" />}
                            <span className="fleet-planning-segment-label" dir={direction}>
                              {label}
                              {s.from && s.to && s.end > s.start && <small>{dayNumber.formatRange(date(s.from), date(s.to))}</small>}
                            </span>
                            {s.returnDue && <ArrowDownToLine className="fleet-planning-return" aria-hidden="true" />}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 space-y-2" dir={direction} aria-label={`${row.vehicle} · ${label}`}>
                          <p className="font-semibold">{row.vehicle} · {label}</p>
                          {s.from && s.to && s.tone !== "unavailable" ? (
                            <dl className="text-sm text-ck-muted">
                              <div><dt className="inline font-medium">{tx("Départ", "انطلاق")} : </dt><dd className="inline">{summary.format(date(s.from))}</dd></div>
                              <div><dt className="inline font-medium">{tx("Retour prévu", "موعد الإرجاع")} : </dt><dd className="inline">{summary.format(date(s.to))}</dd></div>
                            </dl>
                          ) : <p className="text-sm text-ck-muted">{segmentSummary(s)}</p>}
                          {(s.reference || s.client) && <p className="text-sm">{[s.reference, s.client].filter(Boolean).join(" · ")}</p>}
                        </PopoverContent>
                      </Popover>;
                    })}
                  </div>
                </td>
              </tr>)}</tbody>
            </table>
          </div>
          <footer className="fleet-planning-footer">
            <span role="status">{rowCount}</span>
            {sortedRows.length > 8 && <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
              {expanded ? tx("Réduire", "عرض أقل") : tx("Afficher toute la flotte", "عرض الأسطول كاملاً")}
            </Button>}
          </footer>
        </>}
    </section>
  );
}
