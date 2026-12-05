"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import {
  Delta,
  MetricRow,
  Sparkline,
  StackedBar,
  toneSoft,
} from "@/components/cockpit/ck-primitives";
import type { Tone } from "@/lib/cockpit/dashboard-types";

/* ============================================================
   KPI CARD — carte d'indicateur générique (phase 3).
   ------------------------------------------------------------
   Assemblage des briques existantes : `MetricRow` (répartition),
   `StackedBar` / `Sparkline` (forme de tendance), `Delta`
   (variation + période de référence). Une seule donnée domine :
   la valeur en `display` 30 px tabulaire (`ck-kpi`) ; le contexte
   (période / comparaison) est OBLIGATOIRE — un nombre sans
   comparaison est un défaut, pas une décoration (direction,
   principe 2 « Le registre ne ment pas »).

   À ne pas confondre avec le `KpiCard` du cockpit
   (`cockpit/dashboard-components.tsx`), lié au type `KpiData`
   et à l'écran Tableau de bord : celui-ci est la fondation
   générique réutilisable.

   Décision phase 4, étape 1 — NON-convergence (documentée dans
   `_tools/premium/phase4-step1-structural.md`) : le cockpit garde
   le sien. Un adaptateur `KpiData` → ces props exigerait 3
   extensions du générique (valeur scindée nombre + unité « MAD »,
   2ᵉ ligne de contexte `foot` en plus de `compareLabel`, sparkline
   18/20 px mobile/desktop avec en-tête replié `sm:block`) et
   changerait le rendu du cockpit (mise en page de l'en-tête,
   poids de l'unité, section `breakdown` bordurée au lieu de la
   2ᵉ ligne nue) — sans gain, le générique n'étant consommé
   aujourd'hui que par la page /design-system.
   ============================================================ */

export type KpiCardProps = {
  /** Libellé de l'indicateur (ex. « Chiffre d'affaires »). */
  label: string;
  /** Valeur dominante, déjà formatée (ex. « 32 544 MAD »). */
  value: string;
  /** Contexte OBLIGATOIRE : période / comparaison (ex. « vs sept. 2026 »). */
  context: string;
  /** Variation en % (ou points) ; `null` = non disponible (« — »). */
  delta?: number | null;
  /** `true` quand « moins » est une bonne nouvelle (impayés). */
  deltaInvert?: boolean;
  deltaUnit?: "pct" | "pp";
  /** Tendance (12 points max) — affichée quand `segments` est absent. */
  spark?: number[];
  /** Répartition (barre empilée) — prioritaire sur `spark`. */
  segments?: { id: string; label: string; count: number; style: React.CSSProperties }[];
  /** Lignes de détail sous la valeur (libellé / valeur / ton). */
  breakdown?: { label: string; value: React.ReactNode; tone?: Tone }[];
  icon?: AppIconName;
  tone?: Tone;
  loading?: boolean;
  action?: React.ReactNode;
  className?: string;
};

export function KpiCard({
  label,
  value,
  context,
  delta,
  deltaInvert = false,
  deltaUnit = "pct",
  spark,
  segments,
  breakdown,
  icon,
  tone = "neutral",
  loading = false,
  action,
  className,
}: KpiCardProps) {
  if (loading) {
    return (
      <div data-card-family="kpi" data-tone={tone} className={cn("ck-card flex flex-col justify-between gap-4 p-4", className)} aria-busy="true">
        <div className="ck-skel h-2.5 w-24" aria-hidden="true" />
        <div className="space-y-2">
          <div className="ck-skel h-7 w-32" aria-hidden="true" />
          <div className="ck-skel h-3 w-36" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div
      data-card-family="kpi"
      data-tone={tone}
      className={cn(
        "ck-card group relative flex flex-col justify-between gap-2 p-3 sm:min-h-[104px] sm:gap-3 sm:p-4",
        "transition-colors duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:border-ck-line-strong",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {icon ? (
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-ck-sm",
                toneSoft(tone),
              )}
              aria-hidden="true"
            >
              <AppIcon name={icon} size="sm" />
            </span>
          ) : null}
          {/* Libellé sur 2 lignes si besoin : « Paiements en attente »
              tronqué à 390 px sinon (phase 6, QA B n° 16). */}
          <p className="ck-micro">{label}</p>
        </div>
        {segments && segments.length > 0 ? null : spark && spark.length > 1 ? (
          <Sparkline
            points={spark}
            tone={tone === "danger" ? "danger" : tone === "success" ? "success" : "neutral"}
            width={64}
            height={20}
            className="mt-0.5 shrink-0 opacity-70 transition-opacity group-hover:opacity-100"
          />
        ) : null}
      </div>

      <div className="min-w-0">
        <p className={cn("ck-kpi truncate", tone === "danger" && "text-ck-danger")} title={value}>
          {value}
        </p>
        {/* Phase 4, étape 13 — la ligne de contexte ne se rend que si elle
            porte quelque chose (delta ou texte) : avec `context=""` et sans
            delta (4 KPI Infractions), le <p> vide réservait une ligne
            disgracieuse. Aucun texte inventé : rien ne s'affiche. */}
        {delta !== undefined || context ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-ck-meta text-ck-subtle">
            {delta !== undefined ? (
              <Delta value={delta} unit={deltaUnit} invert={deltaInvert} />
            ) : null}
            <span className="truncate">{context}</span>
          </p>
        ) : null}
      </div>

      {segments && segments.length > 0 ? (
        <StackedBar segments={segments} className="mt-1" />
      ) : null}

      {breakdown && breakdown.length > 0 ? (
        <div className="mt-1 border-t border-ck-line/70 pt-1">
          {breakdown.map((row) => (
            <MetricRow key={row.label} label={row.label} value={row.value} tone={row.tone ?? "neutral"} />
          ))}
        </div>
      ) : null}

      {action ? <div className="mt-1 flex justify-end">{action}</div> : null}
    </div>
  );
}