"use client";

import { useEffect, useId, useState, type PointerEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import { comparableDelta, formatMAD, formatSigned } from "@/lib/cockpit/dashboard-cockpit";
import { comparableRevenue, cumulativeRevenue } from "@/lib/cockpit/finance-series";
import { dashboardPeriod, daysDiff } from "@/lib/cockpit/dashboard-period";
import { ajouterJours, cleJour, FUSEAU_MAROC, jourCivilMaroc } from "@/lib/date-maroc";
import { scaleCeiling } from "./reading-charts";

const WIDTH = 640, HEIGHT = 200, START = 6, END = 634, TOP = 9, BOTTOM = 189;
const signedMAD = (value: number) => `${value > 0 ? "+" : ""}${formatMAD(value)}`;
const trend = (value: number) => value < 0 ? "down" : value > 0 ? "up" : "flat";

function RevenuePlot({ current, previous, dateAt, lang, comparisonLoading }: {
  current: number[]; previous: number[]; dateAt: (index: number) => Date; lang: Locale; comparisonLoading: boolean;
}) {
  const areaId = useId();
  const helpId = useId();
  const [cursor, setCursor] = useState<number>();
  const fr = lang === "fr";
  const locale = fr ? "fr-MA" : "ar-MA";
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC", numberingSystem: "latn" });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1, numberingSystem: "latn" });
  const highest = Math.max(0, ...current, ...previous);
  const lowest = Math.min(0, ...current, ...previous);
  const step = scaleCeiling((highest - lowest) / 4) || 1;
  const topTick = Math.ceil(highest / step);
  const bottomTick = Math.floor(lowest / step);
  const max = topTick * step;
  const min = bottomTick * step;
  const ticks = Array.from({ length: topTick - bottomTick + 1 }, (_, i) => (topTick - i) * step);
  const terminal = current.length - 1;
  const index = Math.min(cursor ?? terminal, terminal);
  const x = (i: number) => {
    const ltr = terminal === 0 ? WIDTH / 2 : START + i * (END - START) / terminal;
    return fr ? ltr : WIDTH - ltr;
  };
  const y = (value: number) => BOTTOM - (value - min) / (max - min || 1) * (BOTTOM - TOP);
  const curve = (values: number[]) => values.map((value, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(value)}`).join(" ");
  const dateTicks = Array.from({ length: Math.min(5, current.length) }, (_, i) =>
    Math.round(i * terminal / Math.max(1, Math.min(5, current.length) - 1)));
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
    fullDate.format(dateAt(index)), `${currentLabel} : ${formatMAD(currentValue)}`,
    `${previousLabel} : ${previousValue != null ? formatMAD(previousValue) : notAvailable}`,
    difference != null && `${differenceLabel} : ${signedMAD(difference)}`,
    variation != null && `${changeLabel} : ${formatSigned(variation)}`,
  ].filter(Boolean).join(". ");

  function selectPoint(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - rect.left) / rect.width * WIDTH;
    const ltr = fr ? position : WIDTH - position;
    setCursor(Math.max(0, Math.min(terminal, Math.round((ltr - START) / (END - START) * terminal))));
  }

  function marker(i: number, value: number, kind: string) {
    return <span className="finance-point" data-kind={kind} aria-hidden="true"
      style={{ left: `${x(i) / WIDTH * 100}%`, top: `calc(var(--finance-plot-height) * ${y(value) / HEIGHT})` }} />;
  }

  return <figure className="finance-figure">
    <figcaption className="finance-legend">
      <span><i aria-hidden="true" />{currentLabel}</span>
      {previous.length > 0 ? <span><i data-series="previous" aria-hidden="true" />{previousLabel}</span>
        : <span className="finance-series-note">{comparisonLoading
          ? fr ? "Chargement de la comparaison…" : "جار تحميل المقارنة…"
          : fr ? "Historique comparatif indisponible" : "السجل المقارن غير متاح"}</span>}
    </figcaption>
    <div className="finance-plot">
      <div className="finance-y-axis" aria-hidden="true">
        {ticks.map(value => <span key={value} dir="ltr" style={{ top: `${y(value) / HEIGHT * 100}%` }}>{compact.format(value)} MAD</span>)}
      </div>
      <div className="finance-plot-area">
        <p className="sr-only" id={helpId}>{fr ? "Utilisez les flèches pour parcourir les jours, Échap pour fermer le détail." : "استخدم الأسهم لاستعراض الأيام ومفتاح الهروب لإغلاق التفاصيل."}</p>
        <svg className="finance-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" tabIndex={0} role="slider"
          aria-valuemin={1} aria-valuemax={current.length} aria-valuenow={index + 1} aria-valuetext={pointText} aria-describedby={helpId}
          aria-label={fr ? "Évolution cumulée par jour" : "التطور التراكمي حسب اليوم"}
          onKeyDown={event => {
            if (event.key === "Escape") { setCursor(undefined); return; }
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            setCursor(event.key === "Home" ? 0 : event.key === "End" ? terminal : Math.max(0, Math.min(terminal, index + (event.key === "ArrowRight" ? 1 : -1) * (fr ? 1 : -1))));
          }}
          onPointerDown={selectPoint} onPointerMove={selectPoint} onPointerCancel={() => setCursor(undefined)}
          onFocus={() => setCursor(active => active ?? terminal)} onBlur={() => setCursor(undefined)}
          onPointerLeave={event => { if (event.pointerType !== "touch" && document.activeElement !== event.currentTarget) setCursor(undefined); }}>
          <defs><linearGradient id={areaId} x1="0%" x2="0%" y1="0%" y2="100%">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".15" />
            <stop offset="100%" stopColor="currentColor" stopOpacity=".025" />
          </linearGradient></defs>
          {ticks.map(value => <line key={value} x1={START} x2={END} y1={y(value)} y2={y(value)} className="finance-grid" />)}
          {dateTicks.map(i => <line key={i} x1={x(i)} x2={x(i)} y1={TOP} y2={BOTTOM} className="finance-grid-vertical" />)}
          {terminal > 0 && <path fill={`url(#${areaId})`} d={`${curve(current)} L ${x(terminal)} ${y(0)} L ${x(0)} ${y(0)} Z`} />}
          {previous.length > 1 && <path className="finance-line-previous" d={curve(previous)} />}
          <path className="finance-line-current" d={curve(current)} />
          {cursor != null && <line x1={x(index)} x2={x(index)} y1={TOP} y2={BOTTOM} className="finance-cursor" />}
        </svg>
        {marker(terminal, current[terminal], "terminal")}
        {cursor != null && index !== terminal && marker(index, currentValue, "current")}
        {previousValue != null && (cursor != null || previous.length === 1) && marker(index, previousValue, "previous")}
        {previous.length === 1 && index !== 0 && marker(0, previous[0], "previous")}
        <div className="finance-x-axis" aria-hidden="true">{dateTicks.map((i, order) =>
          <span key={i} data-secondary={order % 2 === 1 && order < dateTicks.length - 1} style={{
            left: `${x(i) / WIDTH * 100}%`,
            transform: x(i) === START ? "none" : x(i) === END ? "translateX(-100%)" : "translateX(-50%)",
          }}>{shortDate.format(dateAt(i))}</span>)}</div>
      </div>
      {cursor != null && <div className="finance-tooltip" aria-hidden="true" data-side={x(index) > WIDTH / 2 ? "left" : "right"} dir={fr ? "ltr" : "rtl"}>
        <strong>{fullDate.format(dateAt(index))}</strong>
        <dl>
          <div><dt>{currentLabel}</dt><dd><bdi>{formatMAD(currentValue)}</bdi></dd></div>
          <div><dt>{previousLabel}</dt><dd><bdi>{previousValue != null ? formatMAD(previousValue) : notAvailable}</bdi></dd></div>
          {difference != null && <div><dt>{differenceLabel}</dt><dd><bdi>{signedMAD(difference)}</bdi></dd></div>}
          {difference != null && <div><dt>{changeLabel}</dt><dd><bdi>{variation != null ? formatSigned(variation) : "—"}</bdi></dd></div>}
        </dl>
      </div>}
    </div>
  </figure>;
}

export function FinanceSummary({ snapshot, lang, onOpen }: { snapshot: DashboardSnapshot; lang: Locale; onOpen?: () => void }) {
  const fr = lang === "fr";
  const locale = fr ? "fr-MA" : "ar-MA";
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue");
  const { period, now, source } = snapshot;
  const loadComparison = source === "live" && period.key === "month" && Boolean(revenue?.spark?.length);
  const [reference, setReference] = useState<{ now: string; days?: number[] }>();

  // Keep the existing authorized month comparison request. The demo already
  // carries its own correctly scaled, comparable daily series.
  useEffect(() => {
    if (!loadComparison) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/dashboard/cockpit?period=previous", { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const previous: DashboardSnapshot = await response.json();
      if (!controller.signal.aborted) setReference({ now, days: previous.kpis.find(kpi => kpi.id === "revenue")?.spark ?? undefined });
    }
    void load().catch(() => { if (!controller.signal.aborted) setReference({ now }); });
    return () => controller.abort();
  }, [loadComparison, now]);

  if (!revenue) return null;
  const days = revenue.spark ?? [];
  const current = cumulativeRevenue(days);
  // The live endpoint supplies compareLabel only after a successful aggregate.
  // A successful sum with no reservations omits prevTotal; a failed query omits both.
  const previousTotal = revenue.prevTotal ?? (source === "live" && revenue.compareLabel ? 0 : undefined);
  const previous = revenue.prevSpark?.length
    ? cumulativeRevenue(revenue.prevSpark.slice(0, current.length))
    : comparableRevenue(reference?.now === now && loadComparison ? reference.days ?? [] : [], current.length, previousTotal);
  const from = new Date(period.from);
  const last = new Date(Math.max(+from, +new Date(period.to) - 1));
  const elapsedDays = +new Date(period.to) > +from ? daysDiff(from, last) + 1 : 0;
  const rangeFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: FUSEAU_MAROC, numberingSystem: "latn" });
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn" });
  const first = jourCivilMaroc(from);
  const dateAt = (index: number) => new Date(`${cleJour(ajouterJours(first, index))}T12:00:00Z`);
  const peak = Math.max(0, ...days);
  const peakDay = peak > 0 ? shortDate.format(dateAt(days.indexOf(peak))) : undefined;
  const { reference: comparisonWindow } = dashboardPeriod(new Date(now), period.key);
  const referenceRange = previousTotal != null && comparisonWindow.lt > comparisonWindow.gte
    ? rangeFormat.formatRange(comparisonWindow.gte, new Date(+comparisonWindow.lt - 1)) : undefined;
  const difference = previousTotal != null ? revenue.value - previousTotal : undefined;
  const variation = revenue.delta;
  const amount = formatMAD(revenue.value);

  return <section className="finance-mini" aria-labelledby="finance-mini-title" dir={fr ? "ltr" : "rtl"}>
    <article className="finance-performance">
      <header className="finance-performance-head">
        <h2 id="finance-mini-title">{fr ? "Performance financière" : "الأداء المالي"}</h2>
        <span className="finance-date">{rangeFormat.formatRange(from, last)}</span>
      </header>
      <div className="finance-headline">
        <strong dir="ltr">{amount.replace(/\u00a0MAD$/, "")}<small> MAD</small></strong>
        {variation != null && <span className="finance-change" data-trend={trend(difference ?? variation)}>
          <bdi>{formatSigned(variation, revenue.deltaUnit)}</bdi><span className="sr-only"> {revenue.compareLabel?.[lang]}</span>
        </span>}
      </div>
      <p className="finance-metric-name">{fr ? "Réservations TTC cumulées" : "المبلغ التراكمي للحجوزات شامل الضريبة"}</p>
      <p className="finance-metric-note">{fr ? "Par date de départ · hors encaissements" : "حسب تاريخ المغادرة · باستثناء التحصيل"}</p>
      {current.length ? <RevenuePlot key={period.from} current={current} previous={previous} dateAt={dateAt} lang={lang}
        comparisonLoading={loadComparison && reference?.now !== now} />
        : <p className="finance-empty">{fr ? "Aucune série journalière disponible pour cette période." : "لا تتوفر بيانات يومية لهذه الفترة."}</p>}
    </article>
    <aside className="finance-analysis" aria-labelledby="finance-analysis-title">
      <header>
        <h2 id="finance-analysis-title">{fr ? "Analyse de la période" : "تحليل الفترة"}</h2>
        <p>{period.label[lang]}</p>
      </header>
      <dl className="finance-insights">
        <div>
          <dt>{fr ? "Moyenne journalière" : "المعدل اليومي"}
            {elapsedDays > 0 && <small>{fr ? `Sur ${elapsedDays} jour${elapsedDays === 1 ? "" : "s"} calendaire${elapsedDays === 1 ? "" : "s"}` : `على مدى ${elapsedDays} يومًا تقويميًا`}</small>}
          </dt>
          <dd><bdi>{elapsedDays > 0 ? formatMAD(revenue.value / elapsedDays) : "—"}</bdi></dd>
        </div>
        <div>
          <dt>{fr ? "Meilleure journée" : "أفضل يوم"}{peakDay && <small>{peakDay}</small>}</dt>
          <dd><bdi>{peakDay ? formatMAD(peak) : "—"}</bdi></dd>
        </div>
        <div>
          <dt>{fr ? "Écart sur la période comparable" : "الفرق عن الفترة المقارنة"}</dt>
          <dd data-trend={difference == null ? undefined : trend(difference)}><bdi>{difference == null ? "—" : signedMAD(difference)}</bdi></dd>
        </div>
        <div>
          <dt>{fr ? "Période précédente" : "الفترة السابقة"}
            {referenceRange && <small>{referenceRange}</small>}
          </dt>
          <dd><bdi>{formatMAD(previousTotal)}</bdi></dd>
        </div>
      </dl>
      {onOpen && <button className="finance-open" type="button" onClick={onOpen}>
        {fr ? "Voir les finances" : "عرض المالية"}<ArrowUpRight className="pilot-dir" size={16} aria-hidden="true" />
      </button>}
    </aside>
  </section>;
}
