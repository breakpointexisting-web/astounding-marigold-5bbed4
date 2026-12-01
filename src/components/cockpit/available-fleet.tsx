"use client";

import * as React from "react";
import { AppIcon } from "@/components/shared/app-icon";
import { LinkAction } from "@/components/shared/semantic-colors";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FUEL_TYPES, TRANSMISSION_TYPES } from "@/lib/constants";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { updateDashboardUrl, useDashboardUrl } from "@/lib/cockpit/dashboard-url";
import { catalogueDefaults, dailyPrice, demoCatalogue, loadLiveCatalogue, selectCatalogue, type CatalogueResult, type CatalogueVehicle } from "@/lib/cockpit/fleet-catalogue";
import { PlateBadge } from "./ck-primitives";

type AvailableFleetProps = {
  lang: Locale;
  demo?: boolean;
  onOpenFleet?: () => void;
  onReserveVehicle?: (id: string) => void;
};

// Keep the protected request in a separate subtree: it cannot run in a public preview.
export function AvailableFleet({ lang, demo = false, onOpenFleet, onReserveVehicle }: AvailableFleetProps) {
  return (
    <section aria-labelledby="ck-fleet-title" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 id="ck-fleet-title" className="ck-h2">{lang === "fr" ? "Véhicules disponibles" : "المركبات المتاحة"}</h2>
          {demo && <p className="mt-1 text-ck-sm text-ck-muted">{lang === "fr" ? "Catalogue de démonstration · véhicules et tarifs fictifs" : "كتالوج تجريبي · المركبات والأسعار افتراضية"}</p>}
        </div>
        {onOpenFleet && <LinkAction onClick={onOpenFleet}>{lang === "fr" ? "Toute la flotte" : "كل الأسطول"}</LinkAction>}
      </div>
      {demo
        ? <Catalogue lang={lang} vehicles={demoCatalogue} demo />
        : <LiveCatalogue lang={lang} onReserveVehicle={onReserveVehicle} />}
    </section>
  );
}

function LiveCatalogue({ lang, onReserveVehicle }: Pick<AvailableFleetProps, "lang" | "onReserveVehicle">) {
  const [result, setResult] = React.useState<CatalogueResult | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    const controller = new AbortController();
    void loadLiveCatalogue(controller.signal).then(next => {
      if (!controller.signal.aborted) setResult(next);
    });
    return () => controller.abort();
  }, [attempt]);

  if (!result) return (
    <div role="status">
      <span className="sr-only">{lang === "fr" ? "Chargement des véhicules" : "جارٍ تحميل المركبات"}</span>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" aria-hidden="true">
        {[0, 1].map(i => <Skeleton key={i} className="h-32 w-full rounded-ck-md" />)}
      </div>
    </div>
  );
  if (result.kind === "unauthorized") return <FleetNotice title={lang === "fr" ? "Accès au catalogue non autorisé" : "لا تملك صلاحية عرض الكتالوج"} hint={lang === "fr" ? "Vérifiez votre session et vos droits d’accès." : "تحقّق من جلسة الدخول وصلاحيات الوصول."} />;
  if (result.kind === "error") return (
    <FleetNotice title={lang === "fr" ? "Impossible de charger le catalogue" : "تعذّر تحميل الكتالوج"} hint={lang === "fr" ? "La disponibilité des véhicules n’a pas pu être vérifiée." : "تعذّر التحقق من توفر المركبات."}>
      <Button type="button" variant="outline" size="sm" onClick={() => { setResult(null); setAttempt(n => n + 1); }}>
        {lang === "fr" ? "Réessayer" : "إعادة المحاولة"}
      </Button>
    </FleetNotice>
  );
  return <Catalogue lang={lang} vehicles={result.vehicles} onReserveVehicle={onReserveVehicle} />;
}

const demoCategoriesAr: Record<string, string> = { citadine: "سيارة مدينة", familiale: "سيارة عائلية" };
const specsFr: Record<string, string> = { ...FUEL_TYPES, ...TRANSMISSION_TYPES };
const specsAr: Record<keyof typeof FUEL_TYPES | keyof typeof TRANSMISSION_TYPES, string> = {
  essence: "بنزين", diesel: "ديزل", hybride: "هجينة", électrique: "كهربائية", manuelle: "يدوية", automatique: "أوتوماتيكية",
};

function Catalogue({ vehicles, lang, demo = false, onReserveVehicle }: Pick<AvailableFleetProps, "lang" | "demo" | "onReserveVehicle"> & { vehicles: readonly CatalogueVehicle[] }) {
  const { brand, category, sort } = useDashboardUrl();
  const { count, shown } = React.useMemo(() => selectCatalogue(vehicles, { brand, category, sort }), [vehicles, brand, category, sort]);
  const { brands, categories } = React.useMemo(() => {
    const names = new Map<string, string>();
    for (const { category: c } of vehicles) if (c) names.set(c.id, demo && lang === "ar" ? demoCategoriesAr[c.id] ?? c.name : c.name);
    return {
      brands: Array.from(new Set(vehicles.map(v => v.brand))).sort((a, b) => a.localeCompare(b, lang)),
      categories: Array.from(names).sort((a, b) => a[1].localeCompare(b[1], lang)),
    };
  }, [vehicles, lang, demo]);
  const fr = lang === "fr";
  const active = brand !== "all" || category !== "all" || sort !== "brand";
  if (!vehicles.length) return <FleetNotice title={fr ? "Aucun véhicule disponible" : "لا توجد مركبات متاحة"} hint={fr ? "Le catalogue ne contient aucun véhicule disponible pour le moment." : "لا يعرض الكتالوج أي مركبة متاحة حاليًا."} />;
  return (
    <>
      <div role="group" aria-label={fr ? "Filtres du catalogue" : "مرشحات الكتالوج"} className="grid gap-px overflow-hidden rounded-ck-md border border-ck-line bg-ck-line sm:grid-cols-3">
        <FilterCell label={fr ? "Marque" : "العلامة التجارية"} value={brand} onChange={v => updateDashboardUrl({ brand: v })}>
          <option value="all">{fr ? "Toutes les marques" : "كل العلامات"}</option>
          {brand !== "all" && !brands.includes(brand) && <option value={brand}>{brand}</option>}
          {brands.map(name => <option key={name} value={name}>{name}</option>)}
        </FilterCell>
        <FilterCell label={fr ? "Catégorie" : "الفئة"} value={category} onChange={v => updateDashboardUrl({ category: v })}>
          <option value="all">{fr ? "Toutes les catégories" : "كل الفئات"}</option>
          {category !== "all" && !categories.some(([id]) => id === category) && <option value={category}>{fr ? "Catégorie indisponible" : "الفئة غير متاحة"}</option>}
          {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </FilterCell>
        <FilterCell label={fr ? "Trier par" : "الترتيب"} value={sort} onChange={v => { if (v === "brand" || v === "price-asc" || v === "price-desc") updateDashboardUrl({ sort: v }); }}>
          <option value="brand">{fr ? "Marque (A–Z)" : "العلامة أبجديًا"}</option>
          <option value="price-asc">{fr ? "Prix croissant" : "السعر تصاعديًا"}</option>
          <option value="price-desc">{fr ? "Prix décroissant" : "السعر تنازليًا"}</option>
        </FilterCell>
      </div>
      <div className="my-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <p role="status" className="ck-num text-ck-sm text-ck-muted">{fr ? `Véhicules affichés : ${shown.length} sur ${count}` : `المركبات المعروضة: ${shown.length} من ${count}`}</p>
        {active && <Button type="button" variant="outline" size="sm" onClick={() => updateDashboardUrl(catalogueDefaults)}>{fr ? "Réinitialiser les filtres" : "إعادة ضبط المرشحات"}</Button>}
      </div>
      {count === 0
        ? <FleetNotice title={fr ? "Aucun véhicule ne correspond" : "لا توجد مركبة مطابقة"} hint={fr ? "Modifiez la marque ou la catégorie, ou réinitialisez les filtres." : "غيّر العلامة أو الفئة، أو أعد ضبط المرشحات."} />
        : <ul className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 2xl:grid-cols-3">
            {shown.map(vehicle => <VehicleCard key={vehicle.id} vehicle={vehicle} lang={lang} demo={demo} onReserveVehicle={onReserveVehicle} />)}
          </ul>}
    </>
  );
}

function FilterCell({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="relative block min-w-0 bg-ck-sunken px-3 py-1.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring">
      <span className="ck-micro block">{label}</span>
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value)} className="block w-full cursor-pointer appearance-none bg-transparent pe-5 text-ck-sm font-semibold text-ck-ink outline-none">
        {children}
      </select>
      <AppIcon name="chevron-down" size="sm" className="pointer-events-none absolute end-2 bottom-2 text-ck-muted" />
    </label>
  );
}

function VehicleCard({ vehicle, lang, demo, onReserveVehicle }: Pick<AvailableFleetProps, "lang" | "demo" | "onReserveVehicle"> & { vehicle: CatalogueVehicle }) {
  const fr = lang === "fr";
  const specs: Record<string, string> = fr ? specsFr : specsAr;
  const price = dailyPrice(vehicle);
  return (
    <li className="ck-card flex min-w-0 flex-col overflow-hidden">
      <div className={demo ? "flex items-center justify-between gap-2 bg-ck-sunken px-3 py-2" : "relative h-28 bg-ck-sunken"}>
        {demo ? <AppIcon name="vehicle" size="sm" className="text-ck-muted" /> : <VehicleImage vehicle={vehicle} alt="" className="h-full w-full object-contain p-2" />}
        <span className={`${demo ? "" : "absolute end-2 top-2 "}rounded-ck-xs bg-ck-success-soft px-1.5 py-0.5 text-ck-meta font-medium text-ck-success`}>{fr ? "Disponible" : "متاحة"}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <h3 dir="auto" className="min-w-0 break-words text-ck-body font-semibold text-ck-ink">{vehicle.brand} {vehicle.model}</h3>
          <PlateBadge plate={vehicle.plate} compact />
        </div>
        <p className="text-ck-sm text-ck-muted"><bdi>{vehicle.year}</bdi> · {specs[vehicle.fuelType] ?? vehicle.fuelType} · {specs[vehicle.transmission] ?? vehicle.transmission} · {vehicle.seats} {fr ? "pl." : "مقاعد"}{typeof vehicle.color === "string" && vehicle.color.trim() !== "" && <> · <bdi>{vehicle.color}</bdi></>}</p>
        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 border-t border-ck-line pt-2">
          <p className="text-ck-sm text-ck-muted">{price === null ? (fr ? "Tarif sur demande" : "السعر عند الطلب") : <><bdi dir="ltr" className="ck-num font-bold text-ck-ink">{formatMAD(price)}</bdi> {fr ? "HT / jour" : "دون ضريبة / يوم"}</>}</p>
          {onReserveVehicle && <Button type="button" size="sm" variant="outline" aria-label={`${fr ? "Réserver" : "حجز"} ${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`} onClick={() => onReserveVehicle(vehicle.id)}>{fr ? "Réserver" : "حجز"}</Button>}
        </div>
      </div>
    </li>
  );
}

function FleetNotice({ title, hint, children }: { title: string; hint: string; children?: React.ReactNode }) {
  return <div className="flex flex-col items-start gap-1.5 rounded-ck-md border border-ck-line bg-ck-surface p-4"><p className="text-ck-body font-semibold text-ck-ink">{title}</p><p className="text-ck-sm text-ck-muted">{hint}</p>{children}</div>;
}
