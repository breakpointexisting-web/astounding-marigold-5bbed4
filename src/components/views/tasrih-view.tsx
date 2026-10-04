"use client";

/**
 * Module Tasrih-Saeq — onglets internes :
 *   1. « Déclarations préalables » (phase 1, inchangée) ;
 *   2. « Véhicules » (phase 2 : plaque au format portail, complétude,
 *      export Excel au modèle du portail, statut portail saisi manuellement).
 *
 * Réutilise l'entrée de navigation « tasrih » existante et ses permissions
 * (admin / agent / comptable) : aucune nouvelle permission n'est inventée.
 */

import { useState } from "react";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { TasrihDeclarationsView } from "@/components/views/tasrih-declarations-view";
import { TasrihVehiclesView } from "@/components/views/tasrih-vehicles-view";

export function TasrihView() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [tab, setTab] = useState<"declarations" | "vehicles">("declarations");

  const tabs = [
    {
      id: "declarations" as const,
      label: ar ? "التصاريح المسبقة" : "Déclarations préalables",
      icon: "tasrih" as AppIconName,
    },
    {
      id: "vehicles" as const,
      label: ar ? "المركبات" : "Véhicules",
      icon: "vehicle" as AppIconName,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Onglets — une seule ligne défilante sur mobile, centrés sur
          ordinateur. Restent dans les couleurs de l'application. */}
      <div
        className="-mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin"
        role="tablist"
        aria-label={ar ? "أقسام Tasrih-Saeq" : "Sections Tasrih-Saeq"}
        dir={ar ? "rtl" : "ltr"}
      >
        {tabs.map(({ id, label, icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={cn(
                "flex shrink-0 snap-start items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-foreground/20 bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:bg-surface-hover dark:hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <AppIcon name={icon} size="sm" />
              {label}
            </button>
          );
        })}
      </div>

      {tab === "declarations" ? <TasrihDeclarationsView /> : <TasrihVehiclesView />}
    </div>
  );
}
