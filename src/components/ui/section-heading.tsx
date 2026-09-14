import { cn } from "@/lib/utils";

/**
 * SectionHeading — hiérarchie éditoriale premium
 * - eyebrow : petites capitales 10.5px, tracking 0.18em, filet rouge
 * - title : Manrope 700-800, tracking -0.03em, leading 1.08-1.12, balance
 * - description : Inter 15px, leading 1.7, soft
 * Le rouge est réservé à l'eyebrow et au filet — jamais décoratif.
 */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  tone = "light",
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "center" | "left";
  tone?: "light" | "dark";
  className?: string;
}) {
  const isDark = tone === "dark";

  return (
    <div
      className={cn(
        "max-w-2xl",
        align === "center" ? "mx-auto text-center" : "text-left",
        className
      )}
    >
      {eyebrow && (
        <div
          className={cn(
            "mb-4 flex items-center gap-3",
            align === "center" ? "justify-center" : "justify-start"
          )}
        >
          <span className="h-px w-8 bg-red/60" aria-hidden="true" />
          <p
            className={cn(
              "text-[10.5px] font-semibold uppercase tracking-[0.18em] leading-none",
              isDark ? "text-red-lift" : "text-red"
            )}
          >
            {eyebrow}
          </p>
          {align === "center" && (
            <span className="h-px w-8 bg-red/60" aria-hidden="true" />
          )}
        </div>
      )}
      <h2
        className={cn(
          "font-display font-bold text-balance tracking-[-0.03em] leading-[1.08]",
          "text-[1.85rem] sm:text-[2.15rem] lg:text-[2.65rem]",
          isDark ? "text-white" : "text-foreground"
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            "mt-4 text-[15px] leading-[1.7] text-pretty",
            align === "center" ? "mx-auto max-w-xl" : "max-w-xl",
            isDark ? "text-ivory/60" : "text-foreground-soft"
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}
