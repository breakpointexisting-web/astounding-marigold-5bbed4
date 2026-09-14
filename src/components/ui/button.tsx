import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Button — Design System AHMED RED CARS Premium
 * Trois niveaux maximum :
 * - primary : action principale — Automotive Red, une seule par écran
 * - secondary : action secondaire — encre / contour discret, fond blanc
 * - link : lien textuel avec soulignement animé rouge
 *
 * Le rouge est réservé au primaire. Cohérence totale sur tout le site.
 * Anciennes variantes (dark, light, outline, outline-light, ghost) mappées
 * vers les trois niveaux pour compatibilité sans casser les fonctionnalités.
 */
type Variant = "primary" | "secondary" | "link";
// Compatibilité ascendante
type LegacyVariant = "dark" | "light" | "outline" | "outline-light" | "ghost";
type AllVariant = Variant | LegacyVariant;

type Size = "sm" | "md" | "lg";

const variantMap: Record<AllVariant, Variant> = {
  primary: "primary",
  secondary: "secondary",
  link: "link",
  dark: "secondary",
  light: "secondary",
  outline: "secondary",
  "outline-light": "secondary",
  ghost: "link",
};

const variants: Record<Variant, string> = {
  // Primaire : rouge de marque, une seule action d'ancrage par écran
  primary:
    "bg-red text-white hover:bg-red-deep active:bg-red-deep shadow-[0_1px_2px_rgba(143,11,21,0.18)] focus-visible:ring-red/30",
  // Secondaire : contour chaud, fond blanc, texte encre — discret mais lisible
  secondary:
    "border border-border-strong bg-white text-foreground hover:bg-ivory hover:border-foreground/20 active:bg-surface-muted focus-visible:ring-foreground/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]",
  // Lien : texte seul, soulignement animé au hover via link-accent si besoin
  link:
    "bg-transparent text-foreground hover:text-foreground hover:bg-ink/[0.04] active:bg-ink/[0.06] focus-visible:ring-foreground/15",
};

const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-[13px]",
  md: "h-11 px-5 text-[13.5px]",
  lg: "h-12 px-7 text-[14.5px] sm:h-[3.125rem]",
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: AllVariant;
  size?: Size;
}) {
  const normalized = variantMap[variant] ?? "primary";

  return (
    <button
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em]",
        "transition-all duration-200 ease-out active:scale-[0.985]",
        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-45",
        variants[normalized],
        // Link variant a un soulignement subtil au hover si utilisé comme bouton texte
        normalized === "link" && "underline-offset-4 hover:underline decoration-border-strong",
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

/**
 * LinkButton — pour les CTA qui sont des liens mais avec style bouton
 * Utilise les mêmes variantes pour cohérence totale.
 */
export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: AllVariant;
  size?: Size;
}) {
  const normalized = variantMap[variant] ?? "primary";
  return (
    <a
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em]",
        "transition-all duration-200 ease-out active:scale-[0.985]",
        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        variants[normalized],
        normalized === "link" && "underline-offset-4 hover:underline decoration-border-strong",
        sizes[size],
        className
      )}
      {...props}
    />
  );
}
