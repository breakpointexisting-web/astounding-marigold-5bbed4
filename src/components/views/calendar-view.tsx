"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft, ChevronRight, User, Calendar as CalIcon, X,
  CircleDot, Clock, CheckCircle2, AlertCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate } from "@/lib/format";
import { RESERVATION_STATUS } from "@/lib/constants";
import { ReservationStatusBadge } from "@/components/shared/badges";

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
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/calendar?month=${monthKey}`);
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
      }
    } catch {} finally { setLoading(false); }
  }, [monthKey]);

  useEffect(() => { loadData(); }, [loadData]);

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
  const getEventsForDay = (day: number): CalEvent[] => {
    const dayStart = new Date(year, month, day, 0, 0, 0);
    const dayEnd = new Date(year, month, day, 23, 59, 59);
    return events.filter((e) => {
      const eStart = new Date(e.startDate);
      const eEnd = new Date(e.endDate);
      return eStart <= dayEnd && eEnd >= dayStart;
    });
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
  // « Voir tout » local : 3 éléments dépliés, pas de défilement interne.
  const [showAllDayEvents, setShowAllDayEvents] = useState(false);

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="h-title">Calendrier</h1>
          <p className="h-subtitle">Vue mensuelle des réservations</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={goToday} className="text-xs">Aujourd'hui</Button>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={prevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="h-data-1 min-w-[140px] text-center">
              {MONTH_NAMES[month]} {year}
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={nextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Stats rapides */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="p-3">
          <p className="h-eyebrow">Réservations</p>
          <p className="h-amount-lg mt-1 tabular-nums">{events.length}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">En cours</p>
          <p className="h-amount-lg mt-1 tabular-nums text-success">{activeCount}</p>
        </Card>
        <Card className="p-3">
          <p className="h-eyebrow">Revenus mois</p>
          <p className="h-amount-lg mt-1">{formatMAD(monthRevenue)}</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        {/* Calendrier */}
        <Card className="lg:col-span-3">
          <CardContent className="p-3 sm:p-4">
            {/* En-tête jours */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {DAY_NAMES.map((d) => (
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
                    {/* Événements */}
                    <div className="space-y-0.5">
                      {dayEvents.slice(0, 3).map((e) => (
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
              {selectedDay ? `${selectedDay} ${MONTH_NAMES[month]}` : "Sélectionnez un jour"}
            </CardTitle>
            <CardDescription className="text-xs">
              {selectedDay ? `${selectedDay > events.length ? "0" : selectedDayEvents.length} réservation(s)` : "Cliquez sur un jour du calendrier"}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {!selectedDay ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CalIcon className="mb-2 h-8 w-8 text-n400" />
                <p className="text-xs text-muted-foreground">Cliquez sur un jour pour voir les détails</p>
              </div>
            ) : selectedDayEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle2 className="mb-2 h-8 w-8 text-success/40" />
                <p className="text-xs text-muted-foreground">Aucune réservation ce jour</p>
              </div>
            ) : (
              <div className="space-y-2">
                {(showAllDayEvents ? selectedDayEvents : selectedDayEvents.slice(0, 3)).map((e) => (
                  <div key={e.id} className="rounded-lg border border-border/60 p-3 hover:bg-surface-hover dark:hover:bg-muted/40 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <p className="h-data-1 truncate">{e.vehicle.brand} {e.vehicle.model}</p>
                      <ReservationStatusBadge status={e.status as keyof typeof RESERVATION_STATUS} />
                    </div>
                    <p className="h-data-2 mt-1 flex items-center gap-1.5 truncate">
                      <User className="h-3 w-3 shrink-0 text-n500" />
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
