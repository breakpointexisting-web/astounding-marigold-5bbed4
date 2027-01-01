"use client";

import { useEffect, useId, useRef, useState, type RefObject, type ReactNode, type PointerEvent, type Dispatch, type SetStateAction } from "react";
import { ArrowUpRight, ChartNoAxesCombined, ChevronDown, Eye, EyeOff, Info, Table2, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import { comparableDelta, formatDateRange, formatMAD, formatSigned } from "@/lib/cockpit/dashboard-cockpit";
import { comparableRevenue, cumulativeRevenue, dailyFromCumulative, dayShare, periodHighlights } from "@/lib/cockpit/finance-series";
import { dashboardPeriod, daysDiff } from "@/lib/cockpit/dashboard-period";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import { useChartMotion, type ChartPresentation } from "./chart-motion";
import { scaleCeiling } from "./reading-charts";
import { InstrumentPixels } from "./instrument-pixels";

const WIDTH = 640, HEIGHT = 200, TOP = 9, BOTTOM = 189;
/** Graduations régulières qui finissent toujours sur le dernier jour. */
export function dateTickIndexes(terminal: number, max: number): number[] {
  if (terminal <= 0) return [0];
  const step = Math.ceil(terminal / (max - 1));
  return Array.from({ length: Math.floor(terminal / step) + 1 }, (_, i) => terminal - i * step).reverse();
}
const decimals = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function money(value?: number) {
  if (value == null || !Number.isFinite(value) || Number.isInteger(value)) return formatMAD(value);
  return decimals.format(value).replaceAll("\u202f", "\u00a0") + "\u00a0MAD";
}
const signedMAD = (value: number) => `${value > 0 ? "+" : ""}${money(value)}`;
const trend = (value: number) => value < 0 ? "down" : value > 0 ? "up" : "flat";

type FinanceSelection = { key: string; index: number; open: boolean };

function RevenuePlot({ current, previous: reference, dateAt, previousDate, daily, lang, comparisonLoading, compare, toggle, scope, period, presentation, selection, setSelection, mobile }: {
  scope: string; period: string; presentation: RefObject<ChartPresentation>;
  mobile: boolean;
  selection?: FinanceSelection; setSelection: Dispatch<SetStateAction<FinanceSelection | undefined>>;
  daily: boolean; compare: boolean; toggle: () => void; previousDate: (index: number) => Date;
  current: number[]; previous: number[]; dateAt: (index: number) => Date; lang: Locale; comparisonLoading: boolean;
}) {
  // Marge intérieure : la première et la dernière date restent centrées sous leur point.
  const START = mobile ? 52 : 30, END = WIDTH - START;
  const areaId = useId();
  const helpId = useId();
  const clipId = useId();
  const selectionKey = JSON.stringify([scope, period, daily, lang]);
  const selected = selection?.key === selectionKey ? selection : undefined;
  const cursor = selected?.open ? selected.index : undefined;
  function setCursor(index?: number) {
    setSelection(last => index == null
      ? last?.open ? { ...last, open: false } : last
      : last?.key === selectionKey && last.index === index && last.open ? last : { key: selectionKey, index, open: true });
  }
  const fr = lang === "fr";
  const locale = fr ? "fr-MA" : "ar-MA";
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC", numberingSystem: "latn" });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 3, numberingSystem: "latn" });
  const available = reference.length > 0;
  const VisibilityIcon = compare ? Eye : EyeOff;
  const previous = compare ? reference : [];
  function axis(series: number[]) {
    const highest = Math.max(0, ...current, ...series);
    const lowest = Math.min(0, ...current, ...series);
    const step = scaleCeiling((highest - lowest) * 1.04 / 4) || 1;
    return { step, topTick: highest === lowest ? 1 : Math.ceil(highest / step), bottomTick: Math.floor(lowest / step) };
  }
  const { step, topTick, bottomTick } = axis(previous);
  const otherAxis = axis(compare ? [] : reference);
  const canFadeComparison = !daily && reference.length > 1 && step === otherAxis.step
    && topTick === otherAxis.topTick && bottomTick === otherAxis.bottomTick;
  const renderedReference = canFadeComparison ? reference : previous;
  const [motionRef, settleMotion] = useChartMotion({ mode: daily ? "daily" : "cumulative", scope, period,
    series: JSON.stringify([current, renderedReference, lang]), compare: canFadeComparison || compare, presentation });
  const touch = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const chartRef = useRef<SVGSVGElement>(null);
  const max = topTick * step;
  const min = bottomTick * step;
  const ticks = Array.from({ length: topTick - bottomTick + 1 }, (_, i) => (topTick - i) * step);
  const terminal = current.length - 1;
  const index = Math.min(selected?.index ?? terminal, terminal);
  const band = (END - START) / current.length;
  const barWidth = Math.min(32, band * (previous.length ? .35 : .64));
  const x = (i: number) => {
    const ltr = daily ? START + (i + .5) * band : terminal === 0 ? WIDTH / 2 : START + i * (END - START) / terminal;
    return fr ? ltr : WIDTH - ltr;
  };
  const y = (value: number) => BOTTOM - (value - min) / (max - min || 1) * (BOTTOM - TOP);
  const curve = (values: number[]) => values.map((value, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(value)}`).join(" ");
  const dateTicks = dateTickIndexes(terminal, mobile ? 4 : 7);
  const currentValue = current[index];
  const previousValue = previous[index];
  const difference = previousValue == null ? undefined : currentValue - previousValue;
  const variation = previousValue == null ? null : comparableDelta(currentValue, previousValue);
  const currentLabel = fr ? "Période actuelle" : "الفترة الحالية";
  const previousLabel = fr ? "Période précédente" : "الفترة السابقة";
  const changeLabel = fr ? "Variation" : "التغير";
  const differenceLabel = fr ? "Écart" : "الفرق";
  const notAvailable = fr ? "Non disponible" : "غير متاح";
  const pointText = [
    fullDate.format(dateAt(index)), `${currentLabel} : ${money(currentValue)}`,
    compare && `${previousLabel} ${previousValue != null ? fullDate.format(previousDate(index)) : ""} : ${previousValue != null ? money(previousValue) : notAvailable}`,
    difference != null && `${differenceLabel} : ${signedMAD(difference)}`,
    variation != null && `${changeLabel} : ${formatSigned(variation)}`,
  ].filter(Boolean).join(". ");

  function selectPoint(event: PointerEvent<SVGSVGElement>) {
    settleMotion();
    const rect = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - rect.left) / rect.width * WIDTH;
    const ltr = fr ? position : WIDTH - position;
    setCursor(Math.max(0, Math.min(terminal, daily ? Math.floor((ltr - START) / band) : Math.round((ltr - START) / (END - START) * terminal))));
  }

  function marker(i: number, value: number, kind: string) {
    return <span className="finance-point" data-kind={kind} aria-hidden="true"
      style={{ left: `${x(i) / WIDTH * 100}%`, top: `${y(value) / HEIGHT * 100}%` }} />;
  }

  function bars(values: number[], reference: boolean) {
    const offset = previous.length ? (reference ? .57 : -.57) * barWidth * (fr ? 1 : -1) : 0;
    return values.map((value, i) => {
      const height = Math.abs(y(value) - y(0));
      return <rect key={i} x={x(i) + offset - barWidth / 2} y={Math.min(y(0), y(value))}
        width={barWidth} height={height} rx={Math.min(2, height / 3)}
        fill={reference ? "var(--finance-compare)" : "currentColor"}
        opacity={cursor == null || index === i ? 1 : .72} />;
    });
  }

  return <figure data-daily={daily} className="finance-figure">
    <figcaption className="finance-legend">
      <span><i aria-hidden="true" />{mobile ? (fr ? "Actuelle" : "الحالية") : currentLabel}</span>
      {available ? <button type="button" aria-pressed={compare} onClick={toggle}>
        <i data-series="previous" aria-hidden="true" />{mobile ? (fr ? "Précédente" : "السابقة") : previousLabel}<VisibilityIcon size={15} aria-hidden="true" />
      </button>
        : <span className="finance-series-note">{comparisonLoading
          ? fr ? "Chargement de la comparaison…" : "جار تحميل المقارنة…"
          : fr ? "Historique comparatif indisponible" : "السجل المقارن غير متاح"}</span>}
    </figcaption>
    <div className="finance-plot" ref={motionRef}>
      <div className="finance-y-axis" aria-hidden="true">
        {mobile && <span className="finance-axis-unit">MAD</span>}
        {ticks.map(value => <span key={value} dir="ltr" style={{ top: `${y(value) / HEIGHT * 100}%` }}>{compact.format(value)}{!mobile && " MAD"}</span>)}
      </div>
      <div className="finance-plot-area">
        <p className="sr-only" id={helpId}>{fr ? "Utilisez les flèches pour parcourir les jours, Échap pour fermer le détail." : "استخدم الأسهم لاستعراض الأيام ومفتاح الهروب لإغلاق التفاصيل."}</p>
        <div className="finance-canvas">
        <svg ref={chartRef} className="finance-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" tabIndex={0} role="slider"
          aria-valuemin={1} aria-valuemax={current.length} aria-valuenow={index + 1} aria-valuetext={pointText} aria-describedby={helpId}
          aria-label={daily ? (fr ? "Montants journaliers" : "المبالغ اليومية") : fr ? "Évolution cumulée par jour" : "التطور التراكمي حسب اليوم"}
          onKeyDown={event => {
            if (event.key === "Escape") { setCursor(undefined); return; }
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            setCursor(event.key === "Home" ? 0 : event.key === "End" ? terminal : Math.max(0, Math.min(terminal, index + (event.key === "ArrowRight" ? 1 : -1) * (fr ? 1 : -1))));
          }}
          onPointerDown={event => {
            if (!mobile) event.currentTarget.focus({ preventScroll: true });
            if (mobile && event.pointerType !== "mouse") touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
            selectPoint(event);
          }}
          onPointerMove={event => {
            if (!mobile || event.pointerType === "mouse") { selectPoint(event); return; }
            const gesture = touch.current;
            if (!gesture || gesture.id !== event.pointerId) return;
            const dx = Math.abs(event.clientX - gesture.x), dy = Math.abs(event.clientY - gesture.y);
            if (!gesture.horizontal && dx > 6 && dx > dy) gesture.horizontal = true;
            if (gesture.horizontal) selectPoint(event);
          }}
          onPointerUp={() => { touch.current = null; }} onPointerCancel={() => { touch.current = null; setCursor(undefined); }}
          onLostPointerCapture={() => { touch.current = null; }}
          onFocus={() => { settleMotion(); setCursor(index); }} onBlur={event => {
            if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.closest(".finance-tooltip")) return;
            setCursor(undefined);
          }}
          onPointerLeave={event => { if (event.pointerType !== "touch" && document.activeElement !== event.currentTarget) setCursor(undefined); }}>
          <defs><linearGradient id={areaId} x1="0%" x2="0%" y1="0%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".15" />
            <stop offset="100%" stopColor="currentColor" stopOpacity=".025" />
          </linearGradient><clipPath id={clipId}><rect data-chart-clip="" data-width={WIDTH} data-height={HEIGHT}
            data-baseline={y(0)} data-reverse={!fr} width={WIDTH} height={HEIGHT} /></clipPath></defs>
          {ticks.map(value => <line key={value} x1={0} x2={WIDTH} y1={y(value)} y2={y(value)} className="finance-grid" />)}
          <g clipPath={`url(#${clipId})`}>{daily ? <>{bars(previous, true)}{bars(current, false)}</> : <>
          {terminal > 0 && <path fill={`url(#${areaId})`} d={`${curve(current)} L ${x(terminal)} ${y(0)} L ${x(0)} ${y(0)} Z`} />}
          {renderedReference.length > 1 && <path className="finance-line-previous" data-fade={canFadeComparison} data-hidden={!compare} d={curve(renderedReference)} />}
          <path className="finance-line-current" d={curve(current)} />
          </>}</g>
          {cursor != null && <line x1={x(index)} x2={x(index)} y1={TOP} y2={BOTTOM} className="finance-cursor" />}
        </svg>
        {!daily && <>
        {marker(terminal, current[terminal], "terminal")}
        {cursor != null && index !== terminal && marker(index, currentValue, "current")}
        {previousValue != null && (cursor != null || previous.length === 1) && marker(index, previousValue, "previous")}
        {previous.length === 1 && index !== 0 && marker(0, previous[0], "previous")}
        </>}
        </div>
        <div className="finance-x-axis" aria-hidden="true">{dateTicks.map(i =>
          <span key={i} data-tick="" style={{ left: `${x(i) / WIDTH * 100}%`, transform: "translateX(-50%)" }}>{shortDate.format(dateAt(i))}</span>)}</div>
      </div>
      {selected && <div className="finance-tooltip" data-open={selected.open} aria-hidden={!mobile || !selected.open ? true : undefined} data-side={x(index) > WIDTH / 2 ? "left" : "right"} dir={fr ? "ltr" : "rtl"}>
        <div aria-hidden={mobile || undefined}><strong>{fullDate.format(dateAt(index))}</strong>
        <dl>
          <div><dt>{currentLabel}</dt><dd><bdi>{money(currentValue)}</bdi></dd></div>
          {compare && <div><dt>{previousValue != null ? fullDate.format(previousDate(index)) : previousLabel}</dt><dd><bdi>{previousValue != null ? money(previousValue) : notAvailable}</bdi></dd></div>}
          {difference != null && <div data-trend={trend(difference)}><dt>{differenceLabel}</dt><dd><bdi>{signedMAD(difference)}</bdi></dd></div>}
          {variation != null && <div data-trend={trend(variation)}><dt>{changeLabel}</dt><dd><bdi>{formatSigned(variation)}</bdi></dd></div>}
        </dl></div>
        {mobile && selected.open && <button type="button" className="finance-tooltip-close" title={fr ? "Fermer le détail du graphique" : "إغلاق تفاصيل الرسم البياني"} aria-label={fr ? "Fermer le détail du graphique" : "إغلاق تفاصيل الرسم البياني"} onClick={event => { if (event.detail === 0) chartRef.current?.focus({ preventScroll: true }); setCursor(undefined); }}><X size={15} aria-hidden="true" /></button>}
      </div>}
    </div>
  </figure>;
}

export function FinanceSummary({ snapshot, lang, onOpen, periodControl, presentation, mobile = false }: { presentation?: RefObject<ChartPresentation>; periodControl?: ReactNode; snapshot: DashboardSnapshot; lang: Locale; onOpen?: () => void; mobile?: boolean }) {
  const fr = lang === "fr";
  const locale = fr ? "fr-MA" : "ar-MA";
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue");
  const { period, now, source } = snapshot;
  const localPresentation = useRef<ChartPresentation>(null);
  const scope = JSON.stringify([source, snapshot.user.agency, snapshot.user.fullName, snapshot.user.role.fr]);
  const loadComparison = source === "live" && period.key === "month" && Boolean(revenue?.spark?.length);
  const [reference, setReference] = useState<{ scope: string; now: string; days?: number[] }>();

  // Keep the existing authorized month comparison request. The demo already
  // carries its own correctly scaled, comparable daily series.
  useEffect(() => {
    if (!loadComparison) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/dashboard/cockpit?period=previous", { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const previous: DashboardSnapshot = await response.json();
      if (!controller.signal.aborted) setReference({ scope, now, days: previous.kpis.find(kpi => kpi.id === "revenue")?.spark ?? undefined });
    }
    void load().catch(() => { if (!controller.signal.aborted) setReference({ scope, now }); });
    return () => controller.abort();
  }, [loadComparison, now, scope]);

  const [table, setTable] = useState(false);
  const [daily, setDaily] = useState(false);
  const [compare, setCompare] = useState(true);
  const [selection, setSelection] = useState<FinanceSelection>();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsId = useId();
  const analysisId = useId();
  if (!revenue) return null;
  const days = revenue.spark ?? [];
  const current = cumulativeRevenue(days);
  // The live endpoint supplies compareLabel only after a successful aggregate.
  // A successful sum with no reservations omits prevTotal; a failed query omits both.
  const previousTotal = revenue.prevTotal ?? (source === "live" && revenue.compareLabel ? 0 : undefined);
  const previous = revenue.prevSpark?.length
    ? cumulativeRevenue(revenue.prevSpark.slice(0, current.length))
    : comparableRevenue(reference?.scope === scope && reference.now === now && loadComparison ? reference.days ?? [] : [], current.length, previousTotal);
  const from = new Date(period.from);
  const last = new Date(Math.max(+from, +new Date(period.to) - 1));
  const elapsedDays = period.key === "week" ? 7 : +new Date(period.to) > +from ? daysDiff(from, last) + 1 : 0;
  const calendarDays = period.key === "week" ? 7 : +new Date(period.to) > +from ? daysDiff(from, last) + 1 : 0;
  const completeDays = days.length > 0 && days.length === calendarDays && days.every(Number.isFinite);
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" });
  const currentRange = formatDateRange(from, last, lang);
  const first = jourCivilMaroc(from);
  const dateAt = (index: number) => new Date(`${cleJour(ajouterJours(first, index))}T12:00:00Z`);
  const { peak, peakIndex, positiveDays } = periodHighlights(days);
  const negativeDays = days.filter(value => value < 0).length;
  const peakDay = peakIndex >= 0 && completeDays ? shortDate.format(dateAt(peakIndex)) : undefined;
  const { reference: comparisonWindow } = dashboardPeriod(new Date(now), period.key);
  const referenceRange = previousTotal != null && comparisonWindow.lt > comparisonWindow.gte
    ? formatDateRange(comparisonWindow.gte, new Date(+comparisonWindow.lt - 1), lang) : undefined;
  const difference = previousTotal != null ? revenue.value - previousTotal : undefined;
  const variation = previousTotal != null && previousTotal > 0 ? revenue.delta : undefined;
  const amount = money(revenue.value);
  const referenceFirst = jourCivilMaroc(comparisonWindow.gte);
  const previousDate = (index: number) => new Date(`${cleJour(ajouterJours(referenceFirst, index))}T12:00:00Z`);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2, numberingSystem: "latn" });

  return <section className={mobile ? "finance-mini finance-mini-mobile" : "finance-mini"} aria-labelledby="finance-mini-title" dir={fr ? "ltr" : "rtl"}>
    <article className="finance-performance">
      <InstrumentPixels />
      <header className="finance-performance-head">
        <h2 id="finance-mini-title"><span className="panel-heading-icon" aria-hidden="true"><ChartNoAxesCombined size={20} /></span><span>{fr ? "Performance financière" : "الأداء المالي"}</span></h2>
        {periodControl}
      </header>
      <div className="finance-definition">
        <span>{fr ? "Montant encaissé des réservations" : "المبلغ المحصل من الحجوزات"}</span>
        <span className="finance-date">{currentRange}</span>
        {mobile && <Dialog.Root>
          <Dialog.Trigger className="finance-info-trigger" title={fr ? "Informations sur les montants encaissés" : "معلومات عن المبالغ المحصلة"} aria-label={fr ? "Informations sur les montants encaissés" : "معلومات عن المبالغ المحصلة"}><Info size={17} aria-hidden="true" /></Dialog.Trigger>
          <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content className="mobile-sheet finance-info-sheet" dir={fr ? "ltr" : "rtl"} aria-describedby={undefined}>
            <div className="mobile-sheet-heading"><Dialog.Title>{fr ? "Montant encaissé des réservations" : "المبلغ المحصل من الحجوزات"}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={fr ? "Fermer" : "إغلاق"}>×</Dialog.Close></div>
            <div className="mobile-sheet-body"><p>{fr ? "Par date de création, selon le statut de paiement actuel." : "حسب تاريخ الإنشاء، وفق حالة الدفع الحالية."}</p>
              <dl><div><dt>{fr ? "Période actuelle" : "الفترة الحالية"}</dt><dd><bdi>{amount}</bdi><small>{currentRange}</small></dd></div>
                <div><dt>{fr ? "Période précédente" : "الفترة السابقة"}</dt><dd><bdi>{money(previousTotal)}</bdi>{referenceRange && <small>{referenceRange}</small>}</dd></div>
                {variation != null && <div><dt>{fr ? "Variation" : "التغير"}</dt><dd><bdi>{formatSigned(variation, revenue.deltaUnit)}</bdi></dd></div>}
              </dl></div>
          </Dialog.Content></Dialog.Portal>
        </Dialog.Root>}
      </div>
      <div className="finance-headline">
        <strong dir="ltr">{amount.replace(/\u00a0MAD$/, "")}<small> MAD</small></strong>
        {variation != null && <span className="finance-change" data-trend={trend(difference ?? variation)}>
          <bdi>{formatSigned(variation, revenue.deltaUnit)}</bdi><span className="sr-only"> {revenue.compareLabel?.[lang]}</span>
        </span>}
      </div>
      <dl className="finance-baseline">
        <dt>{fr ? "Période précédente" : "الفترة السابقة"}</dt><dd><bdi className={previousTotal === 0 ? "sr-only" : undefined}>{money(previousTotal)}</bdi>{previousTotal === 0 && <span>{fr ? "aucun encaissement" : "لا توجد مبالغ محصلة"}</span>}</dd>
        {referenceRange && <dd>{referenceRange}</dd>}
      </dl>
      <p className="finance-metric-note">{fr ? "Par date de création · selon le statut actuel" : "حسب تاريخ الإنشاء · وفق حالة الدفع الحالية"}</p>
      {mobile && <button type="button" className="finance-mobile-disclosure" aria-expanded={detailsOpen}
        aria-controls={`${detailsId} ${analysisId}`} onClick={() => setDetailsOpen(value => !value)}>
        {detailsOpen ? (fr ? "Réduire les détails" : "إخفاء التفاصيل") : (fr ? "Voir les détails financiers" : "عرض التفاصيل المالية")}
        <ChevronDown size={18} aria-hidden="true" />
      </button>}
      <div id={detailsId} className="finance-details" hidden={mobile && !detailsOpen}>
      {current.length && !(mobile && revenue.reservationCount === 0) ? <>
        <div className="finance-tools">
          {!table && <div role="group" aria-label={fr ? "Mesure" : "المقياس"}>
            <button type="button" aria-pressed={!daily} onClick={() => setDaily(false)}>{fr ? "Cumulé" : "تراكمي"}</button>
            <button type="button" aria-pressed={daily} onClick={() => setDaily(true)}>{fr ? "Journalier" : "يومي"}</button>
          </div>}
          {mobile ? <button type="button" className="finance-table-toggle" aria-pressed={table} aria-label={table ? (fr ? "Afficher le graphique" : "عرض الرسم البياني") : (fr ? "Afficher le tableau" : "عرض الجدول")}
            onClick={() => { setSelection(last => last?.open ? { ...last, open: false } : last); setTable(value => !value); }}>
            {table ? <ChartNoAxesCombined size={17} aria-hidden="true" /> : <Table2 size={17} aria-hidden="true" />}<span>{table ? (fr ? "Graphique" : "الرسم") : (fr ? "Tableau" : "جدول")}</span>
          </button> : <div role="group" aria-label={fr ? "Affichage" : "العرض"}>
            <button type="button" aria-pressed={!table} onClick={() => setTable(false)}>{fr ? "Graphique" : "رسم بياني"}</button>
            <button type="button" aria-pressed={table} onClick={() => {
              setSelection(last => last?.open ? { ...last, open: false } : last);
              setTable(true);
            }}>{fr ? "Tableau" : "جدول"}</button>
          </div>}
        </div>
        {table ? <div className="finance-ledger" tabIndex={0} role="region" aria-label={fr ? "Détail journalier TTC" : "التفاصيل اليومية شاملة الضريبة"}>
          {mobile ? <table className="finance-ledger-mobile">
            <thead><tr><th scope="col">{fr ? "Date" : "التاريخ"}</th><th scope="col">{fr ? "Détail TTC" : "التفاصيل شامل الضريبة"}</th></tr></thead>
            <tbody>{days.map((value, i) => {
              const share = dayShare(value, revenue.value);
              return <tr key={i}><th scope="row">{shortDate.format(dateAt(i))}</th><td><div><span>{fr ? "Jour" : "اليوم"}</span><bdi>{money(value)}</bdi></div>
                <div><span>{fr ? "Cumul" : "التراكمي"}</span><bdi>{money(current[i])}</bdi></div>
                <div><span>{fr ? "Part du total" : "من الإجمالي"}</span><bdi>{share == null ? "—" : percent.format(share)}</bdi></div></td></tr>;
            })}</tbody><tfoot><tr><th scope="row">{fr ? "Total" : "المجموع"}</th><td>
              <div><span>{fr ? "Montant TTC" : "المبلغ شامل الضريبة"}</span><bdi>{amount}</bdi></div>
              <div><span>{fr ? "Cumul TTC" : "التراكمي"}</span><bdi>{money(current[current.length - 1])}</bdi></div>
              <div><span>{fr ? "Part du total" : "من الإجمالي"}</span><bdi>{revenue.value > 0 ? percent.format(1) : "—"}</bdi></div>
            </td></tr></tfoot>
          </table> : <table>
            <thead><tr>
              <th scope="col">{fr ? "Date" : "التاريخ"}</th>
              <th scope="col">{fr ? "Montant TTC" : "المبلغ اليومي"}</th>
              <th scope="col">{fr ? "Cumul TTC" : "التراكمي"}</th>
              <th scope="col">{fr ? "Part du total" : "من الإجمالي"}</th>
            </tr></thead>
            <tbody>{days.map((value, i) => {
              const share = dayShare(value, revenue.value);
              return <tr key={i}>
                <th scope="row">{shortDate.format(dateAt(i))}</th>
                <td><bdi>{money(value)}</bdi></td>
                <td><bdi>{money(current[i])}</bdi></td>
                <td>{share == null ? "—" : percent.format(share)}</td>
              </tr>;
            })}</tbody>
            <tfoot><tr><th scope="row">{fr ? "Total" : "المجموع"}</th>
              <td><bdi>{amount}</bdi></td><td><bdi>{money(current[current.length - 1])}</bdi></td>
              <td>{revenue.value > 0 ? percent.format(1) : "—"}</td>
            </tr></tfoot>
          </table>}
        </div> : <RevenuePlot scope={scope} period={`${period.key}:${period.from}`} selection={selection} setSelection={setSelection} presentation={presentation ?? localPresentation} daily={daily} current={daily ? days : current}
          previous={daily ? dailyFromCumulative(previous) : previous} previousDate={previousDate}
          compare={compare} toggle={() => setCompare(value => !value)} dateAt={dateAt} lang={lang} mobile={mobile}
          comparisonLoading={loadComparison && (reference?.scope !== scope || reference.now !== now)} />}
        {!completeDays && <p className="finance-incomplete-note">{fr ? "Série journalière incomplète pour cette période." : "البيانات اليومية لهذه الفترة غير مكتملة."}</p>}
      </>
        : <p className="finance-empty">{mobile && revenue.reservationCount === 0 ? (fr ? "Aucun paiement déclaré" : "لا توجد دفعات مسجلة") : (fr ? "Aucune série journalière disponible pour cette période." : "لا تتوفر بيانات يومية لهذه الفترة.")}</p>}
      </div>
    </article>
    <aside id={analysisId} className="finance-analysis" aria-labelledby="finance-analysis-title" hidden={mobile && !detailsOpen}>
      <InstrumentPixels />
      <header>
        <h2 id="finance-analysis-title"><span className="panel-heading-icon" aria-hidden="true"><ChartNoAxesCombined size={20} /></span><span>{fr ? "Analyse de la période" : "تحليل الفترة"}</span></h2>
        <p>{fr ? "Écart avec la période précédente" : "الفرق عن الفترة السابقة"}</p>
        <strong dir="ltr" data-trend={difference == null ? undefined : trend(difference)}>
          {difference == null ? "—" : signedMAD(difference)}
        </strong>
        <small>{previousTotal == null ? (fr ? "Comparaison indisponible" : "المقارنة غير متاحة") : referenceRange ? (fr ? `par rapport au ${referenceRange}` : `مقارنة مع ${referenceRange}`) : null}</small>
      </header>
      <dl className="finance-insights">
        <div>
          <dt>{fr ? "Moyenne journalière" : "المعدل اليومي"}
            {elapsedDays > 0 && <small>{fr ? `Sur ${elapsedDays} jour${elapsedDays === 1 ? "" : "s"} calendaire${elapsedDays === 1 ? "" : "s"}` : `على مدى ${elapsedDays} يومًا تقويميًا`}<br />{currentRange}</small>}
          </dt>
          <dd><bdi>{elapsedDays > 0 ? money(revenue.value / elapsedDays) : "—"}</bdi></dd>
        </div>
        <div>
          <dt>{fr ? "Meilleure journée" : "أفضل يوم"}{peakDay && <small>{peakDay}</small>}</dt>
          <dd><bdi>{peakDay ? money(peak) : "—"}</bdi></dd>
        </div>
        {days.length > 0 && <div className="finance-positive-days">
          <dt>{fr ? "Jours à montant positif" : "أيام بمبلغ موجب"}<small>{currentRange}</small></dt>
          <dd><bdi>{!completeDays ? "—" : `${positiveDays} / ${days.length}`}</bdi></dd>
          {mobile && completeDays && <dd className="finance-activity-detail"><div className="finance-activity" role="img" aria-label={fr ? `${positiveDays} jours positifs, ${negativeDays} négatifs et ${days.length - positiveDays - negativeDays} à zéro sur ${days.length} jours` : `${positiveDays} أيام موجبة، ${negativeDays} سالبة و${days.length - positiveDays - negativeDays} بصفر من أصل ${days.length} يومًا`} style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((value, index) => <span key={index} data-value={value > 0 ? "positive" : value < 0 ? "negative" : "zero"} />)}
          </div></dd>}
          {mobile && completeDays && negativeDays > 0 && <dd className="finance-activity-note">{fr ? `${negativeDays} jour${negativeDays > 1 ? "s" : ""} à montant négatif` : `${negativeDays} أيام بمبلغ سالب`}</dd>}
          {!completeDays && <dd className="finance-incomplete">{fr ? "Série journalière incomplète" : "البيانات اليومية غير مكتملة"}</dd>}
        </div>}
      </dl>
      {onOpen && <button className="finance-open" type="button" onClick={onOpen}>
        {fr ? "Voir les finances" : "عرض المالية"}<ArrowUpRight className="pilot-dir" size={16} aria-hidden="true" />
      </button>}
    </aside>
  </section>;
}
