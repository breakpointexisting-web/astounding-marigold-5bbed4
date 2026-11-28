"use client";

/* ============================================================
   VÉHICULES DISPONIBLES — réf. « Cars » (note d'image
   « Screenshot_…050459 »), adaptée à la gestion de flotte.
   ------------------------------------------------------------
   Données 100 % réelles : GET /api/vehicles?status=available
   (photos via /api/vehicles/[id]/image, tarifs véhicule →
   catégorie). Aucune donnée de démonstration, aucun véhicule
   inventé. Sur /cockpit (aperçu public, hors session), l'API
   répond 401 → l'écran bascule sur un état « aperçu » explicite,
   jamais sur du faux contenu.

   Composition (réf.) :
   · une BARRE DE FILTRES unique, arrondie, cellules à filets —
     Catégorie · Carburant · Boîte · Tri ;
   · une grille de CARTES VÉHICULE : photo centrée sur lavis,
     nom, année/carburant/boîte, tarif MAD/jour + statut ;
   · états obligatoires : chargement, erreur, hors session, vide.
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { LinkAction } from "@/components/shared/semantic-colors";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { Skeleton } from "@/components/ui/skeleton";
import { PlateBadge } from "./ck-primitives";
import { FUEL_TYPES, TRANSMISSION_TYPES } from "@/lib/constants";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";

type Category = {
  id: string;
  name: string;
  basePriceDay: number | null;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
};

type FleetVehicle = {
  id: string;
  brand: string;
  model: string;
  plate: string;
  year: number;
  color: string | null;
  fuelType: string;
  transmission: string;
  status: string;
  mileage: number;
  seats: number;
  updatedAt?: string | null;
  priceDay: number | null;
  category: Category | null;
};

type LoadState = "loading" | "ready" | "error" | "unauth";
type SortKey = "brand" | "price-asc" | "price-desc";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

function dailyPrice(vehicle: FleetVehicle): number | null {
  return vehicle.priceDay ?? vehicle.category?.basePriceDay ?? null;
}

export function AvailableFleet({
  lang,
  onOpenFleet,
}: {
  lang: Locale;
  onOpenFleet: () => void;
}) {
  const [state, setState] = React.useState<LoadState>("loading");
  const [vehicles, setVehicles] = React.useState<FleetVehicle[]>([]);
  const [categoryId, setCategoryId] = React.useState<string>("all");
  const [fuel, setFuel] = React.useState<string>("all");
  const [transmission, setTransmission] = React.useState<string>("all");
  const [sort, setSort] = React.useState<SortKey>("brand");

  const [retryNonce, setRetryNonce] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/vehicles?status=available", {
          credentials: "include",
          cache: "no-store",
        });
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          setState("unauth");
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as FleetVehicle[];
        if (cancelled) return;
        setVehicles(Array.isArray(data) ? data : []);
        setState("ready");
      } catch (error) {
        console.error("[available-fleet] chargement impossible", error);
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [retryNonce]);

  const categories = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const vehicle of vehicles) {
      if (vehicle.category?.id) map.set(vehicle.category.id, vehicle.category.name);
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name, "fr"),
    );
  }, [vehicles]);

  const fuels = React.useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.fuelType).filter(Boolean))).sort(),
    [vehicles],
  );
  const transmissions = React.useMemo(
    () => Array.from(new Set(vehicles.map((v) => v.transmission).filter(Boolean))).sort(),
    [vehicles],
  );

  const filtered = React.useMemo(() => {
    let list = vehicles.filter((vehicle) => {
      if (categoryId !== "all" && vehicle.category?.id !== categoryId) return false;
      if (fuel !== "all" && vehicle.fuelType !== fuel) return false;
      if (transmission !== "all" && vehicle.transmission !== transmission) return false;
      return true;
    });
    if (sort === "price-asc" || sort === "price-desc") {
      const dir = sort === "price-asc" ? 1 : -1;
      list = [...list].sort((a, b) => {
        const pa = dailyPrice(a);
        const pb = dailyPrice(b);
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1;
        if (pb === null) return -1;
        return (pa - pb) * dir;
      });
    }
    return list;
  }, [vehicles, categoryId, fuel, transmission, sort]);

  const shown = filtered.slice(0, 6);
  const filtersActive = categoryId !== "all" || fuel !== "all" || transmission !== "all" || sort !== "brand";
  const resetFilters = () => {
    setCategoryId("all");
    setFuel("all");
    setTransmission("all");
    setSort("brand");
  };

  return (
    <section aria-labelledby="ck-fleet-title" className="min-w-0">
      {/* ─────────── Barre de filtres (réf.) ─────────── */}
      <div
        role="group"
        aria-label={tr({ fr: "Filtrer la flotte disponible", ar: "تصفية الأسطول المتاح" }, lang)}
        className="grid grid-cols-2 gap-px overflow-hidden rounded-ck-lg border border-ck-line bg-ck-line sm:grid-cols-4"
      >
        <FilterCell
          label={tr({ fr: "Catégorie", ar: "الفئة" }, lang)}
          value={categoryId}
          onChange={setCategoryId}
          options={[
            { value: "all", label: tr({ fr: "Toutes", ar: "الكل" }, lang) },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <FilterCell
          label={tr({ fr: "Carburant", ar: "الوقود" }, lang)}
          value={fuel}
          onChange={setFuel}
          options={[
            { value: "all", label: tr({ fr: "Tous", ar: "الكل" }, lang) },
            ...fuels.map((f) => ({ value: f, label: FUEL_TYPES[f as keyof typeof FUEL_TYPES] ?? f })),
          ]}
        />
        <FilterCell
          label={tr({ fr: "Boîte", ar: "علبة السرعة" }, lang)}
          value={transmission}
          onChange={setTransmission}
          options={[
            { value: "all", label: tr({ fr: "Toutes", ar: "الكل" }, lang) },
            ...transmissions.map((t) => ({
              value: t,
              label: TRANSMISSION_TYPES[t as keyof typeof TRANSMISSION_TYPES] ?? t,
            })),
          ]}
        />
        <FilterCell
          label={tr({ fr: "Trier par", ar: "الترتيب" }, lang)}
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
          options={[
            { value: "brand", label: tr({ fr: "Marque A→Z", ar: "العلامة أ→ي" }, lang) },
            { value: "price-asc", label: tr({ fr: "Prix croissant", ar: "السعر تصاعدي" }, lang) },
            { value: "price-desc", label: tr({ fr: "Prix décroissant", ar: "السعر تنازلي" }, lang) },
          ]}
        />
      </div>

      {/* ─────────── En-tête de section (réf.) ─────────── */}
      <div className="mb-2 mt-3 flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 id="ck-fleet-title" className="ck-h2">
            {tr({ fr: "Véhicules disponibles", ar: "المركبات المتاحة" }, lang)}
          </h2>
          {state === "ready" ? (
            <span className="ck-num rounded-ck-xs bg-ck-sunken px-1.5 py-0.5 text-ck-meta font-semibold leading-none text-ck-muted">
              {filtered.length}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {filtersActive ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-8 items-center gap-1 rounded-ck-xs text-xs font-semibold text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
            >
              <AppIcon name="close" size="sm" />
              {tr({ fr: "Réinitialiser", ar: "إعادة الضبط" }, lang)}
            </button>
          ) : null}
          <LinkAction onClick={onOpenFleet}>
            {tr({ fr: "Toute la flotte", ar: "كل الأسطول" }, lang)}
          </LinkAction>
        </div>
      </div>

      {/* ─────────── États ─────────── */}
      {state === "loading" ? (
        <div className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2 2xl:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="ck-card overflow-hidden p-2.5">
              <Skeleton className="h-28 w-full rounded-ck-md lg:h-32" />
              <Skeleton className="mt-2.5 h-3.5 w-3/4" />
              <Skeleton className="mt-1.5 h-3 w-1/2" />
              <Skeleton className="mt-2 h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : state === "unauth" ? (
        <FleetNotice
          icon="vehicle"
          title={tr({ fr: "Aperçu hors session", ar: "معاينة دون اتصال" }, lang)}
          hint={tr(
            {
              fr: "Les véhicules réels de l’agence s’affichent ici une fois la session ouverte.",
              ar: "تُعرض هنا مركبات الوكالة الحقيقية بعد فتح الجلسة.",
            },
            lang,
          )}
        />
      ) : state === "error" ? (
        <FleetNotice
          icon="warning"
          title={tr({ fr: "La flotte n’a pas pu se charger", ar: "تعذر تحميل الأسطول" }, lang)}
          hint={tr(
            { fr: "Aucune donnée n’est perdue. Réessaie.", ar: "لم تُفقد أي بيانات. أعد المحاولة." },
            lang,
          )}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setState("loading");
                setRetryNonce((n) => n + 1);
              }}
            >
              <AppIcon name="refresh" size="sm" />
              {tr({ fr: "Réessayer", ar: "إعادة المحاولة" }, lang)}
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <FleetNotice
          icon="empty"
          title={tr({ fr: "Aucun véhicule ne correspond", ar: "لا مركبة مطابقة" }, lang)}
          hint={tr(
            {
              fr: vehicles.length === 0
                ? "Aucun véhicule disponible pour l’instant — tout est loué ou en maintenance."
                : "Élargis les filtres pour voir plus de véhicules.",
              ar: "وسّع المرشحات لرؤية المزيد من المركبات.",
            },
            lang,
          )}
          action={
            filtersActive ? (
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <AppIcon name="close" size="sm" />
                {tr({ fr: "Réinitialiser les filtres", ar: "إعادة ضبط المرشحات" }, lang)}
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={onOpenFleet}>
                <AppIcon name="fleet" size="sm" />
                {tr({ fr: "Ouvrir la flotte", ar: "فتح الأسطول" }, lang)}
              </Button>
            )
          }
        />
      ) : (
        /* ─────────── Grille de cartes (réf.) ─────────── */
        <ul className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2 2xl:grid-cols-3">
          {shown.map((vehicle) => (
            <VehicleCard key={vehicle.id} vehicle={vehicle} lang={lang} onOpen={onOpenFleet} />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------
   CELLULE DE FILTRE — libellé micro au-dessus de la valeur,
   fond lavis, chevron, jamais de gros cadre de formulaire.
   ------------------------------------------------------------------ */
function FilterCell({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="group relative block cursor-pointer bg-ck-sunken px-3 py-1.5 transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover focus-within:bg-ck-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/45 has-[:focus-visible]:ring-inset">
      <span className="ck-micro block">{label}</span>
      <span className="relative mt-0.5 flex items-center gap-1">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-full cursor-pointer appearance-none truncate bg-transparent pe-5 text-ck-sm font-semibold text-ck-ink focus:outline-none"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-ck-surface text-ck-ink">
              {option.label}
            </option>
          ))}
        </select>
        <AppIcon
          name="chevron-down"
          size="sm"
          className="pointer-events-none absolute end-0 shrink-0 text-ck-subtle"
        />
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------
   CARTE VÉHICULE — photo sur lavis, nom, ligne technique, tarif.
   Toute la carte est un bouton (cible ≥ 44 px, clavier + RTL).
   ------------------------------------------------------------------ */
function VehicleCard({
  vehicle,
  lang,
  onOpen,
}: {
  vehicle: FleetVehicle;
  lang: Locale;
  onOpen: () => void;
}) {
  const price = dailyPrice(vehicle);
  const fuelLabel = FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] ?? vehicle.fuelType;
  const transmissionLabel =
    TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] ?? vehicle.transmission;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`}
        className={cn(
          "group flex h-full w-full flex-col overflow-hidden rounded-ck-lg border border-ck-line bg-ck-surface text-start shadow-ck-1",
          "transition-[border-color,transform] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
          "[@media(hover:hover)_and_(pointer:fine)]:hover:border-ck-line-strong active:scale-[0.99]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2",
        )}
      >
        {/* Photo — zone lavis (claire) / tuile blanche (sombre),
            véhicule centré (réf.) */}
        <span className="relative block h-28 w-full overflow-hidden bg-ck-sunken min-[480px]:h-28 lg:h-28 xl:h-32 2xl:h-36 dark:bg-white">
          <VehicleImage
            vehicle={vehicle}
            alt={`${vehicle.brand} ${vehicle.model}`}
            /* `mix-blend-multiply` : les photos fond blanc se
               fondent dans le lavis au lieu d'afficher un cadre
               blanc opaque (le blanc × lavis = lavis). */
            className="absolute inset-0 h-full w-full object-contain p-2 mix-blend-multiply transition-transform duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.02] dark:mix-blend-normal"
            fallbackTextClassName="max-h-10 max-w-10"
          />
          <span className="absolute end-2 top-2 inline-flex h-5 items-center gap-1 rounded-ck-xs bg-ck-success-soft px-1.5 text-ck-micro font-semibold leading-none text-ck-success">
            <span className="size-1.5 rounded-full bg-ck-success-solid" aria-hidden="true" />
            {tr({ fr: "Disponible", ar: "متاحة" }, lang)}
          </span>
        </span>

        {/* Corps — nom · ligne technique · tarif */}
        <span className="flex w-full min-w-0 flex-1 flex-col gap-0.5 p-2.5">
          <span className="flex w-full items-baseline justify-between gap-2">
            <span className="min-w-0 truncate text-[13px] font-semibold text-ck-ink" title={`${vehicle.brand} ${vehicle.model}`}>
              {vehicle.brand} {vehicle.model}
            </span>
            <PlateBadge plate={vehicle.plate} compact className="shrink-0" />
          </span>
          <span className="w-full truncate text-ck-sm text-ck-muted">
            <span className="ck-num">{vehicle.year}</span>
            {" · "}
            {fuelLabel}
            {" · "}
            {transmissionLabel}
            {vehicle.color ? ` · ${vehicle.color}` : ""}
          </span>
          <span className="mt-auto flex w-full items-baseline justify-between gap-2 border-t border-ck-line/70 pt-1.5">
            <span className="min-w-0 truncate">
              {price !== null ? (
                <>
                  <span className="ck-num text-[15px] font-bold tracking-[-0.01em] text-ck-brand-ink" dir="ltr">
                    {formatMAD(price)}
                  </span>
                  <span className="ms-1 text-ck-sm font-medium text-ck-muted">
                    {tr({ fr: "/jour", ar: "/يوم" }, lang)}
                  </span>
                </>
              ) : (
                <span className="text-ck-sm text-ck-muted">{tr({ fr: "Tarif sur demande", ar: "السعر عند الطلب" }, lang)}</span>
              )}
            </span>
            <span className="ck-num shrink-0 text-ck-sm text-ck-muted">
              {lang === "fr" ? `${vehicle.seats} pl.` : `${vehicle.seats} مقاعد`}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

/* ------------------------------------------------------------------
   NOTICE D'ÉTAT — hors session, erreur, aucun résultat.
   ------------------------------------------------------------------ */
function FleetNotice({
  icon,
  title,
  hint,
  action,
}: {
  icon: "vehicle" | "warning" | "empty";
  title: string;
  hint: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-ck-lg border border-dashed border-ck-line-strong bg-ck-surface px-4 py-8 text-center">
      <span className="flex size-11 items-center justify-center rounded-ck-lg bg-ck-sunken text-ck-muted" aria-hidden="true">
        <AppIcon name={icon} size="lg" />
      </span>
      <p className="text-ck-sm font-semibold text-ck-ink">{title}</p>
      <p className="max-w-[42ch] text-ck-sm text-ck-muted">{hint}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
