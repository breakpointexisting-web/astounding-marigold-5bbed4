import type { Journey } from "@/lib/journey";
import type { Metadata } from "next";
import { getVehicles, getCategories } from "@/lib/repo";
import { FleetExplorer } from "@/components/site/fleet-explorer";
import { ClientPageHeader } from "@/components/site/client-page-header";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Nos véhicules à louer",
  description:
    "Découvrez la flotte AHMED-RED-CARS : citadines, berlines, SUV, utilitaires et véhicules premium. Filtrez par catégorie, carburant, transmission et prix.",
  path: "/vehicules",
});

// Rendu DYNAMIQUE : la flotte relit la base à chaque visite. Toute modification
// faite dans l'application de gestion (prix, photo, informations, ajout,
// suppression) est visible IMMÉDIATEMENT — aucune attente de revalidation.
export const dynamic = "force-dynamic";

export default async function FleetPage({
  searchParams,
}: {
  searchParams: Promise<Journey & { category?: string }>;
}) {
  const search = await searchParams;
  const [vehicles, categories] = await Promise.all([
    getVehicles({ includeUnavailable: true }),
    getCategories(),
  ]);

  return (
    <>
      <ClientPageHeader page="fleet" />
      <div className="site-container page-content">
        <FleetExplorer
          key={search.category || "all"}
          vehicles={vehicles}
          categories={categories}
          initialCategory={search.category}
          journey={search}
        />
      </div>
    </>
  );
}
