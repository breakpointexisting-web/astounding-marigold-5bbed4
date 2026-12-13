"use client";
import { useEffect,useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { forecastSummary, monthlyProjection, requiredUtilization, type ForecastMetricDay } from "@/lib/finance/forecast-math";

type Data={asOf:string;history:{from:string;through:string};actual:number|null;days:ForecastMetricDay[]};
type Goals={goals:{revenueHT:string|null;utilizationPct:string|null}[];current:{revenueHT:number|null;rentedDays:number|null;availableDays:number|null}|null};
const money=(n:number|null)=>n===null?"—":new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(n)+" MAD HT";
const pct=(n:number|null)=>n===null?"—":new Intl.NumberFormat("fr-FR",{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)+" %";

export function FinanceForecast({agencyId}:{agencyId:string}) {
  const {lang}=useI18n(), ar=lang==="ar", l=(fr:string,arabic:string)=>ar?arabic:fr;
  const [horizon,setHorizon]=useState<30|60|90>(30);
  const [data,setData]=useState<Data|null>(null);
  const [goals,setGoals]=useState<Goals|null>(null);
  const [error,setError]=useState(false);
  const [thresholds,setThresholds]=useState<{troughPct:string|null;peakPct:string|null}|null>(null);
  useEffect(()=>{
    const abort=new AbortController();
    const read=async(path:string,body:object)=>{
      const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:abort.signal});
      if(!r.ok)throw Error();return r.json();
    };
    const month=dateDuJourMaroc().slice(0,7)+"-01";
    Promise.all([
      read("/api/finance/forecast",{agencyId,days:horizon}),
      read("/api/finance/goals",{action:"read",agencyId,month}),
      read("/api/finance/config",{action:"read",agencyId}),
    ]).then(([forecast,goal,config])=>{if(!abort.signal.aborted){setData(forecast);setGoals(goal);setThresholds(config.thresholds);setError(false);}})
      .catch(()=>{if(!abort.signal.aborted){setError(true);setData(null);}});
    return ()=>abort.abort();
  },[agencyId,horizon]);
  const summary=data?forecastSummary(data.days):null;
  const goal=goals?.goals[0], month=data?.asOf.slice(0,7)??"";
  const projection=data && goals?.current ? monthlyProjection(goals.current.revenueHT,data.days,month):null;
  const required=data && goals?.current ? requiredUtilization(goals.current.rentedDays,goals.current.availableDays,
    goal?.utilizationPct?Number(goal.utilizationPct):null,data.days.filter(d=>d.day.startsWith(month))):null;
  const max=Math.max(1,...(data?.days.map(d=>d.available)??[]));
  const trough=thresholds?.troughPct==null?null:Number(thresholds.troughPct);
  const peak=thresholds?.peakPct==null?null:Number(thresholds.peakPct);
  return <section className="space-y-3 rounded-lg border p-3" aria-labelledby="forecast-title">
    <h2 id="forecast-title" className="text-lg font-semibold">{l("Prévisions","التوقعات")}</h2>
    <div role="group" aria-label={l("Horizon de prévision","مدة التوقع")} className="flex flex-wrap gap-2">
      {([30,60,90] as const).map(d=><Button key={d} type="button" variant={horizon===d?"brand":"outline"}
        aria-pressed={horizon===d} onClick={()=>{setData(null);setHorizon(d);}}>{d} {l("jours","يوماً")}</Button>)}
    </div>
    {error && <p role="alert">{l("Prévisions indisponibles.","التوقعات غير متاحة.")}</p>}
    {!data&&!error && <p role="status">{l("Chargement…","جار التحميل…")}</p>}
    {data && <>
      <p className="text-sm">{l("Réalisé du mois précédent","المحقق في الشهر السابق")} : <bdi>{money(data.actual)}</bdi> · <bdi>{data.history.from} → {data.history.through}</bdi></p>
      <dl className="grid gap-2 sm:grid-cols-3">
        <div className="rounded border p-2"><dt>{l("Réservé à venir","الحجوزات المؤكدة")}</dt><dd><bdi>{money(summary?.reservedHT??null)}</bdi></dd></div>
        <div className="rounded border p-2"><dt>{l("Locations en cours à servir","الإيجارات الجارية المتبقية")}</dt><dd><bdi>{money(summary?.activeHT??null)}</bdi></dd></div>
        <div className="rounded border p-2"><dt>{l("Estimation additionnelle","التقدير الإضافي")}</dt><dd><bdi>{money(summary?.estimateHT??null)}</bdi></dd></div>
      </dl>
      <p className="text-sm">{l("Estimation : revenu HT du dernier mois civil terminé ÷ jours disponibles, appliqué aux véhicules libres de chaque jour. Les réservations confirmées et locations en cours ne sont pas comptées deux fois. Une donnée historique manquante rend l’estimation indisponible.","التقدير: إيراد الشهر المنتهي دون ضريبة مقسوماً على الأيام المتاحة، ويطبق على المركبات الحرة يومياً. البيانات الناقصة تجعل التقدير غير متاح.")}</p>
      <p className="text-sm">{l("Réservé représente des locations confirmées, pas des échéances de paiement. Les dates d’encaissement ne sont pas disponibles ici.","الحجوزات المؤكدة ليست مواعيد دفع. مواعيد التحصيل غير متاحة هنا.")}</p>
      <p className="text-sm">{l("Disponibilités calculées à partir des périodes de flotte et des immobilisations enregistrées : les périodes ou arrêts non saisis ne sont pas détectés.","التوفر محسوب من فترات الأسطول والتوقفات المسجلة؛ الفترات والتوقفات غير المسجلة لا تظهر.")}</p>
      {data.days.some(d=>d.ambiguous) && <p role="alert">{l("Certaines réservations traversent un transfert d’agence : leurs montants et les estimations concernées sont indisponibles jusqu’à leur rapprochement.","تعبر بعض الحجوزات نقل المركبة بين الوكالات؛ مبالغها والتقديرات المتأثرة غير متاحة حتى تسويتها.")}</p>}
      {goal?.revenueHT && <p role="status" className="rounded border p-2 text-sm">{l("Projection du mois","توقع الشهر")} : <bdi>{money(projection)}</bdi>
        {projection!==null && projection<Number(goal.revenueHT) ? l(" · Sous l’objectif"," · أقل من الهدف") : ""}
        <small className="block">{l("Réalisé à maintenant + engagements et estimation à partir de demain ; le reste d’aujourd’hui est exclu.","المحقق حتى الآن مع الالتزامات والتقدير ابتداء من الغد؛ بقية اليوم غير مشمولة.")}</small>
      </p>}
      {goal?.utilizationPct && <p className="text-sm">{l("Utilisation nécessaire","الاستخدام المطلوب")} : {required ?
        l(required.perDay.toFixed(1)+" jours loués par jour restant",required.perDay.toFixed(1)+" أيام إيجار يومياً") : "—"}</p>}
      <div className="overflow-x-auto" role="region" aria-label={l("Graphique d’occupation prévue","رسم الإشغال المتوقع")} tabIndex={0}>
        <div aria-hidden="true" className="flex h-24 min-w-[36rem] items-end gap-px border-b">
          {data.days.map(d=><div key={d.day} className="flex flex-1 items-end bg-muted" style={{height:(d.available/max*100)+"%"}}>
            <div className="w-full bg-primary" style={{height:(d.available?d.occupied/d.available*100:0)+"%"}}/>
          </div>)}
        </div>
      </div>
      <p className="text-xs">{l("Barre : véhicules occupés / disponibles. Les journées sans capacité restent indéterminées.","الأعمدة: المركبات المشغولة من المتاحة. الأيام بلا سعة غير محددة.")}</p>
      <details><summary>{l("Tableau quotidien et réservations en attente","الجدول اليومي والحجوزات المعلقة")}</summary>
        <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={l("Tableau des prévisions","جدول التوقعات")}>
          <table className="w-full min-w-[40rem] text-sm"><thead><tr>{[l("Jour","اليوم"),l("Confirmé HT","مؤكد"),l("En cours HT","جاري"),l("Estimation HT","تقدير"),l("Occupés / disponibles","مشغول / متاح"),l("En attente","معلق"),l("Repère","مؤشر")].map(h=><th className="p-2 text-start" key={h}>{h}</th>)}</tr></thead>
          <tbody>{data.days.map(d=>{
            const utilization=d.available?d.occupied/d.available*100:null;
            const signal=utilization===null? "—" : trough!==null && utilization<trough?l("↓ Creux","↓ هدوء"):peak!==null && utilization>=peak?l("↑ Pic","↑ ذروة"):"—";
            return <tr className="border-t" key={d.day}><th scope="row" className="p-2 text-start"><bdi>{d.day}</bdi></th>
              <td className="p-2"><bdi>{money(d.confirmedHT)}</bdi></td><td className="p-2"><bdi>{money(d.activeHT)}</bdi></td>
              <td className="p-2"><bdi>{money(d.estimateHT)}</bdi></td><td className="p-2"><bdi>{d.occupied} / {d.available} · {pct(utilization)}</bdi></td>
              <td className="p-2"><bdi>{d.pending}</bdi></td><td className="p-2">{signal}</td></tr>;
          })}</tbody></table>
        </div></details>
    </>}
  </section>;
}
