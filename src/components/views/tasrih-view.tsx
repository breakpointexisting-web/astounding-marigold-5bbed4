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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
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
    <div className="space-y-6" dir={ar ? "rtl" : "ltr"}>
      <PageHeader
        title="Tasrih-Saeq"
        description={ar ? "إدارة الإجراءات اليدوية والوثائق الخاصة بالبوابة" : "Gestion des procédures manuelles et documents du portail"}
      />
      <Tabs value={tab} onValueChange={(value) => setTab(value as "declarations" | "vehicles")}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit" aria-label={ar ? "أقسام Tasrih-Saeq" : "Sections Tasrih-Saeq"}>
          {tabs.map(({ id, label, icon }) => (
            <TabsTrigger key={id} value={id} className="min-h-8 flex-none">
              <AppIcon name={icon} size="sm" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="declarations" className="pt-2"><TasrihDeclarationsView /></TabsContent>
        <TabsContent value="vehicles" className="pt-2"><TasrihVehiclesView /></TabsContent>
      </Tabs>
    </div>
  );
}
