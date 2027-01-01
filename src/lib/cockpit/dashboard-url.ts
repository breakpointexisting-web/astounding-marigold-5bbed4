"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseDashboardPeriod } from "./dashboard-period";
import type { DashboardPeriodKey } from "./dashboard-types";

export type DashboardActionFilter =
  | "all"
  | "urgent"
  | "watch"
  | "critical"
  | "late"
  | "unpaid"
  | "due"
  | "maintenance";

export type DashboardMovementTab = "timeline" | "departures" | "returns" | "overdueReturns";

export interface DashboardUrlState {
  view:"summary"|"finance";
  period: DashboardPeriodKey;
  brand: string;
  category: string;
  sort: "brand" | "price-asc" | "price-desc";
  actions: DashboardActionFilter;
  movements: DashboardMovementTab;
  today: boolean;
}

const ACTION_FILTERS = new Set<DashboardActionFilter>([
  "all",
  "urgent",
  "watch",
  "critical",
  "late",
  "unpaid",
  "due",
  "maintenance",
]);

const MOVEMENT_TABS = new Set<DashboardMovementTab>([
  "timeline",
  "departures",
  "returns",
  "overdueReturns",
]);

const defaults: DashboardUrlState = {
  view:"summary", period: "week",
  brand: "all",
  category: "all",
  sort: "brand",
  actions: "all",
  movements: "timeline",
  today: true,
};

const keys = ["view","period", "brand", "category", "sort", "actions", "movements", "today"] as const;
const changeEvent = "dashboard-url-change";

export function parseActionFilter(raw: string | null): DashboardActionFilter {
  return raw && ACTION_FILTERS.has(raw as DashboardActionFilter)
    ? (raw as DashboardActionFilter)
    : defaults.actions;
}

export function parseMovementTab(raw: string | null): DashboardMovementTab {
  return raw && MOVEMENT_TABS.has(raw as DashboardMovementTab)
    ? (raw as DashboardMovementTab)
    : defaults.movements;
}

function parse(params: URLSearchParams): DashboardUrlState {
  const sort = params.get("sort");
  return {
    view:params.get("view")==="finance"?"finance":"summary",
    period: params.has("period") ? parseDashboardPeriod(params.get("period")) : defaults.period,
    brand: params.get("brand") || defaults.brand,
    category: params.get("category") || defaults.category,
    sort: sort === "price-asc" || sort === "price-desc" ? sort : defaults.sort,
    actions: parseActionFilter(params.get("actions")),
    movements: parseMovementTab(params.get("movements")),
    today: params.get("today") !== "0",
  };
}

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener("popstate", notify);
  };
}

const serverSearch = () => "";
const browserSearch = () => window.location.search;

export function useDashboardUrl(): DashboardUrlState {
  const search = useSyncExternalStore(subscribe, browserSearch, serverSearch);
  return useMemo(() => parse(new URLSearchParams(search)), [search]);
}

export function updateDashboardUrl(
  patch: Partial<DashboardUrlState>,
  options?: { replace?: boolean },
): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const current = parse(url.searchParams);
  let changed = false;
  for (const key of keys) {
    const value = patch[key];
    if (value === undefined) continue;
    if (key === "today") {
      const nextBool = Boolean(value);
      if (current.today !== nextBool) changed = true;
      if (nextBool) url.searchParams.delete(key);
      else url.searchParams.set(key, "0");
      continue;
    }
    const next = value || defaults[key];
    if (current[key] !== next) changed = true;
    if (next === defaults[key]) url.searchParams.delete(key);
    else url.searchParams.set(key, String(next));
  }
  if (!changed) return;
  if (options?.replace) window.history.replaceState(window.history.state, "", url);
  else window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(changeEvent));
}

export function resetDashboardUrl(): void {
  updateDashboardUrl(defaults);
}
