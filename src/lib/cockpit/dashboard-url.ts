"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseDashboardPeriod } from "./dashboard-period";
import type { DashboardPeriodKey } from "./dashboard-types";

export interface DashboardUrlState {
  period: DashboardPeriodKey;
  brand: string;
  category: string;
  sort: "brand" | "price-asc" | "price-desc";
}

const defaults: DashboardUrlState = { period: "month", brand: "all", category: "all", sort: "brand" };
const keys = ["period", "brand", "category", "sort"] as const;
const changeEvent = "dashboard-url-change";

function parse(params: URLSearchParams): DashboardUrlState {
  const sort = params.get("sort");
  return {
    period: parseDashboardPeriod(params.get("period")),
    brand: params.get("brand") || defaults.brand,
    category: params.get("category") || defaults.category,
    sort: sort === "price-asc" || sort === "price-desc" ? sort : defaults.sort,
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

export function updateDashboardUrl(patch: Partial<DashboardUrlState>): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const current = parse(url.searchParams);
  let changed = false;
  for (const key of keys) {
    const value = patch[key];
    if (value === undefined) continue;
    const next = value || defaults[key];
    if (current[key] !== next) changed = true;
    if (next === defaults[key]) url.searchParams.delete(key);
    else url.searchParams.set(key, next);
  }
  if (!changed) return;
  window.history.pushState(null, "", url);
  window.dispatchEvent(new Event(changeEvent));
}

export function resetDashboardUrl(): void {
  updateDashboardUrl(defaults);
}
