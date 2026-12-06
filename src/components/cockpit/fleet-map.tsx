import { useId } from "react";
import type { FleetSlice, Locale } from "@/lib/cockpit/dashboard-types";
import { formatCount } from "@/lib/cockpit/dashboard-cockpit";

type FleetMapProps = {
  slices: FleetSlice[];
  total: number;
  highlight: FleetSlice["id"] | null;
  colors: Record<FleetSlice["id"], string>;
  lang: Locale;
};

/** Individual vehicles for small inventories; continuous proportions above
 * sixty. The diagram represents composition, never physical parking spots. */
export function FleetMap({ slices, total, highlight, colors, lang }: FleetMapProps) {
  const symbol = useId();
  const active = slices.find(slice => slice.id === highlight);
  const individual = total > 0 && total <= 60;
  const fr = lang === "fr";
  return <div className="park-map" data-highlighted={!!active}>
    <div className="park-map-heading">
      <div><span className="instrument-caption">{fr ? "Inventaire véhicules" : "جرد المركبات"}</span>
        <h2 id="dispatch-fleet-title" tabIndex={-1}>{fr ? "État du parc" : "حالة الأسطول"}</h2>
      </div>
      <div className="park-reading"><strong dir="ltr">{formatCount(active?.count ?? total)}</strong>
        <span>{active ? active.label[lang] : fr ? "véhicules au parc" : "مركبة في الأسطول"}</span>
      </div>
    </div>
    {total > 0 && <>
      {individual ? <div className="park-bays" aria-hidden="true">
        <svg width="0" height="0" className="park-symbol" focusable="false">
          <symbol id={symbol} viewBox="0 0 28 44">
            <path className="bay-lines" d="M1 2v39h26V2" fill="none"/>
            <g fill="currentColor">
              <path d="M8 8q0-4 6-4t6 4l1 10v13q0 5-7 5t-7-5V18Z"/>
              <path d="m7 15-2 2v2l3-1m12-3 3 2v2l-3-1"/>
            </g>
            <path d="M9.1 12.6q4.9-2.6 9.8 0l-1.4 4.2q-3.5-1.3-7 0ZM10.2 26.5q3.8 1.3 7.6 0l1.2 3.6q-5 1.8-10 0Z" fill="var(--park-night)"/>
            <path d="M8.8 18.2v6.9m10.4-6.9v6.9" stroke="var(--park-night)" fill="none"/>
          </symbol>
        </svg>
        {slices.flatMap(slice => Array.from({length:slice.count},(_,i)=><svg key={slice.id + i} className="park-bay" data-muted={!!active && active.id !== slice.id}
          style={{color:colors[slice.id]}} viewBox="0 0 28 44"><use href={`#${symbol}`}/></svg>))}
      </div> : <div className="park-volume" aria-hidden="true">
        {slices.filter(s=>s.count>0).map(s=><i key={s.id} data-muted={!!active && active.id!==s.id} style={{flexGrow:s.count,background:colors[s.id]}}/>)}
      </div>}
      <p className="park-map-key"><span aria-hidden="true"/>{individual
        ? fr ? "1 silhouette = 1 véhicule" : "كل رمز يمثل مركبة واحدة"
        : fr ? "Répartition proportionnelle par statut" : "توزيع نسبي حسب الحالة"}</p>
    </>}
  </div>;
}
