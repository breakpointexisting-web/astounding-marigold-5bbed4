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

export const revalidate = 60;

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
