"use client";

import { cn } from "@/lib/utils";
import { RESERVATION_STATUS, PAYMENT_STATUS, PAYMENT_METHOD } from "@/lib/constants";

export function ReservationStatusBadge({ status }: { status: keyof typeof RESERVATION_STATUS }) {
  const s = RESERVATION_STATUS[status];
  if (!s) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", s.color)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {s.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: keyof typeof PAYMENT_STATUS }) {
  const s = PAYMENT_STATUS[status];
  if (!s) return null;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", s.color)}>
      {s.label}
    </span>
  );
}

export function PaymentMethodBadge({ method }: { method?: keyof typeof PAYMENT_METHOD | null }) {
  if (!method) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
      {PAYMENT_METHOD[method]}
    </span>
  );
}
