import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tone = "green" | "amber" | "red" | "blue" | "gray" | "violet" | "gold";
export function Badge({
  children,
  tone = "gray",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span className={cn("arc-badge", `arc-badge--${tone}`, className)}>
      {children}
    </span>
  );
}
