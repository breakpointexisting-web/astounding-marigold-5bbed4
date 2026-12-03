"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { MAX_AVAILABILITY_DAYS, formatAvailabilityDates, parseAvailabilityWindow, type AvailabilityDates } from "@/lib/rental-availability";

export function AvailabilityRangeForm({ today, lang, initial, submitLabel, onApply, onDirtyChange }: {
  today: string;
  lang: Locale;
  initial?: AvailabilityDates;
  submitLabel: string;
  onApply: (dates: AvailabilityDates) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const id = useId();
  const [dates, setDates] = useState<AvailabilityDates>(initial ?? { from: today, to: today });
  const [invalid, setInvalid] = useState(false);
  const ar = lang === "ar";
  const preview = initial?.from !== dates.from || initial?.to !== dates.to ? formatAvailabilityDates(dates, lang) : null;
  return (
    <form className="grid gap-2" aria-describedby={`${id}-help`} onSubmit={event => {
      event.preventDefault();
      if (!parseAvailabilityWindow(dates, today)) {
        setInvalid(true);
        return;
      }
      setInvalid(false);
      onApply(dates);
    }}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`${id}-from`}>{ar ? "من تاريخ" : "Du"}</Label>
          <Input type="date" id={`${id}-from`} min={today} required value={dates.from} dir="ltr" lang={ar ? "ar-MA" : "fr-MA"}
            aria-invalid={invalid || undefined} onChange={event => {
              const next = { ...dates, from: event.target.value };
              setDates(next);
              onDirtyChange?.(next.from !== initial?.from || next.to !== initial?.to);
              setInvalid(false);
            }} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`${id}-to`}>{ar ? "إلى تاريخ" : "Au"}</Label>
          <Input type="date" id={`${id}-to`} min={dates.from || today} required value={dates.to} dir="ltr" lang={ar ? "ar-MA" : "fr-MA"}
            aria-invalid={invalid || undefined} onChange={event => {
              const next = { ...dates, to: event.target.value };
              setDates(next);
              onDirtyChange?.(next.from !== initial?.from || next.to !== initial?.to);
              setInvalid(false);
            }} />
        </div>
      </div>
      {preview && <p className="text-ds-xs font-medium text-ds-ink" aria-live="polite">{preview}</p>}
      <p id={`${id}-help`} className="text-ds-xs text-ds-muted">
        {ar ? `التاريخان مشمولان · ${MAX_AVAILABILITY_DAYS} يومًا كحد أقصى` : `Dates incluses · ${MAX_AVAILABILITY_DAYS} jours maximum`}
      </p>
      {invalid && <p className="text-ds-xs text-ds-danger" role="alert">
        {ar ? "اختر فترة صالحة تبدأ من اليوم أو بعده." : "Choisissez une période valide à partir d’aujourd’hui."}
      </p>}
      <Button type="submit" variant="outline" size="sm" className="justify-self-start">{submitLabel}</Button>
    </form>
  );
}
