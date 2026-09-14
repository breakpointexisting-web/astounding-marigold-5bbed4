import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Tone = "neutral" | "success" | "info" | "violet" | "amber" | "danger" | "accent";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-muted text-foreground-soft border-border",
  success: "bg-ok-bg text-ok border-ok-border",
  info: "bg-info-bg text-info border-info-border",
  violet: "bg-[#efeff6] text-[#54508a] border-[#dddae9]",
  amber: "bg-amber-bg text-amber border-amber-border",
  danger: "bg-danger-bg text-danger border-danger-border",
  accent: "bg-red-soft text-red-deep border-red/15",
};

const dots: Record<Tone, string> = {
  neutral: "bg-foreground-faint",
  success: "bg-ok",
  info: "bg-info",
  violet: "bg-[#54508a]",
  amber: "bg-amber",
  danger: "bg-danger",
  accent: "bg-red",
};

export function Badge({
  children,
  tone = "neutral",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-[-0.01em] leading-none",
        tones[tone],
        className
      )}
    >
      {dot && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dots[tone])} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function BadgeOnDark({
  children,
  dotClassName,
  className,
}: {
  children: ReactNode;
  dotClassName?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/55 px-2.5 py-1 text-[11px] font-semibold tracking-[-0.01em] text-white/90 backdrop-blur-md",
        className
      )}
    >
      {dotClassName && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClassName)} aria-hidden="true" />}
      {children}
    </span>
  );
}

export type { Tone };
