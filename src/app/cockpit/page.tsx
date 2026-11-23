/* ============================================================
   /cockpit — APERÇU DE LA NOUVELLE DIRECTION
   ------------------------------------------------------------
   Page publique (hors session), alimentée par un jeu de données
   fictives réalistes. Paramètre d'URL `state` pour inspecter les
   états obligatoires :
     ?state=loading · error · empty · extreme
   Sans paramètre : l'écran nominal.

   Server Component : la lecture de `?state=` (useSearchParams) est
   isolée dans <CockpitDemoView /> et protégée par une frontière
   <Suspense>, comme l'exige le prérendu statique de Next.js 16.
   ============================================================ */

import * as React from "react";
import { CockpitApp } from "@/components/cockpit/cockpit-app";
import { CockpitDemoView } from "@/components/cockpit/cockpit-demo-view";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";

export default function CockpitPage() {
  return (
    <React.Suspense
      // Repli : la même coque que l'écran nominal (barre latérale,
      // en-tête, cartes KPI), en squelettes — aucune rupture de mise
      // en page pendant la lecture des paramètres d'URL.
      fallback={<CockpitApp snapshot={buildDemoSnapshot({})} loading />}
    >
      <CockpitDemoView />
    </React.Suspense>
  );
}
