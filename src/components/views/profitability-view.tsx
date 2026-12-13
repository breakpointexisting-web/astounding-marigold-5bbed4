"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { FinanceForecast } from "./finance-forecast";
import { FinanceGoals } from "./finance-goals";
import { FinanceConfig } from "./finance-config";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

type Amount = number | null;
type Metrics = {
  revenueHT: Amount; revenueTTC: Amount; costHT: Amount; documentedCostHT: Amount; marginHT: Amount;
  marginPct: Amount; utilization: Amount; pricePerDayHT: Amount; pricePerDayTTC: Amount;
  rentedDays: Amount; availableDays: Amount;
};
type Vehicle = Metrics & { vehicleId: string; brand: string; model: string; plate: string; category: string; missing: string[]; hasEstimates: boolean; marginSignal: "loss" | "profitable" | null; lowUse: boolean };
type Agency = { id: string; name: string };
type Group = Metrics & { kind: "agency"|"category"|"model"; label: string };
type Anomaly = { id: string; reference: string; reason: string };
type Search = { items: Vehicle[]; groups: Group[]; anomalies: Anomaly[]; anomalyCount: number };
type Report = { summary: Metrics & {
  previous?: Metrics; cockpitBasisTTC: Amount;
  contributions?: Record<string, { label: string; vehicleId: string; delta: number }[]>;
}; results: Search };
type Filters = { agencyId: string; period: { from: string; through: string }; mode: "prorata" | "departure" | "cash" };
type Line = { id: string; sourceId: string; label: string; source: string; day: string; ht: Amount; ttc: Amount };
type Detail = Vehicle & { lines: Line[]; monthly?: { month: string; data: Metrics | null }[] };

async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { cache: "no-store", signal, ...(body && {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }) });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

const missingLabels: Record<string, [string,string]> = {
  insurance:["Assurance","التأمين"], vignette:["Vignette","الضريبة السنوية"], inspection:["Visite technique","الفحص التقني"],
  financing:["Financement","التمويل"], maintenance:["Maintenance","الصيانة"], claim:["Sinistres","الحوادث"],
  infraction:["Infractions","المخالفات"], other:["Autres charges","تكاليف أخرى"], tax:["TVA non ventilée","الضريبة غير مفصلة"],
  revenue_source:["Dates, agence ou encaissement introuvable","تاريخ أو وكالة أو دفعة غير موثقة"],
  source_cost:["Montant de la pièce source","مبلغ المستند المصدر"],
};

function periodPreset(key: string) {
  const today = dateDuJourMaroc();
  const [y,m] = today.split("-").map(Number);
  const iso = (date: number) => new Date(date).toISOString().slice(0,10);
  const month = `${today.slice(0,7)}-01`;
  if (key === "last") return { from:iso(Date.UTC(y,m-2,1)), through:iso(Date.UTC(y,m-1,0)) };
  if (key === "30") return { from:iso(Date.parse(today)-29*86400000), through:today };
  if (key === "quarter") return { from:iso(Date.UTC(y,Math.floor((m-1)/3)*3,1)), through:today };
  if (key === "year") return { from:`${y}-01-01`, through:today };
  return { from:month, through:today };
}

export function ProfitabilityView({ onReservation, canEdit = false }: { onReservation?: (id: string) => void; canEdit?: boolean }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const l = (fr: string, arabic: string) => ar ? arabic : fr;
  const createMoney = (value: Amount, basis: string) => value == null ? "—" :
    `${new Intl.NumberFormat(ar ? "ar-MA" : "fr-FR", { maximumFractionDigits:0 }).format(value)} MAD ${basis}`;
  const number = (value: Amount, unit: string) => value == null ? "—" :
    `${new Intl.NumberFormat(ar ? "ar-MA" : "fr-FR", { maximumFractionDigits:1, minimumFractionDigits:1 }).format(value)} ${unit}`;
  const [agencies, setAgencies] = useState<Agency[] | null>(null);
  const [blocked, setBlocked] = useState<"access" | "unavailable" | null>(null);
  const [agency, setAgency] = useState("");
  const [preset, setPreset] = useState("month");
  const [period, setPeriod] = useState(() => periodPreset("month"));
  const [mode, setMode] = useState<Filters["mode"]>("prorata");
  const [tax, setTax] = useState<"HT"|"TTC">("HT");
  const [filters, setFilters] = useState<Filters | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [reportError, setReportError] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [groupBy, setGroupBy] = useState<"vehicle"|Group["kind"]>("vehicle");
  const [monthly, setMonthly] = useState<Detail["monthly"]>();
  const [ascending, setAscending] = useState(false);
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [linePage, setLinePage] = useState(0);
  const [detailError, setDetailError] = useState(false);
  const [explanation, setExplanation] = useState("");

  useEffect(() => {
    const abort = new AbortController();
    request<{ items: Agency[] }>("/api/finance/agencies", undefined, abort.signal).then(data => {
      if (abort.signal.aborted) return;
      setAgencies(data.items);
      if (data.items.length) {
        setAgency(data.items[0].id);
        setFilters({ agencyId:data.items[0].id, period:periodPreset("month"), mode:"prorata" });
      } else {
        setBlocked("access");
      }
    }).catch((error: unknown) => {
      if (abort.signal.aborted) return;
      setBlocked(error instanceof Error && ["401", "403"].includes(error.message) ? "access" : "unavailable");
    });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    if (!filters) return;
    const abort = new AbortController();
    Promise.all([
      request<Report["summary"]>("/api/finance/summary",filters,abort.signal),
      request<Search>("/api/finance/vehicles/search",filters,abort.signal),
    ]).then(([summary,results]) => { if (!abort.signal.aborted) setReport({ summary, results }); })
      .catch(() => { if (!abort.signal.aborted) setReportError(true); });
    return () => abort.abort();
  }, [filters]);
  useEffect(() => {
    if (!filters || !selected) return;
    const abort = new AbortController();
    request<Detail>("/api/finance/vehicles/detail",{ ...filters, vehicleId:selected.vehicleId, page:linePage },abort.signal)
      .then(result => { if (!abort.signal.aborted) { setDetail(result); if (result.monthly) setMonthly(result.monthly); } })
      .catch(() => { if (!abort.signal.aborted) setDetailError(true); });
    return () => abort.abort();
  }, [filters,selected,linePage]);

  const categories = useMemo(() => [...new Set(report?.results.items.map(v => v.category))], [report]);
  const rows = useMemo(() => (report?.results.items ?? []).filter(v => (!category || v.category === category) &&
      `${v.brand} ${v.model} ${v.plate}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a,b) => a.marginHT == null ? (b.marginHT == null ? a.plate.localeCompare(b.plate) : 1) :
      b.marginHT == null ? -1 : ascending ? a.marginHT-b.marginHT : b.marginHT-a.marginHT),
    [report,category,search,ascending]);
  const apply = (ev: FormEvent) => {
    ev.preventDefault();
    setSelected(null); setExplanation(""); setCategory(""); setReport(null); setReportError(false);
    setFilters({ agencyId:agency, period, mode });
  };
  const modes = { prorata:l("Au prorata","حسب مدة الإيجار"), departure:l("Date de départ","تاريخ الانطلاق"), cash:l("Encaissé","المبالغ المحصلة") };
  const selectedRevenue = tax === "HT" ? "revenueHT" : "revenueTTC";
  const price = tax === "HT" ? "pricePerDayHT" : "pricePerDayTTC";
  const indicators = [
    {key:selectedRevenue,title:l("Revenu","الإيراد"),formula:l("Somme des locations reconnues selon le mode actif, hors cautions.","مجموع الإيجارات المحتسبة بالطريقة النشطة، دون الضمانات."),format:(v:Amount) => createMoney(v,tax)},
    {key:"costHT",title:l("Coûts","التكاليف"),formula:l("Somme des coûts attribués à la période. Un coût inconnu empêche le total.","مجموع التكاليف المنسوبة إلى الفترة. التكلفة المجهولة تمنع المجموع."),format:(v:Amount) => createMoney(v,"HT")},
    {key:"marginHT",title:l("Marge nette","الهامش الصافي"),formula:l("Revenu HT moins coûts imputés.","الإيراد دون ضريبة ناقص التكاليف."),format:(v:Amount) => createMoney(v,"HT")},
    {key:"marginPct",title:l("Marge %","نسبة الهامش"),formula:l("Marge nette divisée par revenu HT.","الهامش الصافي مقسوماً على الإيراد دون ضريبة."),format:(v:Amount) => number(v,"%")},
    {key:"utilization",title:l("Utilisation","الاستخدام"),formula:l("Jours loués divisés par jours disponibles.","أيام الإيجار مقسومة على الأيام المتاحة."),format:(v:Amount) => number(v,"%")},
    {key:price,title:l("Prix moyen / jour","متوسط السعر اليومي"),formula:l("Revenu divisé par les jours loués.","الإيراد مقسوماً على أيام الإيجار."),format:(v:Amount) => createMoney(v,tax)},
  ] as const;
  const explained = indicators.find(k => k.key === explanation);
  const field = "min-h-10 min-w-0 rounded-md border bg-background px-2";
  return <section className="mx-auto max-w-7xl space-y-5 p-3 sm:p-6" aria-labelledby="profitability-title">
    <header><p className="text-sm text-muted-foreground">{l("Finance","المالية")}</p>
      <h1 id="profitability-title" className="text-2xl font-semibold">{l("Rentabilité","الربحية")}</h1>
      {filters && <p className="mt-1 text-sm">{modes[filters.mode]} · <bdi>{filters.period.from} — {filters.period.through}</bdi></p>}
    </header>
    {blocked ? <p role="alert">{blocked === "access"
      ? l("Ce compte n’a pas accès à une agence dans Rentabilité.", "هذا الحساب لا يملك صلاحية الوصول إلى وكالة في قسم الربحية.")
      : l("Le module Rentabilité est indisponible. Vérifiez sa configuration ou réessayez plus tard.", "قسم الربحية غير متاح. تحقق من إعداده أو أعد المحاولة لاحقاً.")}</p> :
      !agencies ? <Skeleton aria-label={l("Chargement","جار التحميل")} className="h-24 w-full" /> :
      <form onSubmit={apply} className="grid min-w-0 grid-cols-2 gap-2 rounded-lg border p-3 md:grid-cols-4">
        <label className="grid min-w-0 gap-1 text-sm">{l("Agence","الوكالة")}<select className={field} value={agency} onChange={e=>setAgency(e.target.value)}>{agencies.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="grid gap-1 text-sm">{l("Période","الفترة")}<select className={field} value={preset} onChange={e=>{setPreset(e.target.value); if(e.target.value!=="custom")setPeriod(periodPreset(e.target.value));}}>
          {Object.entries({month:l("Mois en cours","الشهر الحالي"),last:l("Mois précédent","الشهر السابق"),"30":l("30 derniers jours","آخر 30 يوماً"),quarter:l("Trimestre en cours","الربع الحالي"),year:l("Année en cours","السنة الحالية"),custom:l("Personnalisée","مخصصة")}).map(([v,t])=><option key={v} value={v}>{t}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">{l("Mode de revenu","طريقة الإيراد")}<select className={field} value={mode} onChange={e=>setMode(e.target.value as Filters["mode"])}>{Object.entries(modes).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
        <label className="grid gap-1 text-sm">{l("Affichage","العرض")}<select className={field} value={tax} onChange={e=>setTax(e.target.value as typeof tax)}><option>HT</option><option>TTC</option></select></label>
        {preset === "custom" && <>
          <label className="grid min-w-0 gap-1 text-sm">{l("Du","من")}<Input type="date" required value={period.from} max={period.through} onChange={e=>setPeriod({...period,from:e.target.value})}/></label>
          <label className="grid min-w-0 gap-1 text-sm">{l("Au","إلى")}<Input type="date" required value={period.through} min={period.from} max={dateDuJourMaroc()} onChange={e=>setPeriod({...period,through:e.target.value})}/></label>
        </>}
        <Button type="submit" disabled={!agency}>{l("Appliquer","تطبيق")}</Button>
      </form>}
    {reportError ? <p role="alert">{l("Calcul indisponible. Vérifiez les dates et réessayez.","الحساب غير متاح. تحقق من التواريخ وحاول مجدداً.")}</p> :
      filters && !report ? <Skeleton aria-label={l("Chargement","جار التحميل")} className="h-40 w-full"/> : null}
    {report && <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">{indicators.map(k=><button key={k.key} type="button" title={k.formula}
        onClick={()=>setExplanation(k.key)} className="min-w-0 rounded-lg border p-3 text-start hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
        <span className="block text-sm">{k.title}</span><bdi className="block break-words text-lg font-semibold">{k.format(report.summary[k.key])}</bdi>
        <span className="text-xs text-muted-foreground">{l("Précédent : ","السابق: ")}{k.format(report.summary.previous?.[k.key] ?? null)}</span>
      </button>)}</div>
      {explained && <aside className="rounded-lg border p-3" aria-live="polite">
        <p>{explained.formula}</p>
        <p className="mt-2 font-medium">{l("Principales variations par véhicule","أهم الفروقات حسب المركبة")}</p>
        {(report.summary.contributions?.[explained.key] ?? []).length ?
          <ul className="mt-1 text-sm">{report.summary.contributions?.[explained.key].map(item =>
            <li key={item.vehicleId}><bdi>{item.label}</bdi> · <bdi>{item.delta>0 ? "+" : ""}{explained.format(item.delta)}</bdi></li>)}</ul> :
          <p className="text-sm">{l("Aucun écart chiffrable.","لا يوجد فرق قابل للحساب.")}</p>}
      </aside>}
      <details className="rounded-lg border p-3 text-sm">
        <summary>{l("Rapprochement avec le CA du cockpit","مقارنة رقم المعاملات بلوحة القيادة")}</summary>
        <p>{l("Recalcul avec les statuts du cockpit sur l’agence sélectionnée : ","إعادة الحساب بحالات لوحة القيادة للوكالة المختارة: ")}{createMoney(report.summary.cockpitBasisTTC,"TTC")}</p>
        <p>{l("Le cockpit utilise le départ prévu et inclut les confirmées. Le réalisé Finance exige une remise des clés et suit le mode sélectionné. Le cockpit actuel peut inclure plusieurs agences.","تعتمد لوحة القيادة على تاريخ الانطلاق المتوقع وتشمل الحجوزات المؤكدة. يتطلب الإيراد الفعلي تسليم المفاتيح والطريقة المختارة.")}</p>
      </details>
      {report.results.anomalyCount > 0 && <details className="rounded-lg border p-3 text-sm">
        <summary>{l("Anomalies du réalisé","حالات تحتاج مراجعة")} ({report.results.anomalyCount})</summary>
        <ul>{report.results.anomalies.map(a=><li key={a.id}><bdi>{a.reference}</bdi> · {a.reason==="stale_confirmed" ?
          l("À démarrer ou à annuler","للبدء أو الإلغاء") : a.reason==="missing_dates" ?
          l("Dates réelles manquantes","تواريخ فعلية مفقودة") : l("Période ou rattachement à vérifier","تحقق من الفترة أو الوكالة")}</li>)}</ul>
      </details>}
      <div className="flex min-w-0 flex-wrap gap-2">
        <select className={field} value={groupBy} onChange={e=>setGroupBy(e.target.value as typeof groupBy)} aria-label={l("Regrouper","تجميع")}>
          <option value="vehicle">{l("Par véhicule","حسب المركبة")}</option><option value="category">{l("Par catégorie","حسب الفئة")}</option>
          <option value="model">{l("Par modèle","حسب الموديل")}</option><option value="agency">{l("Par agence","حسب الوكالة")}</option>
        </select>
        {groupBy === "vehicle" && <><Input className="w-full max-w-xs" value={search} onChange={e=>setSearch(e.target.value)} placeholder={l("Modèle ou immatriculation","الموديل أو لوحة التسجيل")} aria-label={l("Rechercher un véhicule","البحث عن مركبة")} />
        <select className={field} value={category} onChange={e=>setCategory(e.target.value)} aria-label={l("Catégorie","الفئة")}><option value="">{l("Toutes les catégories","كل الفئات")}</option>{categories.map(c=><option key={c}>{c}</option>)}</select></>}
      </div>
      {groupBy !== "vehicle" ? (
        <div className="overflow-x-auto rounded-lg border" tabIndex={0} role="region" aria-label={l("Totaux regroupés","مجاميع الفئات")}>
          <table className="w-full min-w-[38rem] text-sm"><thead><tr><th className="p-2 text-start">{l("Groupe","المجموعة")}</th>
            {indicators.map(k=><th key={k.key} scope="col" className="p-2 text-start">{k.title}</th>)}</tr></thead>
          <tbody>{report.results.groups.filter(g=>g.kind===groupBy).map(g=><tr key={g.label} className="border-t">
            <th scope="row" className="p-2 text-start">{g.kind==="agency" ? agencies?.find(a=>a.id===g.label)?.name ?? g.label : g.label}</th>
            {indicators.map(k=><td className="p-2" key={k.key}><bdi>{k.format(g[k.key])}</bdi></td>)}
          </tr>)}</tbody></table>
        </div>
      ) : !rows.length ? <p role="status">{l("Aucun véhicule sur cette période.","لا توجد مركبات في هذه الفترة.")}</p> :
      <div className="overflow-x-auto rounded-lg border" tabIndex={0} role="region" aria-label={l("Résultats par véhicule","النتائج حسب المركبة")}>
      <table className="w-full min-w-[49rem] text-start text-sm"><thead className="bg-muted"><tr>
        {[l("Véhicule","المركبة"),l("Revenu","الإيراد"),l("Coûts HT","التكاليف"),l("Marge HT","الهامش"),l("Marge %","نسبة الهامش"),l("Jours loués","أيام الإيجار"),l("Utilisation","الاستخدام"),l("Prix moyen / jour","متوسط السعر اليومي")].map((h,i)=>
          <th key={h} scope="col" className="px-3 py-2 text-start" aria-sort={i===3 ? ascending ? "ascending" : "descending":undefined}>{i===3?<button onClick={()=>setAscending(!ascending)}>{h} {ascending?"↑":"↓"}</button>:h}</th>)}</tr></thead>
      <tbody>{rows.map(v=><tr key={v.vehicleId} className="border-t">
        <th scope="row" className="p-3 text-start"><button className="underline underline-offset-2" onClick={()=>{setLinePage(0);setMonthly(undefined);setDetail(null);setDetailError(false);setSelected(v);}}>{v.brand} {v.model}</button>
        <bdi className="block text-xs">{v.plate}</bdi>
        {!!v.missing.length && <details className="mt-1 text-xs"><summary>{l("Données incomplètes","بيانات غير مكتملة")}</summary><ul>{v.missing.map(k=><li key={k}>{missingLabels[k]?.[ar?1:0] ?? k}</li>)}</ul></details>}
        {v.marginSignal && <span className="block text-xs">{v.marginSignal==="loss" ? l("↓ Déficitaire","↓ خاسرة") : l("↑ Rentable","↑ مربحة")}</span>}
        {v.lowUse && <span className="block text-xs">{l("↓ Sous-utilisé","↓ استخدام منخفض")}</span>}
        {v.hasEstimates && <span className="block text-xs">{l("Inclut une estimation","يتضمن تقديراً")}</span>}</th>
        {[createMoney(v[selectedRevenue],tax),createMoney(v.costHT,"HT"),createMoney(v.marginHT,"HT"),number(v.marginPct,"%"),number(v.rentedDays,l("j","يوم")),number(v.utilization,"%"),createMoney(v[price],tax)].map((x,i)=><td key={i} className="px-3 py-2"><bdi>{x}</bdi></td>)}
      </tr>)}</tbody></table></div>}
    </>}
    {filters && <FinanceForecast key={`forecast-${filters.agencyId}`} agencyId={filters.agencyId}/>}
    {filters && <FinanceGoals key={`goals-${filters.agencyId}`} agencyId={filters.agencyId} canEdit={canEdit}/>}
    {filters && <FinanceConfig key={`config-${filters.agencyId}`} agencyId={filters.agencyId} canEdit={canEdit} onSaved={()=>{
      setReport(null);setFilters({...filters});
    }}/>}
    <Sheet open={selected !== null} onOpenChange={open=>{if(!open)setSelected(null);}}>
      <SheetContent side={ar?"left":"right"} className="w-full overflow-auto sm:max-w-xl" dir={ar?"rtl":"ltr"}>
        <SheetHeader><SheetTitle>{selected?.brand} {selected?.model}</SheetTitle><SheetDescription>{l("Détail des écritures de la période","تفاصيل قيود الفترة")}</SheetDescription></SheetHeader>
        <div className="space-y-3 px-4">
        {detailError ? <p role="alert">{l("Détail indisponible","التفاصيل غير متاحة")}</p> : !detail ? <Skeleton className="h-32"/> :
          <><p>{l("Coûts documentés : ","التكاليف الموثقة: ")}{createMoney(detail.documentedCostHT,"HT")}</p>
          {monthly && <details className="rounded border p-2">
            <summary>{l("Historique sur 12 mois","سجل 12 شهراً")}</summary>
            <table className="w-full text-sm"><thead><tr><th className="text-start">{l("Mois","الشهر")}</th><th>{l("Revenu","الإيراد")} {tax}</th><th>{l("Coûts HT","التكاليف")}</th></tr></thead>
            <tbody>{[...monthly].sort((a,b)=>b.month.localeCompare(a.month)).map(m=><tr className="border-t" key={m.month}><th scope="row" className="text-start"><bdi>{m.month.slice(0,7)}</bdi></th><td className="text-center"><bdi>{createMoney(m.data?.[selectedRevenue]??null,tax)}</bdi></td><td className="text-center"><bdi>{createMoney(m.data?.costHT??null,"HT")}</bdi></td></tr>)}</tbody></table>
          </details>}
          <table className="w-full text-sm"><thead><tr><th className="text-start">{l("Pièce source","المستند المصدر")}</th><th className="text-end">HT</th></tr></thead>
          <tbody>{detail.lines.slice(0,30).map(line=><tr key={`${line.source}:${line.id}`} className="border-t"><td className="py-2">{line.source === "reservation" && onReservation ? <button className="underline" onClick={()=>onReservation(line.sourceId)}>{line.label}</button> : line.label}<small className="block">{line.day}</small></td><td className="text-end"><bdi>{createMoney(line.ht,"HT")}</bdi></td></tr>)}</tbody></table>
          {!detail.lines.length && <p>{l("Aucune écriture sur cette période.","لا توجد قيود في هذه الفترة.")}</p>}
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!linePage} onClick={()=>{setDetail(null);setLinePage(linePage-1);}}>{l("Précédent","السابق")}</Button>
          <Button variant="outline" disabled={detail.lines.length<31} onClick={()=>{setDetail(null);setLinePage(linePage+1);}}>{l("Suivant","التالي")}</Button></div></>}
        </div>
      </SheetContent>
    </Sheet>
  </section>;
}
