"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatMAD } from "@/lib/format";
import { RESERVATION_STATUS, VEHICLE_STATUS } from "@/lib/constants";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

/* ============================================================
   Recherche globale de l'en-tête.

   Avant ce composant, le champ de recherche du bandeau rendu sur chaque
   page était purement décoratif : ni état, ni requête, ni rétroaction —
   sur le tableau de bord (qui n'a pas de champ de recherche propre,
   contrairement aux sections Flotte / Clients / Réservations / Factures),
   « la barre ne marche pas ».

   Désormais : frappe débouncée → /api/search (véhicules, clients,
   réservations, factures) → menu déroulant groupé, navigable au clavier.
   Un clic (ou Entrée) remonte une `SearchSelection` au parent, qui ouvre
   la section et pré-remplit sa propre recherche : l'utilisateur retombe
   directement sur la fiche cherchée.
   ============================================================ */

/** Sections que la recherche peut ouvrir. */
export type SearchTab = "vehicles" | "clients" | "reservations" | "invoices";

export interface SearchSelection {
  tab: SearchTab;
  /** Terme injecté dans la recherche de la section ouverte (ex. immatriculation, référence). */
  query: string;
}

interface VehicleHit {
  id: string; plate: string; brand: string; model: string; status: string;
}
interface ClientHit {
  id: string; firstName: string; lastName: string; companyName: string | null; phone: string | null;
}
interface ReservationHit {
  id: string; reference: string; status: string; startDate: string; endDate: string;
  vehicle: { brand: string; model: string; plate: string };
  client: { firstName: string; lastName: string; companyName: string | null };
}
interface InvoiceHit {
  id: string; number: string; clientName: string; paymentStatus: string; totalTTC: number;
}

interface SearchResults {
  vehicles: VehicleHit[];
  clients: ClientHit[];
  reservations: ReservationHit[];
  invoices: InvoiceHit[];
}

/** Élément aplati du menu (référence stable pour la navigation clavier). */
interface HitItem {
  group: SearchTab;
  id: string;
  title: string;
  sub: string;
  /** Terme envoyé à la recherche de la section cible pour isoler la fiche. */
  selectQuery: string;
}

/** En dessous de 2 caractères, rien n'est demandé au serveur. */
const MIN_CHARS = 2;
const DEBOUNCE_MS = 300;

function clientLabel(c: { firstName: string; lastName: string; companyName: string | null }): string {
  return c.companyName?.trim() || `${c.firstName} ${c.lastName}`.trim();
}

export function GlobalSearch({
  onSelect,
  autoFocus = false,
  wrapperClassName,
  inputClassName,
}: {
  /** Appelé quand l'utilisateur choisit un résultat (clic ou Entrée). */
  onSelect: (selection: SearchSelection) => void;
  autoFocus?: boolean;
  wrapperClassName?: string;
  inputClassName?: string;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Aplati des résultats, dans l'ordre d'affichage des groupes.
  const items = useMemo<HitItem[]>(() => {
    if (!results) return [];
    const out: HitItem[] = [];
    for (const v of results.vehicles) {
      const status = VEHICLE_STATUS[v.status as keyof typeof VEHICLE_STATUS];
      out.push({
        group: "vehicles",
        id: v.id,
        title: `${v.brand} ${v.model}`,
        sub: `${v.plate} · ${status?.label ?? v.status}`,
        // La plaque identifie le véhicule à coup sûr dans la recherche Flotte.
        selectQuery: v.plate,
      });
    }
    for (const c of results.clients) {
      const label = clientLabel(c);
      out.push({
        group: "clients",
        id: c.id,
        title: label,
        sub: c.phone ?? "",
        selectQuery: label,
      });
    }
    for (const r of results.reservations) {
      const status = RESERVATION_STATUS[r.status as keyof typeof RESERVATION_STATUS];
      out.push({
        group: "reservations",
        id: r.id,
        title: r.reference,
        sub: `${clientLabel(r.client)} · ${r.vehicle.plate} · ${formatDate(r.startDate)} → ${formatDate(r.endDate)} · ${status?.label ?? r.status}`,
        selectQuery: r.reference,
      });
    }
    for (const i of results.invoices) {
      out.push({
        group: "invoices",
        id: i.id,
        title: i.number,
        sub: `${i.clientName} · ${formatMAD(i.totalTTC)}`,
        selectQuery: i.number,
      });
    }
    return out;
  }, [results, t]);

  // Lance la recherche (débouncée) ; annule la requête précédente si la
  // frappe continue — jamais de résultats hors d'âge. En dessous de
  // MIN_CHARS, on ne part pas : le vidage des résultats est géré dans
  // onChange (événement), pas ici (les mises à jour synchrones dans un
  // effet provoquent des rendus en cascade — règle react-hooks).
  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_CHARS) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const data: SearchResults = await res.json();
          setResults(data);
        } else {
          setResults(null);
        }
      } catch {
        /* requête annulée (frappe suivante) ou réseau indisponible */
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Clic à l'extérieur → ferme le menu.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const showPanel =
    open && query.trim().length >= MIN_CHARS && (loading || results !== null);
  const empty = showPanel && !loading && items.length === 0;

  // Surbrillance clavier réinitialisée à chaque nouvelle liste de résultats,
  // pendant le rendu (pattern officiel « état ajusté au changement de valeur
  // » : https://react.dev/learn/you-might-not-need-an-effect — pas d'effet,
  // donc pas de rendu en cascade).
  const [prevItems, setPrevItems] = useState<HitItem[]>(items);
  if (prevItems !== items) {
    setPrevItems(items);
    setActiveIndex(-1);
  }

  const choose = (item: HitItem) => {
    onSelect({ tab: item.group, query: item.selectQuery });
    setOpen(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!showPanel || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(items[activeIndex >= 0 ? activeIndex : 0]);
    }
  };

  const GROUP_META: Record<SearchTab, { icon: AppIconName; label: string }> = {
    vehicles: { icon: "vehicle", label: t("search.group.vehicles") },
    clients: { icon: "clients", label: t("search.group.clients") },
    reservations: { icon: "reservation", label: t("search.group.reservations") },
    invoices: { icon: "invoice", label: t("search.group.invoices") },
  };
  const GROUP_ORDER: SearchTab[] = ["vehicles", "clients", "reservations", "invoices"];

  let flatIndex = -1; // index courant pendant le rendu (navigation clavier)

  return (
    <div ref={rootRef} className={cn("relative", wrapperClassName)}>
      {loading ? (
        <AppIcon name="loading" tone="neutral" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 animate-spin" />
      ) : (
        <AppIcon name="search" tone="neutral" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2" />
      )}
      <Input
        ref={inputRef}
        value={query}
        autoFocus={autoFocus}
        placeholder={t("header.search")}
        aria-label={t("header.search_label")}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="global-search-results"
        aria-activedescendant={activeIndex >= 0 ? `global-search-item-${activeIndex}` : undefined}
        // Pilule remplie compacte (en-tête 52 px) : aplat gris, plein rayon,
        // sans filet. Au focus elle se soulève (aplat de superposition +
        // ombre douce) et garde l'anneau d'accent hérité de <Input>.
        className={cn(
          "ps-8 rounded-full h-8 bg-stone-100 py-1.5 text-xs dark:bg-surface-field",
          "hover:bg-stone-100 dark:hover:bg-surface-field",
          "focus-visible:bg-surface-overlay",
          "transition-[background-color,box-shadow] duration-150",
          inputClassName
        )}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          setOpen(true);
          // En dessous du seuil (ou champ vidé) : on efface le panneau
          // ici, dans le gestionnaire d'événement.
          if (v.trim().length < MIN_CHARS) {
            setResults(null);
            setLoading(false);
          }
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />

      {showPanel && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl bg-surface-overlay p-1.5 shadow-(--shadow-popover)"
        >
          {empty && (
            <div className="flex items-center gap-2.5 px-3 py-6 text-sm text-muted-foreground">
              <AppIcon name="search-empty" size="sm" className="shrink-0" />
              <span className="truncate">
                {t("search.empty")} « {query.trim()} »
              </span>
            </div>
          )}
          {GROUP_ORDER.map((group) => {
            const groupItems = items.filter((i) => i.group === group);
            if (groupItems.length === 0) return null;
            const Meta = GROUP_META[group];
            return (
              <div key={group}>
                <p className="drawer-label px-3 pb-1 pt-2">{Meta.label}</p>
                {groupItems.map((item) => {
                  flatIndex += 1;
                  const idx = flatIndex;
                  return (
                    <button
                      key={item.id}
                      id={`global-search-item-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIndex}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => choose(item)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start transition-colors",
                        idx === activeIndex ? "bg-surface-card-hover" : "hover:bg-surface-card-hover"
                      )}
                    >
                      <AppIcon name={Meta.icon} tone="neutral" size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{item.title}</span>
                        {item.sub && (
                          <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
