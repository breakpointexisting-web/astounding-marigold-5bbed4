"use client";
import { useEffect,useState } from "react";
import type {AvailabilityDates,AvailabilityResult} from "@/lib/rental-availability";
import type {Locale} from "@/lib/cockpit/dashboard-types";
import { ArrowRight, CalendarDays } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {Input} from "@/components/ui/input";

export function DateAvailability({today,lang,onApply}:{today:string;lang:Locale;onApply:(dates:AvailabilityDates)=>void}){
  const [day,setDay]=useState(today);
  const [result,setResult]=useState<{day:string;count:number|null}>();
  const fr=lang==="fr";
  useEffect(()=>{
    if(!day||day<today)return;
    const c=new AbortController();
    fetch("/api/calendar/availability?"+new URLSearchParams({from:day,to:day}),{signal:c.signal,cache:"no-store"})
      .then(r=>{if(!r.ok)throw Error();return r.json() as Promise<AvailabilityResult>})
      .then(data=>setResult({day,count:data.available.length})).catch(()=>{if(!c.signal.aborted)setResult({day,count:null})});
    return ()=>c.abort();
  },[day,today]);
  return <Popover>
    <PopoverTrigger className="pilot-check">
      <CalendarDays size={15} aria-hidden="true" />
      {fr ? "Vérifier une date" : "التحقق من تاريخ"}
      <ArrowRight size={15} className="pilot-dir" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverContent className="pilot-date-popover" dir={fr ? "ltr" : "rtl"} align="start">
      <div className="date-availability">
        <label>{fr?"Libres le":"متاحة بتاريخ"} <Input type="date" lang={fr ? "fr-MA" : "ar-MA-u-nu-latn"} min={today} value={day} onChange={e=>setDay(e.target.value)}/></label>
    <span role="status">{result?.day===day && result.count!=null ? result.count+(fr?" véhicules":" مركبة") : "—"}</span>
    <button className="metric-link" disabled={!day||day<today} onClick={()=>onApply({from:day,to:day})}>{fr?"Consulter le calendrier":"عرض التقويم"}</button>
      </div>
    </PopoverContent>
  </Popover>;
}
