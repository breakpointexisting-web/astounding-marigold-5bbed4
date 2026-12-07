"use client";
import { useEffect, useRef } from "react";
import { formatCount } from "@/lib/cockpit/dashboard-cockpit";

export function CountUp({value}:{value?:string}) {
  const el=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const target=el.current,match=value?.match(/^([\d\s]+)(.*)$/);
    if(!target || !match || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const n=Number(match[1].replace(/\s/g,"")), start=performance.now();
    let frame=0;
    function tick(time:number){
      const t=Math.min(1,(time-start)/400);
      if(target) target.textContent=t===1?value!:formatCount(n*(1-(1-t)**3))+match![2];
      if(t<1)frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  },[value]);
  return <><span aria-hidden="true" ref={el}>{value??"—"}</span><span className="sr-only">{value??"—"}</span></>;
}
