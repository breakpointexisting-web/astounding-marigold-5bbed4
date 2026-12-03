import * as React from "react";
import { cn } from "@/lib/utils";

export type MidnightCardTier = "a" | "b" | "c" | "d";

type MidnightCardProps = React.ComponentProps<"div"> & {
  tier?: MidnightCardTier;
  interactive?: boolean;
};

/**
 * Shared Midnight Showroom card family.
 *
 * Tier A is the single spotlight/hero surface, Tier B is the aligned KPI
 * surface, Tier C is the non-interactive chart/table/list surface, and Tier D
 * is the interactive entity surface used by vehicle/customer/reservation grids.
 */
export function MidnightCard({ className, tier = "c", interactive, ...props }: MidnightCardProps) {
  return (
    <div
      data-card-tier={tier}
      className={cn(
        "midnight-card",
        `midnight-card-tier-${tier}`,
        interactive && "midnight-card-interactive",
        className,
      )}
      {...props}
    />
  );
}

export function MidnightCardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("midnight-card-header", className)} {...props} />;
}

export function MidnightCardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 className={cn("midnight-card-title", className)} {...props} />;
}

export function MidnightCardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("midnight-card-description", className)} {...props} />;
}

export function MidnightCardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("midnight-card-action", className)} {...props} />;
}

export function MidnightCardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("midnight-card-footer", className)} {...props} />;
}
