"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate } from "@/lib/format";
import { RESERVATION_STATUS } from "@/lib/constants";
import { ReservationStatusBadge } from "@/components/shared/badges";

import { AppIcon } from "@/components/shared/app-icon";
import { useI18n } from "@/lib/i18n";

const MONTH_NAMES = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"
];

const DAY_NAMES = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

// Même mapping que les listes et fiches : la source de vérité reste
// RESERVATION_STATUS dans constants.ts, pas une palette locale du calendrier.
const STATUS_COLORS: Record<string, string> = Object.fromEntries(
  Object.entries(RESERVATION_STATUS).map(([status, { color }]) => [status, color])
);

interface ImmobilisationBlock {
  id: string;
  reference: string;
  startDate: string;
  endDate: string;
  openEnded: boolean;
  active: boolean;
  vehicle: { brand: string; model: string; plate: string };
}

interface CalEvent {
  id: string;
  reference: string;
  status: string;
  startDate: string;
  endDate: string;
  days: number;
  totalTTC: number;
  paymentStatus: string;
  vehicle: { brand: string; model: string; plate: string };
  client: { name: string };
}

export function CalendarView() {
  const { lang, dir } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [blocks, setBlocks] = useState<ImmobilisationBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthLabel = new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-FR", { month: "long", year: "numeric" }).format(currentDate);
  const dayNames = ar ? ["ن", "ث", "ر", "خ", "ج", "س", "ح"] : DAY_NAMES;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/calendar?month=${monthKey}`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
        setBlocks(data.blocks || []);
      }
    } catch {} finally { setLoading(false); }
  }, [monthKey]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void loadData(); });
    return () => window.cancelAnimationFrame(frame);
  }, [loadData]);

  // Calculer les jours du mois
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  // Jour de la semaine du 1er (0=dimanche → 0=lundi pour notre grille)
  let startWeekday = firstDay.getDay();
  startWeekday = startWeekday === 0 ? 6 : startWeekday - 1;

  // Cases vides avant le 1er
  const emptyStart: null[] = Array(startWeekday).fill(null);
  const days: number[] = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Événements pour un jour donné
  const dayBounds = (day: number) => ({
    start: new Date(year, month, day, 0, 0, 0),
    end: new Date(year, month, day, 23, 59, 59),
  });
  const getEventsForDay = (day: number): CalEvent[] => {
    const { start, end } = dayBounds(day);
    return events.filter((e) => new Date(e.startDate) <= end && new Date(e.endDate) >= start);
  };
  const getBlocksForDay = (day: number): ImmobilisationBlock[] => {
    const { start, end } = dayBounds(day);
    return blocks.filter((b) => new Date(b.startDate) <= end && new Date(b.endDate) >= start);
  };

  const today = new Date();
  const isToday = (day: number) =>
    today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => setCurrentDate(new Date());

  // Stats du mois
  const monthRevenue = events.reduce((s, e) => s + (e.status !== "cancelled" ? e.totalTTC : 0), 0);
  const activeCount = events.filter((e) => e.status === "active").length;
  const confirmedCount = events.filter((e) => e.status === "confirmed").length;

  // Événements du jour sélectionné
  const selectedDayEvents = selectedDay ? getEventsForDay(selectedDay) : [];
  const selectedDayBlocks = selectedDay ? getBlocksForDay(selectedDay) : [];
  // « Voir tout » local : 3 éléments dépliés, pas de défilement interne.
  const [showAllDayEvents, setShowAllDayEvents] = useState(false);

  return (
    <div className="space-y-4" dir={dir}>
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">{tx("Calendrier", "التقويم")}</h1>
          <p className="h-subtitle">{tx("Réservations et immobilisations", "الحجوزات وتوقف المركبات")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={goToday} className="text-xs">{tx("Aujourd'hui", "اليوم")}</Button>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={prevMonth}>
              <AppIcon name="chevron-left" size="sm" />
            </Button>
            <span className="h-data-1 min-w-[140px] text-center">
              {monthLabel}
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={nextMonth}>
              <AppIcon name="chevron-right" size="sm" />
            </Button>
          </div>
        </div>
      </div>

      {/* Stats rapides */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Réservations", "الحجوزات")}</p>
          <p className="h-amount-lg mt-1 tabular-nums">{events.length}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("En cours", "جارية")}</p>
          <p className="h-amount-lg mt-1 tabular-nums text-success">{activeCount}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Revenus mois", "مداخيل الشهر")}</p>
          <p className="h-amount-lg mt-1">{formatMAD(monthRevenue)}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">{tx("Immobilisés", "متوقفة")}</p>
          <p className="h-amount-lg mt-1 tabular-nums text-destructive">{blocks.filter((b) => b.active).length}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        {/* Calendrier */}
        <Card className="lg:col-span-3">
          <CardContent className="p-3 sm:p-4">
            {/* En-tête jours */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {dayNames.map((d) => (
                <div key={d} className="text-center text-[10px] sm:text-xs font-semibold uppercase text-muted-foreground py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Grille des jours */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {/* Cases vides début */}
              {emptyStart.map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[60px] sm:min-h-[90px] rounded-lg bg-surface-hover dark:bg-muted/20" />
              ))}

              {/* Jours du mois */}
              {days.map((day) => {
                const dayEvents = getEventsForDay(day);
                const dayBlocks = getBlocksForDay(day);
                const today_ = isToday(day);
                return (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(selectedDay === day ? null : day)}
                    className={cn(
                      "min-h-[60px] sm:min-h-[90px] rounded-lg border p-1 sm:p-1.5 text-left transition-all",
                      "hover:shadow-md hover:border-primary/30",
                      today_ ? "border-primary bg-primary/5" : "border-border/50",
                      selectedDay === day ? "ring-2 ring-primary/30" : ""
                    )}
                  >
                    <div className={cn(
                      "text-[10px] sm:text-xs font-medium mb-1",
                      today_ ? "text-primary" : "text-muted-foreground"
                    )}>
                      {day}
                    </div>
                    {/* Immobilisations prioritaires, puis réservations. */}
                    <div className="space-y-0.5">
                      {dayBlocks.slice(0, 1).map((block) => (
                        <div
                          key={`block-${block.id}`}
                          className="truncate rounded border border-destructive/30 bg-destructive/10 px-1 py-0.5 text-[8px] font-semibold text-destructive sm:text-[10px]"
                          title={`${tx("Immobilisé", "متوقفة")} · ${block.vehicle.plate} · ${block.reference}`}
                        >
                          ⛔ <span className="hidden sm:inline">{block.vehicle.plate}</span>
                        </div>
                      ))}
                      {dayEvents.slice(0, dayBlocks.length ? 2 : 3).map((e) => (
                        <div
                          key={e.id}
                          className={cn(
                            "truncate rounded px-1 py-0.5 text-[8px] sm:text-[10px] font-medium border",
                            STATUS_COLORS[e.status] || "bg-muted text-muted-foreground border-border"
                          )}
                          title={`${e.vehicle.brand} ${e.vehicle.model} - ${e.client.name}`}
                        >
                          <span className="hidden sm:inline">{e.vehicle.brand.charAt(0)}{e.vehicle.model.charAt(0)} </span>
                          <span className="sm:hidden">●</span>
                          <span className="hidden sm:inline truncate">{e.client.name}</span>
                        </div>
                      ))}
                      {dayEvents.length > 3 && (
                        <div className="text-[8px] sm:text-[10px] text-muted-foreground px-1">
                          +{dayEvents.length - 3} autre(s)
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Panneau latéral — détails du jour */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {selectedDay ? formatDate(new Date(year, month, selectedDay)) : tx("Sélectionnez un jour", "اختر يوماً")}
            </CardTitle>
            <CardDescription className="text-xs">
              {selectedDay
                ? `${selectedDayEvents.length} ${tx("réservation(s)", "حجز")} · ${selectedDayBlocks.length} ${tx("immobilisation(s)", "توقف")}`
                : tx("Cliquez sur un jour du calendrier", "انقر على يوم في التقويم")}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {!selectedDay ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <AppIcon name="calendar" tone="neutral" size="xl" className="mb-2" />
                <p className="text-xs text-muted-foreground">Cliquez sur un jour pour voir les détails</p>
              </div>
            ) : selectedDayEvents.length === 0 && selectedDayBlocks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <AppIcon name="success" tone="success" size="xl" className="mb-2" />
                <p className="text-xs text-muted-foreground">{tx("Aucune réservation ni immobilisation ce jour", "لا حجوزات ولا توقف للمركبات هذا اليوم")}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {selectedDayBlocks.map((block) => (
                  <div key={`block-${block.id}`} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="h-data-1">{block.vehicle.brand} {block.vehicle.model}</p>
                      <span className="status-chip h-badge tone-danger">{tx("Immobilisé", "متوقفة")}</span>
                    </div>
                    <p className="h-ref mt-1" dir="ltr">{block.vehicle.plate} · {block.reference}</p>
                    <p className="h-meta mt-1 tabular-nums">
                      {formatDate(block.startDate)} → {block.openEnded ? tx("durée indéterminée", "مدة غير محددة") : formatDate(block.endDate)}
                    </p>
                  </div>
                ))}
                {(showAllDayEvents ? selectedDayEvents : selectedDayEvents.slice(0, 3)).map((e) => (
                  <div key={e.id} className="rounded-lg border border-border/60 p-3 hover:bg-surface-hover dark:hover:bg-muted/40 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <p className="h-data-1 truncate">{e.vehicle.brand} {e.vehicle.model}</p>
                      <ReservationStatusBadge status={e.status as keyof typeof RESERVATION_STATUS} />
                    </div>
                    <p className="h-data-2 mt-1 flex items-center gap-1.5 truncate">
                      <AppIcon name="client" tone="neutral" size="sm" className="shrink-0" />
                      <span className="truncate">{e.client.name}</span>
                    </p>
                    <div className="mt-1.5 flex items-end justify-between gap-2">
                      <p className="h-ref tabular-nums">
                        {e.reference} · {formatDate(e.startDate)} → {formatDate(e.endDate)} ({e.days}j)
                      </p>
                      <p className="h-amount-sm">{formatMAD(e.totalTTC)}</p>
                    </div>
                  </div>
                ))}
                {selectedDayEvents.length > 3 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full gap-1 text-xs text-muted-foreground"
                    onClick={() => setShowAllDayEvents((v) => !v)}
                    aria-expanded={showAllDayEvents}
                  >
                    {showAllDayEvents ? "Réduire" : `Voir tout (${selectedDayEvents.length})`}
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Légende */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="h-eyebrow mr-1">Légende :</span>
        {Object.entries(STATUS_COLORS).map(([status, color]) => {
          const label = RESERVATION_STATUS[status as keyof typeof RESERVATION_STATUS]?.label || status;
          return (
            <span key={status} className={cn("status-chip h-badge", color)}>
              <span className="status-dot" />
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
