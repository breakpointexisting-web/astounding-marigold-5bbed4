import type { Journey } from "@/lib/journey";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getVehicleBySlug } from "@/lib/repo";
import { buildMetadata } from "@/lib/seo";
import { formatMAD } from "@/lib/format";
import { ClientPageHeader } from "@/components/site/client-page-header";
import { VehicleDetailClient } from "@/components/site/vehicle-detail-client";

type Params = Promise<{ slug: string }>;

// ISR 60 s : fiche synchronisée avec la base de gestion (photo, statut, prix).
// Rendu DYNAMIQUE : la flotte relit la base à chaque visite. Toute modification
// faite dans l'application de gestion (prix, photo, informations, ajout,
// suppression) est visible IMMÉDIATEMENT — aucune attente de revalidation.
export const dynamic = "force-dynamic";

const FUEL_LABEL: Record<string, string> = {
  essence: "Essence",
  diesel: "Diesel",
  hybride: "Hybride",
  électrique: "Électrique",
};
const TRANS_LABEL: Record<string, string> = {
  manuelle: "Manuelle",
  automatique: "Automatique",
};

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const vehicle = await getVehicleBySlug(slug);
  if (!vehicle) return buildMetadata({ title: "Véhicule", description: "" });
  return buildMetadata({
    title: `${vehicle.brand} ${vehicle.model} — Location ${vehicle.year}`,
    description: `Louez la ${vehicle.brand} ${vehicle.model} (${vehicle.year}) chez AHMED-RED-CARS. ${vehicle.category.name} · ${FUEL_LABEL[vehicle.fuelType] || vehicle.fuelType} · ${TRANS_LABEL[vehicle.transmission] || vehicle.transmission} · ${vehicle.seats} places. À partir de ${formatMAD(vehicle.priceDay)}/jour.`,
    path: `/vehicules/${slug}`,
  });
}

export default async function VehicleDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<Journey>;
}) {
  const journey = await searchParams;
  const { slug } = await params;
  const vehicle = await getVehicleBySlug(slug);
  if (!vehicle) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${vehicle.brand} ${vehicle.model}`,
    description: `${vehicle.category.name} ${vehicle.year}`,
    image: vehicle.imageUrl
      ? [
          vehicle.imageUrl.startsWith("/")
            ? `${process.env.NEXT_PUBLIC_SITE_URL || "https://ahmed-red-cars.ma"}${vehicle.imageUrl}`
            : vehicle.imageUrl,
        ]
      : undefined,
    brand: { "@type": "Brand", name: vehicle.brand },
    offers: {
      "@type": "Offer",
      priceCurrency: "MAD",
      price: vehicle.priceDay,
      availability:
        vehicle.status === "available"
          ? "https://schema.org/InStock"
          : "https://schema.org/LimitedAvailability",
    },
  };

  return (
    <>
      <ClientPageHeader
        page="detail"
        title={`${vehicle.brand} ${vehicle.model}`}
        description={`${vehicle.category.name} · ${vehicle.year} · ${TRANS_LABEL[vehicle.transmission] || vehicle.transmission}`}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <VehicleDetailClient vehicle={vehicle} journey={journey} />
    </>
  );
}
