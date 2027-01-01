import { Check } from "lucide-react";
import { formatCount, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

const SHEETS = 12;

/** Une feuille par dossier, jusqu'à douze ; le montant moyen se lit à côté. */
export function DossierPile({ count, amount, lang }: { count: number; amount: number; lang: Locale }) {
  const sheets = Math.min(count, SHEETS);
  const height = 42 + (sheets - 1) * 4;
  return <div className="billing-visual">
    <svg className="dossier-pile" viewBox={`0 0 72 ${height}`} width="72" height={height} aria-hidden="true">
      <path className="dossier-tray" d={`M36,${height - 39} L72,${height - 21} V${height - 17} L36,${height} L0,${height - 17} V${height - 21} Z`} />
      {Array.from({ length: sheets }, (_, i) => {
        const y = (sheets - 1 - i) * 4, x = i % 2 ? 1.5 : 0;
        return <g key={i} style={{ "--i": i } as React.CSSProperties}>
          <path d={`M${36 + x},${y + 1} L${69 + x / 2},${y + 16} L${36 + x},${y + 31} L${3 + x},${y + 16} Z`} />
          {i === sheets - 1 && <path className="dossier-lines" d={`M${29 + x},${y + 10} l16,7.3 M${24 + x},${y + 13} l16,7.3 M${19 + x},${y + 16} l9,4.1`} />}
        </g>;
      })}
    </svg>
    {count > 1 && amount > 0 && <p><bdi dir="ltr">{formatMAD(amount / count)}</bdi><small>{lang === "fr" ? "en moyenne par dossier" : "متوسط كل ملف"}</small></p>}
  </div>;
}

/** Part des impayés déjà échue. Sans impayé : anneau plein, à jour. */
export function DueRing({ share, lang }: { share: number | null; lang: Locale }) {
  const radius = 27, length = 2 * Math.PI * radius;
  const ratio = share == null ? 1 : Math.max(0, Math.min(1, share));
  return <div className="billing-visual" data-clear={share == null || undefined}>
    <span className="due-ring">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={radius} />
        {ratio > 0 && <circle className="due-ring-value" cx="32" cy="32" r={radius} transform="rotate(-90 32 32)"
          strokeDasharray={`${ratio * length} ${length}`} style={{ "--ring": length } as React.CSSProperties} />}
      </svg>
      {share == null ? <Check size={24} aria-hidden="true" /> : <b dir="ltr">{formatCount(Math.round(ratio * 100))} %</b>}
    </span>
    <p>{share == null ? (lang === "fr" ? "Rien à relancer" : "لا شيء للمتابعة") : <small>{lang === "fr" ? "du montant déjà échu" : "من المبلغ متأخر"}</small>}</p>
  </div>;
}
