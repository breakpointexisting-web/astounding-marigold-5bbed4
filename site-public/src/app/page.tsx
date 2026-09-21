import { getVehicles } from "@/lib/repo";
import {
  Hero,
  FleetPreview,
  AdvantagesSection,
  ProcessSection,
  TestimonialsSection,
  FaqSection,
  FinalCta,
} from "@/components/site/sections";

// Rendu DYNAMIQUE : la flotte relit la base à chaque visite. Toute modification
// faite dans l'application de gestion (prix, photo, informations, ajout,
// suppression) est visible IMMÉDIATEMENT — aucune attente de revalidation.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const vehicles = await getVehicles({ includeUnavailable: true });
  return (
    <>
      <Hero />
      <FleetPreview vehicles={vehicles} />
      <AdvantagesSection />
      <ProcessSection />
      <TestimonialsSection />
      <FaqSection />
      <FinalCta />
    </>
  );
}
