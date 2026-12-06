import type { FleetSlice, Locale } from "@/lib/cockpit/dashboard-types";
import { formatCount } from "@/lib/cockpit/dashboard-cockpit";

type FleetMapProps = {
  slices: FleetSlice[];
  total: number;
  highlight: FleetSlice["id"] | null;
  colors: Record<FleetSlice["id"], string>;
  lang: Locale;
};

export function FleetMap({ slices, total, highlight, colors, lang }: FleetMapProps) {
  const active = slices.find(slice => slice.id === highlight);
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
      <div className="fleet-distribution" dir="ltr" aria-hidden="true">
        {slices.filter(s => s.count > 0).map(s => <i key={s.id} style={{width:100*s.count/total+"%",background:colors[s.id]}} data-muted={!!active && active.id!==s.id}/>)}
      </div>
      <div className="fleet-axis" dir="ltr" aria-hidden="true"><span>0 %</span><span>50 %</span><span>100 %</span></div>
    </>}
  </div>;
}
