"use client";

import * as React from "react";
import { PlanningWeekView, type PlanningReservation } from "@/components/views/reservations-view";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import type { Locale } from "@/lib/cockpit/dashboard-types";

function demoReservations(now: string): PlanningReservation[] {
  const { vehicles, calendar } = buildDemoPlanning(new Date(now));
  return calendar.events.flatMap((event) => {
    const vehicle = vehicles.find((item) => item.plate === event.vehicle.plate);
    if (!vehicle) return [];
    return [{
      id: event.id,
      reference: event.reference,
      startDate: event.startDate,
      endDate: event.endDate,
      status: event.status,
      vehicle: { id: vehicle.id, brand: vehicle.brand, model: vehicle.model },
      client: { firstName: event.client.name, lastName: "" },
    }];
  });
}

export function DashboardReservationPlanning({ now, live, allowed, lang, refreshing, onOpenReservation, weekDate, onWeekChange }: {
  weekDate: Date;
  onWeekChange: (date: Date) => void;
  now: string;
  live: boolean;
  allowed: boolean;
  lang: Locale;
  refreshing?: boolean;
  onOpenReservation: (id: string) => void;
}) {
  const [result, setResult] = React.useState<{ reservations: PlanningReservation[]; error: boolean } | null>(null);
  const demo = React.useMemo(() => live ? [] : demoReservations(now), [live, now]);

  React.useEffect(() => {
    if (!live || !allowed || refreshing) return;
    const controller = new AbortController();
    fetch("/api/reservations?sort=recent", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Reservations unavailable");
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Invalid reservations response");
        setResult({ reservations: data as PlanningReservation[], error: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ reservations: [], error: true });
      });
    return () => controller.abort();
  }, [live, allowed, refreshing]);

  if (live && !allowed) return <p>{lang === "fr" ? "Le détail du planning est réservé aux personnes autorisées." : "تفاصيل التخطيط متاحة للمستخدمين المصرح لهم."}</p>;
  if (live && !result) return <p role="status">{lang === "fr" ? "Chargement du planning…" : "جارٍ تحميل التخطيط…"}</p>;
  if (live && result?.error) return <p role="alert">{lang === "fr" ? "Le planning est indisponible." : "التخطيط غير متاح."}</p>;

  return <PlanningWeekView
    titleId="fleet-planning-title"
    showPhotos={live}
    reservations={live ? result?.reservations ?? [] : demo}
    weekDate={weekDate}
    onWeekChange={onWeekChange}
    onOpen={(reservation) => onOpenReservation(reservation.id)}
  />;
}
