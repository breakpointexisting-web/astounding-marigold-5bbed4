"use client";

/* ------------------------------------------------------------------
   CALENDRIER — VUE MOBILE (< lg).
   Refonte visuelle uniquement : aucune nouvelle requête, aucune nouvelle
   librairie. Toutes les données (events, blocks, rows) et fonctions de
   calcul (getEventsForDay, getBlocksForDay, barTone, setSelectedDay, …)
   sont injectées par <CalendarView /> — ce composant ne fait que les
   présenter différemment pour un écran étroit :
     - un sélecteur de jour en bandeau de 7 jours (+ grille mensuelle) ;
     - une vue « Agenda » : Départs / Retours / En cours du jour choisi ;
     - une vue « Véhicules » : disponibilité de chaque véhicule ce jour-là.
   Cliquer sur une carte « Agenda » déclenche exactement le même handler
   que cliquer sur une barre de la frise desktop : setSelectedDay(day).
   ------------------------------------------------------------------ */

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ajouterJours, dateDuJourMaroc, instantEnMaroc, jourCivilMaroc, FUSEAU_MAROC } from "@/lib/date-maroc";
import { RESERVATION_STATUS, VEHICLE_STATUS } from "@/lib/constants";
import { StatusBadge, StatusChip } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { AppIcon } from "@/components/shared/app-icon";
import { useI18n } from "@/lib/i18n";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { shiftContinuousCalendarWindow } from "@/lib/calendar-planning-layout";

export interface MobileVehicle {
  brand: string;
  model: string;
  plate: string;
}

export interface MobileImmobilisationBlock {
  id: string;
  reference: string;
  startDate: string;
  endDate: string;
  openEnded: boolean;
  active: boolean;
  vehicle: MobileVehicle;
}

export interface MobileCalEvent {
  id: string;
  reference: string;
  status: string;
  startDate: string;
  endDate: string;
  days: number;
  totalTTC: number;
  paymentStatus: string;
  vehicle: MobileVehicle;
  client: { name: string };
}

export interface MobileVehicleRow {
  plate: string;
  brand: string;
  model: string;
  events: MobileCalEvent[];
  blocks: MobileImmobilisationBlock[];
}

interface CalendarMobileProps {
  tx: (fr: string, ar: string) => string;
  ar: boolean;
  rows: MobileVehicleRow[];
  year: number;
  month: number;
  daysInMonth: number;
  currentDate: Date;
  setCurrentDate: (d: Date) => void;
  onToday: () => void;
  setSelectedDay: (d: number | null) => void;
  onSelectEvent: (event: MobileCalEvent, day: number) => void;
  showTimeline: boolean;
  onShowTimeline: (show: boolean) => void;
  getEventsForDay: (day: number) => MobileCalEvent[];
  getBlocksForDay: (day: number) => MobileImmobilisationBlock[];
  barTone: (e: MobileCalEvent) => string;
}

type MobileTab = "agenda" | "vehicles";

export function CalendarMobile({
  tx,
  ar,
  rows,
  year,
  month,
  daysInMonth,
  currentDate,
  setCurrentDate,
  onToday,
  setSelectedDay,
  onSelectEvent,
  showTimeline,
  onShowTimeline,
  getEventsForDay,
  getBlocksForDay,
  barTone,
}: CalendarMobileProps) {
  const locale = ar ? "ar-MA" : "fr-FR";
  const weekdayShortFmt = new Intl.DateTimeFormat(locale, { weekday: ar ? "narrow" : "short" });
  const fullDayFmt = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const shortDateFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: FUSEAU_MAROC });
  const monthShortFmt = new Intl.DateTimeFormat(locale, { month: "short" });
  const timeFmt = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: FUSEAU_MAROC });

  const today = jourCivilMaroc(new Date());
  const isToday = (day: number) => {
    const d = new Date(Date.UTC(year, month, day));
    return today.annee === d.getUTCFullYear() && today.mois === d.getUTCMonth() + 1 && today.jour === d.getUTCDate();
  };

  const [tab, setTab] = useState<MobileTab>("agenda");
  const [monthSheetOpen, setMonthSheetOpen] = useState(false);

  // Une semaine reste continue au changement de mois.
  const anchorDay = currentDate.getDate();
  const weekDays = Array.from({ length: 7 }, (_, i) => anchorDay + i);
  const firstOfWindow = weekDays[0] ?? 1;

  // Jour choisi dans le bandeau. Si la fenêtre change (navigation semaine /
  // sélection dans la grille mensuelle) et que ce jour n'y figure plus plus,
  // on retombe sur le premier jour visible — jamais de jour hors écran,
  // sans effet ni rendu supplémentaire (calcul dérivé au rendu).
  const [selectedDayAgendaState, setSelectedDayAgenda] = useState<number>(firstOfWindow);
  const selectedDayAgenda = weekDays.includes(selectedDayAgendaState) ? selectedDayAgendaState : firstOfWindow;

  const goPrevWeek = () => setCurrentDate(shiftContinuousCalendarWindow(currentDate, 7, -1));
  const goNextWeek = () => setCurrentDate(shiftContinuousCalendarWindow(currentDate, 7, 1));

  const weekEnd = new Date(year, month, weekDays[6], 12);
  const headerLabel = `${anchorDay} ${monthShortFmt.format(currentDate)} – ${weekEnd.getDate()} ${monthShortFmt.format(weekEnd)} ${weekEnd.getFullYear()}`;

  // Jusqu'à 3 pastilles par jour, couleur identique aux barres de la frise.
  const dotsForDay = (day: number): string[] => {
    const dayEvents = getEventsForDay(day);
    const dayBlocks = getBlocksForDay(day);
    const eventDots = dayEvents.map((e) => barTone(e).split(" ")[0]);
    const blockDots = dayBlocks.map(() => "calendar-tone-maintenance");
    return [...blockDots, ...eventDots].slice(0, 3);
  };

  // --- Détail du jour sélectionné : Départs / Retours / En cours -------
  const dayEvents = getEventsForDay(selectedDayAgenda);
  const normalizedDay = new Date(Date.UTC(year, month, selectedDayAgenda));
  const dayKey = `${normalizedDay.getUTCFullYear()}-${String(normalizedDay.getUTCMonth() + 1).padStart(2, "0")}-${String(normalizedDay.getUTCDate()).padStart(2, "0")}`;
  const isSameCalendarDay = (iso: string) => dateDuJourMaroc(new Date(iso)) === dayKey;
  const departures = dayEvents.filter((e) => isSameCalendarDay(e.startDate)).sort((a, b) => +new Date(a.startDate) - +new Date(b.startDate));
  const returns = dayEvents.filter((e) => isSameCalendarDay(e.endDate)).sort((a, b) => +new Date(a.endDate) - +new Date(b.endDate));
  const spanning = dayEvents.filter((e) => !isSameCalendarDay(e.startDate) && !isSameCalendarDay(e.endDate));
  const ongoing = spanning.filter(e => e.status === "active");
  const otherBookings = spanning.filter(e => e.status !== "active");
  const dayBlocks = getBlocksForDay(selectedDayAgenda);
  const noMovement = departures.length === 0 && returns.length === 0 && spanning.length === 0 && dayBlocks.length === 0;

  // --- Vue « Véhicules » : disponibilité au jour sélectionné -----------
  const dayEventIds = new Set(dayEvents.map((e) => e.id));
  const dayBlockIds = new Set(dayBlocks.map((b) => b.id));
  const dayEndOfSelected = new Date(instantEnMaroc(ajouterJours({ annee: normalizedDay.getUTCFullYear(), mois: normalizedDay.getUTCMonth() + 1, jour: normalizedDay.getUTCDate() }, 1)).getTime() - 1);

  return (
    <div className="calendar-mobile flex min-w-0 flex-col gap-3 lg:hidden">
      {/* b. Contrôle de vue — Agenda / Véhicules */}
      <div className="calendar-mobile-tabs flex items-center gap-1 rounded-full bg-surface-hover p-1" role="group" aria-label={tx("Vue du calendrier", "عرض التقويم")}>
        <button
          type="button"
          onClick={() => { setTab("agenda"); onShowTimeline(false); }}
          aria-pressed={!showTimeline && tab === "agenda"}
          className={cn(
            "min-h-11 flex-1 rounded-full text-sm font-semibold transition-colors",
            !showTimeline && tab === "agenda" ? "bg-surface-card text-ink shadow-sm dark:shadow-none" : "text-ck-muted"
          )}
        >
          {tx("Agenda", "الأجندة")}
        </button>
        <button
          type="button"
          onClick={() => { setTab("vehicles"); onShowTimeline(false); }}
          aria-pressed={!showTimeline && tab === "vehicles"}
          className={cn(
            "min-h-11 flex-1 rounded-full text-sm font-semibold transition-colors",
            !showTimeline && tab === "vehicles" ? "bg-surface-card text-ink shadow-sm dark:shadow-none" : "text-ck-muted"
          )}
        >
          {tx("Véhicules", "المركبات")}
        </button>
        <button type="button" onClick={() => onShowTimeline(true)} aria-pressed={showTimeline}
          className={cn("min-h-11 flex-1 rounded-full text-sm font-semibold", showTimeline ? "bg-surface-card text-ink shadow-sm dark:shadow-none" : "text-ck-muted")}>
          {tx("Planning", "الجدول")}
        </button>
      </div>

      {/* Sélecteur de jour — visible au-dessus des deux vues */}
      <div className="calendar-mobile-dates flex flex-col gap-2">
        <div className="calendar-mobile-navigation flex items-center justify-between gap-2">
          <div className="calendar-mobile-range flex min-w-0 items-center gap-1">
            <button
              type="button"
              aria-label={tx("Semaine précédente", "الأسبوع السابق")}
              onClick={goPrevWeek}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ck-muted active:bg-surface-hover"
            >
              <AppIcon name="chevron-left" size="sm" />
            </button>
            <span className="min-w-0 text-center text-sm font-semibold tabular-nums text-ink">{headerLabel}</span>
            <button
              type="button"
              aria-label={tx("Semaine suivante", "الأسبوع التالي")}
              onClick={goNextWeek}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ck-muted active:bg-surface-hover"
            >
              <AppIcon name="chevron-right" size="sm" />
            </button>
          </div>
          <div className="calendar-mobile-actions flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToday}
              className="calendar-mobile-today flex h-11 items-center rounded-full border border-line bg-surface-card px-3 text-xs font-semibold text-ink active:bg-surface-hover"
            >
              {tx("Aujourd'hui", "اليوم")}
            </button>
            <button
              type="button"
              aria-label={tx("Ouvrir le calendrier mensuel", "فتح التقويم الشهري")}
              onClick={() => setMonthSheetOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ck-muted active:bg-surface-hover"
            >
              <AppIcon name="calendar" size="sm" />
            </button>
          </div>
        </div>

        {/* Bandeau de 7 jours */}
        <div className="grid grid-cols-7 gap-1">
          {weekDays.map((d) => {
            const selected = d === selectedDayAgenda;
            const todayDot = isToday(d);
            const dots = dotsForDay(d);
            return (
              <button
                type="button"
                key={d}
                onClick={() => setSelectedDayAgenda(d)}
                aria-label={fullDayFmt.format(new Date(year, month, d))}
                aria-current={selected ? "date" : undefined}
                className={cn(
                  "flex min-h-14 min-w-11 flex-col items-center justify-center gap-1 rounded-card py-1.5 transition-colors",
                  selected ? "calendar-selected-date bg-ink text-ck-on-ink" : "text-ink hover:bg-surface-hover",
                  !selected && todayDot && "ring-2 ring-ink"
                )}
              >
                <span className={cn("text-ck-micro font-semibold", selected ? "text-ck-on-ink" : "text-ck-muted")}>
                  {weekdayShortFmt.format(new Date(year, month, d))}
                </span>
                <span className="text-sm font-semibold tabular-nums">{new Date(year, month, d).getDate()}</span>
                <span className="flex h-1.5 items-center gap-0.5">
                  {dots.map((dot, i) => (
                    <span key={i} className={cn("h-1.5 w-1.5 rounded-full", selected ? "bg-ck-on-ink/80" : dot)} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* c. Vue Agenda */}
      {!showTimeline && tab === "agenda" && (
        <div className="flex flex-col gap-4">
          {noMovement ? (
            <EmptyState icon="calendar" title={tx("Aucun mouvement ce jour", "لا حركة في هذا اليوم")} compact />
          ) : (
            <>
              <AgendaSection
                title={tx("Départs", "المغادرات")}
                count={departures.length}
                items={departures}
                kind="start"
                barTone={barTone}
                shortDateFmt={shortDateFmt}
                timeFmt={timeFmt}
                onSelect={(event) => onSelectEvent(event, selectedDayAgenda)}
              />
              <AgendaSection
                title={tx("Retours", "العودات")}
                count={returns.length}
                items={returns}
                kind="end"
                barTone={barTone}
                shortDateFmt={shortDateFmt}
                timeFmt={timeFmt}
                onSelect={(event) => onSelectEvent(event, selectedDayAgenda)}
              />
              <AgendaSection
                title={tx("En cours", "جارية")}
                count={ongoing.length}
                items={ongoing}
                kind="none"
                barTone={barTone}
                shortDateFmt={shortDateFmt}
                timeFmt={timeFmt}
                onSelect={(event) => onSelectEvent(event, selectedDayAgenda)}
              />
              {otherBookings.length > 0 && <AgendaSection
                title={tx("Autres dossiers sur cette date", "ملفات أخرى في هذا اليوم")}
                count={otherBookings.length} items={otherBookings} kind="none" barTone={barTone}
                shortDateFmt={shortDateFmt} timeFmt={timeFmt}
                onSelect={(event) => onSelectEvent(event, selectedDayAgenda)}
              />}
              {dayBlocks.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="h-eyebrow">{tx("Immobilisations", "توقف المركبات")} ({dayBlocks.length})</p>
                  {dayBlocks.map((b) => (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() => setSelectedDay(selectedDayAgenda)}
                      className="calendar-agenda-card flex items-start justify-between gap-3 rounded-card border border-line bg-surface-card p-4 text-start active:bg-surface-hover"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">
                          {b.vehicle.brand} {b.vehicle.model} <bdi><PlateBadge plate={b.vehicle.plate} compact className="ms-1 align-middle" /></bdi>
                        </p>
                        <p className="mt-1 text-sm tabular-nums text-ck-muted" dir="ltr">
                          {shortDateFmt.format(new Date(b.startDate))} → {b.openEnded ? tx("indéterminée", "غير محددة") : shortDateFmt.format(new Date(b.endDate))}
                        </p>
                        <span className="mt-1 inline-flex items-center gap-1 text-xs text-ck-muted">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-solid" aria-hidden="true" />
                          <AppIcon name="warning" size="sm" />
                          {tx("Immobilisé", "متوقفة")}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* d. Vue Véhicules */}
      {!showTimeline && tab === "vehicles" && (
        <div className="flex flex-col gap-2">
          {rows.length === 0 ? (
            <EmptyState icon="vehicle" title={tx("Aucun véhicule sur cette période", "لا مركبات في هذه الفترة")} compact />
          ) : (
            rows.map((row) => {
              const activeBlock = row.blocks.find((b) => dayBlockIds.has(b.id));
              const activeEvent = row.events.find((e) => dayEventIds.has(e.id) && e.status !== "cancelled");

              if (activeBlock) {
                return (
                  <Card key={row.plate} className="calendar-mobile-vehicle flex flex-row items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {row.brand} {row.model} <bdi><PlateBadge plate={row.plate} compact className="ms-1 align-middle" /></bdi>
                      </p>
                      <p className="mt-0.5 text-sm text-ck-muted" dir="ltr">
                        {tx("jusqu'au", "حتى")} {activeBlock.openEnded ? tx("durée indéterminée", "مدة غير محددة") : shortDateFmt.format(new Date(activeBlock.endDate))}
                      </p>
                    </div>
                    <StatusChip tone={VEHICLE_STATUS.out_of_service.color} label={tx("Immobilisé", "متوقفة")} />
                  </Card>
                );
              }

              if (activeEvent) {
                return (
                  <Card key={row.plate} className="calendar-mobile-vehicle flex flex-row items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {row.brand} {row.model} <bdi><PlateBadge plate={row.plate} compact className="ms-1 align-middle" /></bdi>
                      </p>
                      <p className="mt-0.5 truncate text-sm text-ck-muted">{activeEvent.client.name}</p>
                      <p className="mt-0.5 text-sm text-ck-muted">
                        {tx("jusqu'au", "حتى")} {shortDateFmt.format(new Date(activeEvent.endDate))}
                      </p>
                    </div>
                    <StatusBadge tone="info" label={activeEvent.status === "active" ? VEHICLE_STATUS.rented.label : tx("Réservation", "حجز")} />
                  </Card>
                );
              }

              const next = row.events
                .filter((e) => e.status !== "cancelled" && new Date(e.startDate) > dayEndOfSelected)
                .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())[0];

              return (
                <Card key={row.plate} className="calendar-mobile-vehicle flex flex-row items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {row.brand} {row.model} <bdi><PlateBadge plate={row.plate} compact className="ms-1 align-middle" /></bdi>
                    </p>
                    <p className="mt-0.5 text-sm text-ck-muted">
                      {next
                        ? `${tx("Prochaine réservation le", "الحجز القادم بتاريخ")} ${shortDateFmt.format(new Date(next.startDate))}`
                        : tx("Aucune réservation à venir", "لا حجز قادم")}
                    </p>
                  </div>
                  <StatusChip tone={VEHICLE_STATUS.available.color} label={tx("Aucun événement", "لا أحداث")} />
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Grille mensuelle — bottom sheet */}
      <Sheet open={monthSheetOpen} onOpenChange={setMonthSheetOpen}>
        <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
          <SheetHeader className="text-start">
            <SheetTitle className="text-sm">
              {new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(year, month, 1))}
            </SheetTitle>
          </SheetHeader>
          <MonthGrid
            year={year}
            month={month}
            daysInMonth={daysInMonth}
            locale={locale}
            selectedDay={selectedDayAgenda}
            isToday={isToday}
            dotsForDay={dotsForDay}
            onPick={(d) => {
              setCurrentDate(new Date(year, month, d));
              setSelectedDayAgenda(d);
              setMonthSheetOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------
   Section Agenda (Départs / Retours / En cours) — titre + compteur +
   cartes. `kind` indique quelle heure afficher (départ, retour ou
   aucune pour les locations en cours).
   ------------------------------------------------------------------ */
function AgendaSection({
  title,
  count,
  items,
  kind,
  barTone,
  shortDateFmt,
  timeFmt,
  onSelect,
}: {
  title: string;
  count: number;
  items: MobileCalEvent[];
  kind: "start" | "end" | "none";
  barTone: (e: MobileCalEvent) => string;
  shortDateFmt: Intl.DateTimeFormat;
  timeFmt: Intl.DateTimeFormat;
  onSelect: (event: MobileCalEvent) => void;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="flex flex-col gap-2">
      <p className="h-eyebrow">
        {title} ({count})
      </p>
      {items.map((e) => {
        const toneClass = barTone(e).split(" ")[0];
        const key = `rstatus.${e.status}`;
        const translation = t(key);
        const statusLabel = translation === key
          ? RESERVATION_STATUS[e.status as keyof typeof RESERVATION_STATUS]?.label ?? e.status
          : translation;
        // The parent already resolves overdue styling via its existing rule.
        const overdue = toneClass === "calendar-tone-danger" && e.status !== "no_show";
        const timeLabel = kind === "start" ? timeFmt.format(new Date(e.startDate)) : kind === "end" ? timeFmt.format(new Date(e.endDate)) : null;
        return (
          <button
            type="button"
            key={e.id}
            onClick={() => onSelect(e)}
            className="calendar-agenda-card flex items-start justify-between gap-3 rounded-card border border-line bg-surface-card p-4 text-start transition-colors active:bg-surface-hover"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">
                {e.vehicle.brand} {e.vehicle.model} <bdi><PlateBadge plate={e.vehicle.plate} compact className="ms-1 align-middle" /></bdi>
              </p>
              <p className="mt-0.5 truncate text-sm text-ck-muted">{e.client.name}</p>
              <p className="mt-1 text-sm tabular-nums text-ck-muted">
                <bdi dir="ltr">{shortDateFmt.format(new Date(e.startDate))} → {shortDateFmt.format(new Date(e.endDate))}</bdi>
                {" · "}<bdi>{e.days} {lang === "ar" ? "يوم" : "j"}</bdi>
              </p>
              {timeLabel && (
                <p className="mt-0.5 text-xs tabular-nums text-ck-muted" dir="ltr">
                  {timeLabel}
                </p>
              )}
              <span className="mt-1 inline-flex items-center gap-1 text-xs text-ck-muted">
                <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", toneClass)} aria-hidden="true" />
                <AppIcon name={overdue || e.status === "no_show" ? "danger" : "info"} size="sm" />
                {overdue ? (lang === "ar" ? "متأخرة" : "En retard") + " · " : ""}{statusLabel}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------
   Grille mensuelle (bottom sheet) — 7 colonnes, points sous les jours
   occupés, clic = sélection + fermeture.
   ------------------------------------------------------------------ */
function MonthGrid({
  year,
  month,
  daysInMonth,
  locale,
  selectedDay,
  isToday,
  dotsForDay,
  onPick,
}: {
  year: number;
  month: number;
  daysInMonth: number;
  locale: string;
  selectedDay: number;
  isToday: (day: number) => boolean;
  dotsForDay: (day: number) => string[];
  onPick: (day: number) => void;
}) {
  // Lundi de référence (2026-01-05) pour générer les 7 initiales de jour,
  // indépendamment du mois affiché.
  const weekdayShortFmt = new Intl.DateTimeFormat(locale, { weekday: locale.startsWith("ar") ? "narrow" : "short" });
  const refMonday = new Date(2026, 0, 5);
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => weekdayShortFmt.format(new Date(refMonday.getFullYear(), refMonday.getMonth(), refMonday.getDate() + i)));

  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // 0 = lundi
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <div className="px-4 pb-6">
      <div className="grid grid-cols-7 gap-1 text-center text-ck-micro font-semibold text-ck-subtle">
        {weekdayLabels.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <span key={`empty-${i}`} />;
          const dots = dotsForDay(d);
          const selected = d === selectedDay;
          const todayDot = isToday(d);
          return (
            <button
              type="button"
              key={d}
              onClick={() => onPick(d)}
              aria-current={selected ? "date" : undefined}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-sm font-medium transition-colors",
                selected ? "calendar-selected-date bg-ink text-ck-on-ink" : "text-ink hover:bg-surface-hover",
                !selected && todayDot && "ring-2 ring-ink"
              )}
            >
              <span className="tabular-nums">{d}</span>
              <span className="flex h-1.5 items-center gap-0.5">
                {dots.map((dot, j) => (
                  <span key={j} className={cn("h-1.5 w-1.5 rounded-full", selected ? "bg-ck-on-ink/80" : dot)} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
