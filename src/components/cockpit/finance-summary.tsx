"use client";
import { useEffect, useState } from "react";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";

const cumulative = (data: number[]) => { let n=0; return data.map(x=>n+=x); };
export function FinanceSummary({snapshot,lang,onOpen}:{snapshot:DashboardSnapshot;lang:Locale;onOpen:()=>void}) {
  const fr=lang==="fr", revenue=snapshot.kpis.find(k=>k.id==="revenue");
  const [reference,setReference]=useState<number[]>();
  const [cursor,setCursor]=useState<number>();
  useEffect(()=>{
    if(snapshot.period.key!=="month") return;
    const controller=new AbortController();
    async function load(){
      const previous:DashboardSnapshot = snapshot.source==="demo" ? buildDemoSnapshot({}, "previous",new Date(snapshot.now)) :
        await fetch("/api/dashboard/cockpit?period=previous",{signal:controller.signal,cache:"no-store"}).then(r=>{if(!r.ok)throw Error();return r.json()});
      if(!controller.signal.aborted) setReference(previous.kpis.find(k=>k.id==="revenue")?.spark??undefined);
    }
    void load().catch(()=>{});return ()=>controller.abort();
  },[snapshot.now,snapshot.source,snapshot.period.key]);
  const current=cumulative(revenue?.spark??[]), prev=cumulative((reference??[]).slice(0,current.length));
  // Le dernier jour de M-1 est comparé à la même heure, selon l’agrégat de référence.
  if(prev.length && revenue?.prevTotal!=null)prev[prev.length-1]=revenue.prevTotal;
  const max=Math.max(1,...current,...prev), idx=Math.max(0,Math.min(cursor??current.length-1,current.length-1));
  const x=(i:number)=>16+(fr?i:current.length-1-i)*568/Math.max(1,current.length-1),y=(v:number)=>104-v/max*92;
  return <section className="finance-mini rb-panel"><header><div><p>{fr?"Finances":"المالية"}</p><h2>{fr?"Réservations TTC cumulées":"المبلغ التراكمي للحجوزات"}</h2></div>
    <button className="metric-link" onClick={onOpen}>{fr?"Voir les finances":"عرض المالية"}</button></header>
    {current.length>0 && <><small dir="ltr">{formatMAD(max)}</small><svg viewBox="0 0 600 116" tabIndex={0} role="slider" aria-valuemin={1} aria-valuemax={current.length} aria-valuenow={idx+1}
      aria-valuetext={(fr?"Jour ":"اليوم ")+(idx+1)+" · "+formatMAD(current[idx])} onKeyDown={e=>{
        if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
        e.preventDefault();setCursor(e.key==="Home"?0:e.key==="End"?current.length-1:Math.max(0,Math.min(current.length-1,idx+(e.key==="ArrowRight"?1:-1)*(fr?1:-1))));
      }} aria-label={fr?"Évolution cumulée":"التطور التراكمي"} onPointerMove={e=>{
      const rect=e.currentTarget.getBoundingClientRect();const pos=(e.clientX-rect.left)/rect.width;
      setCursor(Math.round((fr?pos:1-pos)*(current.length-1)));
    }} onPointerLeave={()=>setCursor(undefined)}>
    {[12,58,104].map(v=><path key={v} d={`M16 ${v}H584`} stroke="var(--ds-dashboard-line)"/>)}
    {[prev,current].map((line,j)=><polyline key={j} fill="none" stroke={j?"var(--ds-forest-700)":"var(--ds-neutral-500)"} strokeDasharray={j?undefined:"5 4"} strokeWidth="3" points={line.map((n,i)=>x(i)+","+y(n)).join(" ")}/>)}
    <path d={`M${x(current.length-1)} 8V104`} stroke="var(--ds-neutral-400)" strokeDasharray="2 3"/>
    <circle cx={x(idx)} cy={y(current[idx])} r="5" fill="var(--ds-forest-700)"/></svg>
    <p>{fr?"Jour":"اليوم"} {idx+1} · M : {formatMAD(current[idx])}{prev[idx]!=null && <> · M−1 : {formatMAD(prev[idx])}</>}</p></>}
  </section>;
}
