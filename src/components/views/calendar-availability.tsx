"use client";

import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AvailabilityRangeForm } from "@/components/shared/availability-range-form";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { formatAvailabilityDates, type AvailabilityDates, type AvailabilityResult, type AvailabilityReview, type AvailabilityVehicle } from "@/lib/rental-availability";
import type { Locale } from "@/lib/cockpit/dashboard-types";

const REVIEW: Record<AvailabilityReview, Record<Locale, string>> = {
  scheduled: { fr: "Intervention planifiée", ar: "تدخل مجدول" },
  lateReturn: { fr: "Retour en retard", ar: "إرجاع متأخر" },
  vehicleStatus: { fr: "Statut du véhicule à confirmer", ar: "حالة المركبة تحتاج إلى تأكيد" },
};

export function CalendarAvailability({ initial, lang, onNavigateDate, onReserve }: {
  initial: AvailabilityDates;
  lang: Locale;
  onNavigateDate: (from: string) => void;
  onReserve?: (vehicleId: string, dates: AvailabilityDates) => void;
}) {
  const [dates, setDates] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  const [draftChanged, setDraftChanged] = useState(false);
  const [response, setResponse] = useState<{ query: string; data: AvailabilityResult | null }>();
  const title = useRef<HTMLHeadingElement>(null);
  const ar = lang === "ar";
  const query = new URLSearchParams({ from: dates.from, to: dates.to }).toString();
  const resultKey = `${query}:${attempt}`;
  const result = response?.query === resultKey ? response.data : undefined;
  const range = formatAvailabilityDates(dates, lang);

  useEffect(() => {
    title.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const res = await fetch(`/api/calendar/availability?${query}`, { signal, cache: "no-store" });
        if (!res.ok) throw new Error("Disponibilité indisponible");
        const data: AvailabilityResult = await res.json();
        if (!signal.aborted) setResponse({ query: resultKey, data });
      } catch {
        if (!signal.aborted) setResponse({ query: resultKey, data: null });
      }
    })();
    return () => controller.abort();
  }, [query, resultKey]);

  const renderList = (vehicles: (AvailabilityVehicle & { reason?: AvailabilityReview })[], canReserve = false) => (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-2">
      {vehicles.map(vehicle => (
        <li key={vehicle.id} className="rounded-md border border-ds-line bg-ds-surface p-2.5">
          <div className="flex flex-wrap items-center gap-2 text-ds-sm font-semibold text-ds-ink">
            <bdi>{vehicle.brand} {vehicle.model}</bdi><PlateBadge compact plate={vehicle.plate} />
          </div>
          {vehicle.reason && <p className="mt-1 text-ds-xs text-ds-warning">{REVIEW[vehicle.reason][lang]}</p>}
          {canReserve && onReserve && <Button type="button" variant="outline" size="sm" className="mt-2"
            aria-label={ar ? `حجز ${vehicle.brand} ${vehicle.model}، ${vehicle.plate}` : `Réserver ${vehicle.brand} ${vehicle.model}, ${vehicle.plate}`}
            disabled={draftChanged} onClick={() => onReserve(vehicle.id, dates)}>{ar ? "حجز المركبة" : "Réserver ce véhicule"}</Button>}
        </li>
      ))}
    </ul>
  );

  return (
    <Card className="gap-3 p-4" aria-labelledby="availability-results-title">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 ref={title} tabIndex={-1} id="availability-results-title" className="rounded-sm text-ds-lg font-semibold text-ds-ink">
          {ar ? "التوفر حسب التاريخ" : "Disponibilité par date"}
        </h2>
        <span className="text-ds-sm text-ds-muted">{range}</span>
      </div>
      <div className="max-w-sm">
        <AvailabilityRangeForm today={dateDuJourMaroc()} initial={dates} lang={lang} onDirtyChange={setDraftChanged}
          submitLabel={ar ? "تحديث النتائج" : "Mettre à jour les résultats"} onApply={value => {
            setDates(value);
            setDraftChanged(false);
            setAttempt(n => n + 1);
            onNavigateDate(value.from);
          }} />
      </div>
      {draftChanged && <p className="text-ds-xs text-ds-muted" role="status">{ar ? "حدّث النتائج للحجز بالتواريخ الجديدة." : "Actualisez les résultats pour réserver aux nouvelles dates."}</p>}
      {result === undefined ? <p role="status" className="text-ds-sm text-ds-muted">
        {ar ? "جارٍ التحقق من توفر المركبات…" : "Vérification des disponibilités…"}
      </p> : result === null ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-ds-sm text-ds-danger">{ar ? "تعذّر التحقق من التوفر." : "Impossible de vérifier les disponibilités."}</p>
          <Button size="sm" variant="outline" onClick={() => setAttempt(n => n + 1)}>{ar ? "إعادة المحاولة" : "Réessayer"}</Button>
        </div>
      ) : <>
        <div role="status" className="flex flex-wrap gap-x-4 gap-y-1 text-ds-sm tabular-nums">
          <span className="font-semibold text-ds-forest">{result.available.length} {ar ? "دون تعارض ظاهر" : "sans conflit détecté"}</span>
          <span className="text-ds-warning">{result.review.length} {ar ? "تحتاج إلى تأكيد" : "à confirmer"}</span>
          <span className="text-ds-muted">{result.unavailable} {ar ? "غير متاحة" : "indisponibles"}</span>
        </div>
        {result.available.length ? renderList(result.available, true) : <p className="text-ds-sm text-ds-muted">
          {ar ? "لم نجد مركبة دون تعارض لهذه الفترة." : "Aucun véhicule sans conflit détecté sur ces dates."}
        </p>}
        {result.review.length > 0 && <details className="text-ds-sm text-ds-ink">
          <summary className="cursor-pointer font-semibold">{ar ? "المركبات التي تحتاج إلى تأكيد" : "Véhicules à confirmer"} ({result.review.length})</summary>
          <div className="mt-2">{renderList(result.review)}</div>
        </details>}
        <p className="text-ds-xs text-ds-muted">
          {ar ? "يشمل البحث أيامًا كاملة بتوقيت الدار البيضاء. تحقق من الساعات عند الحجز."
            : "Recherche par journées entières, heure de Casablanca. Confirmez les horaires lors de la réservation."}
        </p>
      </>}
    </Card>
  );
}
