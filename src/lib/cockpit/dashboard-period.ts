import { ajouterJours, cleJour, decalageMaroc, instantEnMaroc, jourCivilMaroc, type JourCivil } from "../date-maroc";
import type { DashboardPeriodKey, DashboardSnapshot, PlanningDay } from "./dashboard-types";

export function parseDashboardPeriod(key: string | null): DashboardPeriodKey {
  return key === "previous" || key === "week" ? key : "month";
}

/** Les fenêtres sont semi-ouvertes et ne se chevauchent pas. */
type Window = { gte: Date; lt: Date };

function atSameLocalTime(day: JourCivil, now: Date): Date {
  const local = new Date(now.getTime() + decalageMaroc(now));
  return instantEnMaroc(day, local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds());
}

export function dashboardPeriod(now: Date, key: DashboardPeriodKey = "month") {
  const today = jourCivilMaroc(now);
  let current: Window;
  let reference: Window;
  let label: DashboardSnapshot["period"]["label"];
  let compareLabel: typeof label;
  if (key === "week") {
    // Sept dates civiles marocaines, avec une journée partielle comparable.
    current = { gte: instantEnMaroc(ajouterJours(today, -6)), lt: now };
    reference = { gte: instantEnMaroc(ajouterJours(today, -13)), lt: atSameLocalTime(ajouterJours(today, -7), now) };
    label = { fr: "7 derniers jours", ar: "آخر 7 أيام" };
    compareLabel = { fr: "vs les 7 jours précédents", ar: "مقابل الأيام السبعة السابقة" };
  } else {
    const first = { ...today, jour: 1 };
    const lastOfPrevious = ajouterJours(first, -1);
    const previousFirst = { ...lastOfPrevious, jour: 1 };
    const start = instantEnMaroc(first);
    const previousStart = instantEnMaroc(previousFirst);
    if (key === "previous") {
      current = { gte: previousStart, lt: start };
      reference = { gte: instantEnMaroc({ ...ajouterJours(previousFirst, -1), jour: 1 }), lt: previousStart };
      label = { fr: "Mois dernier", ar: "الشهر الماضي" };
      compareLabel = { fr: "vs le mois complet précédent", ar: "مقابل الشهر الكامل الذي سبقه" };
    } else {
      const capped = today.jour > lastOfPrevious.jour;
      current = { gte: start, lt: now };
      reference = { gte: previousStart, lt: capped ? start : atSameLocalTime({ ...previousFirst, jour: today.jour }, now) };
      label = { fr: "Mois en cours", ar: "الشهر الجاري" };
      compareLabel = capped
        ? { fr: "vs le mois dernier complet", ar: "مقابل الشهر الماضي كاملاً" }
        : { fr: "vs le mois dernier à date", ar: "مقابل نفس الفترة من الشهر الماضي" };
    }
  }
  return { current, reference, compareLabel, period: { key, from: current.gte.toISOString(), to: current.lt.toISOString(), label } };
}

export function todayWindow(now: Date): Window {
  const today = jourCivilMaroc(now);
  return { gte: instantEnMaroc(today), lt: instantEnMaroc(ajouterJours(today, 1)) };
}

function civilStamp(day: JourCivil) {
  return Date.UTC(day.annee, day.mois - 1, day.jour);
}

/** Écart de dates civiles, même lorsqu'un jour local dure 23 ou 25 heures. */
export function daysDiff(from: Date, to: Date): number {
  return (civilStamp(jourCivilMaroc(to)) - civilStamp(jourCivilMaroc(from))) / 86_400_000;
}

const DAYS_FR = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function planningDays(now: Date): PlanningDay[] {
  const today = jourCivilMaroc(now);
  return Array.from({ length: 7 }, (_, index) => {
    const day = ajouterJours(today, index);
    const weekday = new Date(civilStamp(day)).getUTCDay();
    return {
      key: cleJour(day), short: { fr: `${DAYS_FR[weekday]} ${day.jour}`, ar: `${DAYS_AR[weekday]} ${day.jour}` },
      today: index === 0, off: weekday === 0 || weekday === 6,
    };
  });
}
