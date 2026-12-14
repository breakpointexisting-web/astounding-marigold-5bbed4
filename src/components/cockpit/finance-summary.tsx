"use client";

import { DailyRevenue } from "./daily-revenue";
import { useEffect, useState } from "react";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { comparableRevenue, cumulativeRevenue } from "@/lib/cockpit/finance-series";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";

const WIDTH = 640, HEIGHT = 160, START = 5, END = 635, TOP = 8, BOTTOM = 148;

export function FinanceSummary({ snapshot, lang, onOpen }: { snapshot: DashboardSnapshot; lang: Locale; onOpen: () => void }) {
  const fr = lang === "fr";
  const [daily, setDaily] = useState(false);
  const periodName = snapshot.period.label[lang];
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue");
  const requestKey = `${snapshot.source}:${snapshot.now}:${snapshot.period.key}`;
  const [reference, setReference] = useState<{ key: string; days?: number[] }>();
  const [cursor, setCursor] = useState<number>();

  useEffect(() => {
    if (snapshot.period.key !== "month" || revenue?.prevSpark?.length || snapshot.source === "demo") return;
    const controller = new AbortController();
    async function load() {
      const previous: DashboardSnapshot = await fetch("/api/dashboard/cockpit?period=previous", { signal: controller.signal, cache: "no-store" })
        .then(response => { if (!response.ok) throw new Error(); return response.json(); });
      if (!controller.signal.aborted) setReference({ key: requestKey, days: previous.kpis.find(kpi => kpi.id === "revenue")?.spark ?? undefined });
    }
    void load().catch(() => { if (!controller.signal.aborted) setReference({ key: requestKey }); });
    return () => controller.abort();
  }, [requestKey, revenue?.prevSpark?.length, snapshot.source, snapshot.period.key]);

  const current = cumulativeRevenue(revenue?.spark ?? []);
  const previousDays = revenue?.prevSpark?.length ? revenue.prevSpark : reference?.key === requestKey ? reference.days : undefined;
  const previous = comparableRevenue(previousDays ?? [], current.length, revenue?.prevTotal);
  const max = Math.max(1, ...current, ...previous);
  const index = Math.max(0, Math.min(cursor ?? current.length - 1, current.length - 1));
  const x = (i: number) => {
    const ltr = START + i * (END - START) / Math.max(1, current.length - 1);
    return fr ? ltr : WIDTH - ltr;
  };
  const y = (value: number) => BOTTOM - value / max * (BOTTOM - TOP);
  // Chaque courbe passe par les valeurs journalières, sans dépasser les valeurs voisines.
  const curve = (values: number[]) => values.map((value, i) => {
    if (i === 0) return `M ${x(i)} ${y(value)}`;
    const middle = (x(i - 1) + x(i)) / 2;
    return `C ${middle} ${y(values[i - 1])} ${middle} ${y(value)} ${x(i)} ${y(value)}`;
  }).join(" ");
  const dateTicks = Array.from(new Set(Array.from({ length: Math.min(5, current.length) }, (_, i) =>
    Math.round(i * (current.length - 1) / Math.max(1, Math.min(5, current.length) - 1)))));
  const startDay = jourCivilMaroc(new Date(snapshot.period.from));
  const dateLabel = (i: number) => new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", {
    day: "numeric", month: "short", timeZone: "UTC", numberingSystem: "latn",
  }).format(new Date(`${cleJour(ajouterJours(startDay, i))}T12:00:00Z`));
  const ariaValue = current.length ? `${dateLabel(index)} · ${periodName} : ${formatMAD(current[index])}${previous[index] != null ? ` · ${fr ? "Période précédente" : "الفترة السابقة"} : ${formatMAD(previous[index])}` : ""}` : "";

  return <section className="desk-finance-summary finance-mini rb-panel" aria-labelledby="finance-mini-title">
    <header>
      <div><h2 id="finance-mini-title">{fr ? "Réservations TTC" : "الحجوزات شاملة الضريبة"}</h2>
        <small>{fr ? "Par date de départ · hors encaissements" : "حسب تاريخ المغادرة · باستثناء التحصيل"}</small></div>
      {current.length > 0 && <div className="desk-switch" role="group" aria-label={fr ? "Affichage des montants" : "عرض المبالغ"}>
        <button type="button" aria-pressed={!daily} onClick={() => setDaily(false)}>{fr ? "Cumul" : "تراكمي"}</button>
        <button type="button" aria-pressed={daily} onClick={() => setDaily(true)}>{fr ? "Par jour" : "يومي"}</button>
      </div>}
      <button className="metric-link" type="button" onClick={onOpen}>{fr ? "Voir les finances" : "عرض المالية"}</button>
    </header>
    {daily && revenue?.spark ? <DailyRevenue values={revenue.spark} start={snapshot.period.from} lang={lang} /> : current.length ? <>
      <div className="finance-legend" role="group" aria-label={fr ? "Légende du graphique" : "مفتاح الرسم البياني"}>
        <span><i data-series="current" />{periodName}</span>
        {previous.length > 0 && <span><i data-series="previous" />{snapshot.period.key === "month" ? (fr ? "Mois précédent à date" : "الشهر السابق حتى اليوم") : (fr ? "Période précédente" : "الفترة السابقة")}</span>}
        {!previous.length && <small>{snapshot.period.key === "month" && snapshot.source !== "demo" && !previousDays && reference?.key !== requestKey
          ? (fr ? "Chargement de la comparaison…" : "جار تحميل المقارنة…")
          : (fr ? "Courbe précédente indisponible" : "منحنى الشهر السابق غير متاح")}</small>}
        {!previous.length && revenue?.prevTotal != null && <small>{fr ? "Période précédente" : "الفترة السابقة"} : <bdi>{formatMAD(revenue.prevTotal)}</bdi></small>}
      </div>
      <div className="finance-plot">
        <div className="finance-y-axis" aria-hidden="true">
          {[1, 0.5, 0].map(fraction => <span key={fraction} dir="ltr">{formatMAD(Math.round(max * fraction))}</span>)}
        </div>
        <div className="finance-plot-area">
      <svg className="finance-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" tabIndex={0} role="slider"
        aria-valuemin={1} aria-valuemax={current.length} aria-valuenow={index + 1} aria-valuetext={ariaValue}
        aria-label={fr ? "Évolution cumulée par jour" : "التطور التراكمي حسب اليوم"}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          setCursor(event.key === "Home" ? 0 : event.key === "End" ? current.length - 1 : Math.max(0, Math.min(current.length - 1, index + (event.key === "ArrowRight" ? 1 : -1) * (fr ? 1 : -1))));
        }}
        onPointerMove={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          const position = (event.clientX - rect.left) / rect.width * WIDTH;
          const ltr = fr ? position : WIDTH - position;
          setCursor(Math.max(0, Math.min(current.length - 1, Math.round((ltr - START) / (END - START) * (current.length - 1)))));
        }} onPointerLeave={() => setCursor(undefined)}>
        {dateTicks.map(i => <line key={i} x1={x(i)} x2={x(i)} y1={TOP} y2={BOTTOM} className="finance-grid" />)}
        {previous.length > 0 && <path className="finance-line-previous" d={curve(previous)} />}
        <path className="finance-line-current" d={curve(current)} />
        {previous.length === 1 && <circle cx={x(0)} cy={y(previous[0])} r="3" className="finance-dot-previous" />}
        <line x1={x(current.length - 1)} x2={x(current.length - 1)} y1={TOP} y2={BOTTOM} className="finance-today" />
        {cursor != null && <line x1={x(index)} x2={x(index)} y1={TOP} y2={BOTTOM} className="finance-cursor" />}
        {previous[index] != null && <circle cx={x(index)} cy={y(previous[index])} r="3" className="finance-dot-previous" />}
        <circle cx={x(index)} cy={y(current[index])} r="4" className="finance-dot" />
      </svg>
          {cursor != null && <div className="finance-tooltip" aria-hidden="true" style={{ left: `${Math.max(14, Math.min(86, x(index) / WIDTH * 100))}%`, top: `${Math.max(30, Math.min(85, y(current[index]) / HEIGHT * 100))}%` }}>
            <span>{dateLabel(index)}</span><strong dir="ltr">{formatMAD(current[index])}</strong>
          </div>}
          <div className="finance-x-axis" aria-hidden="true">{dateTicks.map(i => <span key={i} style={{ left: `${x(i) / WIDTH * 100}%`, transform: x(i) < 10 ? "none" : x(i) > WIDTH - 10 ? "translateX(-100%)" : "translateX(-50%)" }}>{dateLabel(i)}</span>)}</div>
        </div>
      </div>
      <div className="finance-reading" role="status">
        <strong>{dateLabel(index)}</strong>
        <dl>
          <div><dt>{periodName}</dt><dd><bdi>{formatMAD(current[index])}</bdi></dd></div>
          {previous[index] != null && <div><dt>{snapshot.period.key === "month" ? (fr ? "Mois précédent à date" : "الشهر السابق حتى اليوم") : (fr ? "Période précédente" : "الفترة السابقة")}</dt><dd><bdi>{formatMAD(previous[index])}</bdi></dd></div>}
        </dl>
      </div>
    </> : <p className="finance-empty">{fr ? "Évolution indisponible pour cette période." : "التطور غير متاح لهذه الفترة."}</p>}
  </section>;
}
