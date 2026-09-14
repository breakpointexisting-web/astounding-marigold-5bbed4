import { cn } from "@/lib/utils";

/**
 * PageBand — bandeau d'ouverture premium des pages intérieures
 * - Encre profonde, filet rouge signature, typographie éditoriale ivoire
 * - Hiérarchie : eyebrow (petites capitales + filet) → H1 (fort, tracking serré) → description courte
 * - Espace généreux, pas de gradient décoratif
 */
export function PageBand({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("band-dark relative overflow-hidden text-ivory", className)}>
      <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />
      <div className="mx-auto max-w-[80rem] px-4 pb-14 pt-28 sm:px-6 sm:pb-16 sm:pt-32 lg:px-8 lg:pb-20 lg:pt-36">
        {eyebrow && (
          <div className="mb-5 flex items-center gap-3">
            <span className="h-px w-10 bg-red/60" aria-hidden="true" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.20em] text-red-lift">{eyebrow}</p>
          </div>
        )}
        <h1 className="max-w-3xl font-display text-[2.25rem] font-extrabold leading-[0.95] tracking-[-0.04em] text-balance text-white sm:text-[2.75rem] lg:text-[3.25rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-5 max-w-[52ch] text-[15px] leading-[1.7] text-ivory/60 sm:text-[16px] sm:leading-[1.75]">{description}</p>
        )}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}
