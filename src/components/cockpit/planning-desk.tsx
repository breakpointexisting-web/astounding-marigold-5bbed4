"use client";

import { useState } from "react";
import { CalendarSearch, Maximize2, Minimize2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import type { AvailabilityDates } from "@/lib/rental-availability";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { freeVehiclesOn, layoutFleetPlanning, planningMonday, planningWindow } from "@/lib/cockpit/fleet-planning";
import { daysDiff } from "@/lib/cockpit/dashboard-period";
import { instantEnMaroc } from "@/lib/date-maroc";
import { DateAvailability } from "./date-availability";
import { DashboardReservationPlanning } from "./dashboard-reservation-planning";
import { FleetPlanning } from "./fleet-planning";

function DemoAvailability({ now, lang }: { now: string; lang: Locale }) {
  const [day, setDay] = useState(1);
  const date = new Date(now);
  const { keys } = planningWindow(date, 0);
  const { vehicles, calendar } = buildDemoPlanning(date);
  const free = freeVehiclesOn(layoutFleetPlanning(vehicles, calendar, keys, keys[0], now), day);
  const fmt = new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  });
  return <label className="pilot-free-on">
    {lang === "fr" ? "Libres le" : "متاحة يوم"}
    <select value={day} onChange={event => setDay(Number(event.target.value))}>
      {keys.map((key, i) => <option value={i} key={key}>{fmt.format(new Date(`${key}T12:00:00Z`))}</option>)}
    </select>
    <span role="status">{free} {lang === "fr" ? (free > 1 ? "véhicules" : "véhicule") : "مركبة"}</span>
  </label>;
}

export function PlanningDesk({ snapshot, lang, allowed, refreshing, onOpenCalendar, onReserve, onOpenReservation, onAvailabilitySearch }: {
  snapshot: DashboardSnapshot; lang: Locale; allowed: boolean; refreshing?: boolean;
  onOpenCalendar: () => void; onOpenReservation: (id: string) => void;
  onReserve?: (id: string, dates: AvailabilityDates) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
}) {
  const [byVehicle, setByVehicle] = useState(true);
  const [wide, setWide] = useState(false);
  const [week, setWeek] = useState(0);
  const { now } = snapshot;
  const live = snapshot.source !== "demo";
  const fr = lang === "fr";
  if (!allowed && !onAvailabilitySearch) return null;
  const monday = planningMonday(new Date(now));
  const start = planningWindow(monday, week).keys[0];
  // PlanningWeekView lit les champs locaux de son sélecteur de dates.
  const changeReservationWeek = (date: Date) => {
    const day = instantEnMaroc({ annee: date.getFullYear(), mois: date.getMonth() + 1, jour: date.getDate() }, 12);
    setWeek(daysDiff(monday, planningMonday(day)) / 7);
  };
  const dateControl = (!live || onAvailabilitySearch) ? <Popover>
    <PopoverTrigger asChild>
      <button className="desk-date" type="button"><CalendarSearch size={16} aria-hidden="true" />{fr ? "Vérifier une date" : "التحقق من تاريخ"}</button>
    </PopoverTrigger>
    <PopoverContent className="desk-date-panel" align="end" dir={fr ? "ltr" : "rtl"}>
      {!live ? <DemoAvailability lang={lang} now={now} /> : onAvailabilitySearch &&
        <DateAvailability today={planningWindow(new Date(now), 0).keys[0]} lang={lang} onApply={onAvailabilitySearch} />}
    </PopoverContent>
  </Popover> : null;
  const resizeLabel = wide ? (fr ? "Réduire le planning" : "تصغير التخطيط") : (fr ? "Planning pleine largeur" : "توسيع التخطيط");
  if (!allowed) return <section className="desk-plan" data-wide="true" aria-label={fr ? "Disponibilités" : "التوفر"}>
    <h2 className="sr-only">{fr ? "Disponibilités" : "التوفر"}</h2>
    <div className="desk-plan-tools">{dateControl}</div>
  </section>;
  return <section className="desk-plan" data-desk-target="fleet-planning-title" data-wide={wide || !byVehicle} aria-label={fr ? "Planning" : "التخطيط"}>
    <div className="desk-plan-tools">
      <div className="desk-switch" role="group" aria-label={fr ? "Vue du planning" : "عرض التخطيط"}>
        <button type="button" aria-pressed={byVehicle} onClick={() => setByVehicle(true)}>{fr ? "Par véhicule" : "حسب المركبة"}</button>
        <button type="button" aria-pressed={!byVehicle} onClick={() => setByVehicle(false)}>{fr ? "Par réservation" : "حسب الحجز"}</button>
      </div>
      {dateControl}
      {byVehicle && <button type="button" className="desk-resize" onClick={() => setWide(!wide)} title={resizeLabel} aria-label={resizeLabel}>
        {wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
      </button>}
    </div>
    {byVehicle ? <FleetPlanning week={week} onWeekChange={setWeek} now={now} lang={lang} live={live} allowed={allowed}
      onOpen={onOpenCalendar} onReserve={onReserve} onOpenReservation={onOpenReservation} />
      : <DashboardReservationPlanning weekDate={new Date(`${start}T12:00:00`)} onWeekChange={changeReservationWeek} now={now} lang={lang} live={live} allowed={allowed}
          refreshing={refreshing} onOpenReservation={onOpenReservation} />}
  </section>;
}
