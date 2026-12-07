"use client";

import { parsePlate } from "@/lib/cockpit/dashboard-cockpit";

/** Plaque marocaine : chiffres | lettre | n° de préfecture. Toujours
 * `dir="ltr"` (même en RTL) : l'ordre des cases ne s'inverse jamais. */
export function MoroccanPlate({ plate, size = "md" }: { plate: string; size?: "sm" | "md" }) {
  const parsed = parsePlate(plate);
  if (!parsed || !parsed.prefecture) {
    return <span className="pilot-plate" data-size={size} dir="ltr" translate="no"><span>{plate}</span></span>;
  }
  return (
    <span className="pilot-plate" data-size={size} dir="ltr" translate="no" aria-label={parsed.spoken} role="img">
      <span>{parsed.number}</span><span className="pilot-plate-letter" lang="ar">{parsed.letter}</span><span>{parsed.prefecture}</span>
    </span>
  );
}

/** Dans un texte libre (« Renault Clio 5 · 34567-د-8 »), isole les plaques
 * à lettre arabe : sans marque LRM, l'algorithme bidi affiche « 34567-8-د ». */
export function isolatePlates(text: string): string {
  return text.replace(/(\d+)\s*[-–]\s*([\u0600-\u06FF]{1,3})\s*[-–]\s*(\d+)/g, "\u2066$1-$2\u200E-$3\u2069");
}
