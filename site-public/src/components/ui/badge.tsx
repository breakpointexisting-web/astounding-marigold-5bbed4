import { cn } from "@/lib/utils";
import { CalendarClock, CarFront, CheckCircle2, Circle, CircleAlert, Tag, Wrench } from "lucide-react";
import type { ReactNode } from "react";

type Tone = "green" | "amber" | "red" | "blue" | "gray" | "violet" | "gold";
const toneIcons = {
  green: CheckCircle2,
  amber: Wrench,
  red: CircleAlert,
  blue: CarFront,
  gray: Circle,
  violet: CalendarClock,
  gold: Tag,
} satisfies Record<Tone, typeof Circle>;

/** Shared visual mapping for the same vehicle status in cards and details. */
export function vehicleStatusTone(status: string): Tone {
  switch (status) {
    case "available": return "green";
    case "maintenance": return "amber";
    case "rented": return "blue";
    case "reserved": return "violet";
    default: return "red";
  }
}
export function Badge({
  children,
  tone = "gray",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  const Icon = toneIcons[tone];
  return (
    <span className={cn("arc-badge", `arc-badge--${tone}`, className)}>
      <Icon aria-hidden="true" />
      {children}
    </span>
  );
}
