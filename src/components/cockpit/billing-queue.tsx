"use client";
import {useEffect,useState} from "react";
import {Sheet,SheetContent,SheetDescription,SheetTitle} from "@/components/ui/sheet";
import {formatMAD} from "@/lib/cockpit/dashboard-cockpit";
import { demoBillingQueue } from "@/lib/cockpit/demo-billing";
import type {Locale} from "@/lib/cockpit/dashboard-types";

type Row={id:string;reference:string;balance:number};
type Reservation={id:string;reference:string;totalTTC:number;paidAmount:number;status:string;paymentStatus:string};
export function BillingQueue({lang,demo,onClose,onOpen}:{lang:Locale;demo:boolean;onClose:()=>void;onOpen:(id:string)=>void}){
  const [rows,setRows]=useState<Row[]|null|undefined>(demo?demoBillingQueue:undefined);
  useEffect(()=>{
    if(demo)return;
    const c=new AbortController();
    async function read<T,>(url:string):Promise<T>{const r=await fetch(url,{cache:"no-store",signal:c.signal});if(!r.ok)throw Error();return r.json();}
    Promise.all([read<Reservation[]>("/api/reservations"),read<{reservationId?:string;status:string}[]>("/api/invoices")]).then(([reservations,invoices])=>{
      const issued=new Set(invoices.filter(i=>i.status!=="cancelled").map(i=>i.reservationId));
      setRows(reservations.filter(r=>!issued.has(r.id)&&r.status!=="cancelled"&&r.paymentStatus!=="paid"&&r.totalTTC>r.paidAmount)
        .map(r=>({id:r.id,reference:r.reference,balance:r.totalTTC-r.paidAmount})));
    }).catch(()=>{if(!c.signal.aborted)setRows(null)});return ()=>c.abort();
  },[demo]);
  const fr=lang==="fr";
  return <Sheet open onOpenChange={open=>{if(!open)onClose()}}><SheetContent side={fr?"right":"left"} className="p-6 overflow-y-auto">
    <SheetTitle>{fr?"Dossiers à facturer":"ملفات للفوترة"}</SheetTitle>
    <SheetDescription>{rows ? rows.length+" · "+formatMAD(rows.reduce((sum,r)=>sum+r.balance,0)) : rows===null?(fr?"Dossiers indisponibles":"الملفات غير متاحة"):(fr?"Chargement…":"جار التحميل…")}</SheetDescription>
    {rows?.map(r=><div key={r.id} className="flex items-center justify-between gap-3 border-b py-2">
      {demo?<bdi>{r.reference}</bdi>:<button className="metric-link" onClick={()=>onOpen(r.id)}>{r.reference}</button>}
      <bdi>{formatMAD(r.balance)}</bdi></div>)}
  </SheetContent></Sheet>;
}
