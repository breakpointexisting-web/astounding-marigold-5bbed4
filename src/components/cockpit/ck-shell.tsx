"use client";

/* ============================================================
   COQUE — BARRE LATÉRALE + BARRE SUPÉRIEURE
   ------------------------------------------------------------
   Référence « Cars » (tableau de bord automobile, nov. 2026) :
   · 4 groupes, 11 entrées, un seul niveau. Aucun sous-menu.
   · UN SEUL type de badge : la pastille numérique rouge unique
     (`--ck-danger-solid`, texte blanc). Elle n'apparaît que s'il y
     a quelque chose à traiter ; le rouge ne signifie plus
     « critique », la prop `critical` a été retirée de `NavBadge`.
   · L'état actif est une TEINTE CLAIRE marque (`--ck-brand-soft`)
     avec texte bordeaux (`--ck-brand`) ; le survol est un lavis
     neutre (`--ck-slate-soft`). Chaque entrée porte une tuile
     d'icône Phosphor 28 px de couleur fixe (`--nav-*`, glyphe
     blanc 17 px, `weight="fill"`).
   · Le rouge de marque ne vit QUE dans le verrou de marque, le
     CTA primaire et la pastille active.
   · Repli à 64 px, mémorisé ; en replié, seules les tuiles restent
     et l'infobulle est un Tooltip Radix (pas de `title` natif).
   · ⌘K / Ctrl K toujours visible dans la barre de recherche.
   · Thème clair : sidebar BLANCHE (texte ink), insérée dans le
     canevas blanc de l'app ; thème sombre : sidebar ardoise
     historique. Les tokens `--ck-nav-*` portent les deux jeux.

   Phase 4 (cohérence premium) : TOUS les contrôles interactifs de
   la coque suivent la même grammaire de mouvement que le tableau
   de bord — `transition-colors duration-[var(--ck-dur-1)]
   ease-[var(--ck-ease)]` — et portent un anneau de focus visible :
   outline bordeaux (`--ck-brand`, offset 2 px) pour les entrées du
   sidebar, la déconnexion et « Replier » ; anneau `ring-ring/45`
   sur fond clair (topbar), même motif que les lignes d'action du
   dashboard.
   ============================================================ */

import * as React from "react";
import {
  CalendarBlank,
  Car,
  ClipboardText,
  Gear,
  IdentificationCard,
  ProhibitInset,
  Receipt,
  Scroll,
  ShieldCheck,
  SignOut,
  SidebarSimple,
  Siren,
  SquaresFour,
  Users,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export interface NavItem {
  id: string;
  label: string;
  icon: AppIconName;
  /** Nombre d'éléments à traiter. 0 ou absent = pas de badge. */
  count?: number;
  /**
   * Conservé pour compatibilité (la page design-system passe encore
   * cette prop) ; n'influe plus sur le rendu — le badge est rouge
   * unique, `NavBadge` n'accepte plus de prop `critical`.
   */
  critical?: boolean;
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

/* ------------------------------------------------------------------
   VERROU DE MARQUE — le seul endroit où le rouge de marque « habite ».
   ------------------------------------------------------------------ */
export function BrandLock({
  collapsed,
  subtitle,
}: {
  collapsed: boolean;
  subtitle: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", collapsed && "justify-center")}>
      <img
        src="/logo-agence.png"
        alt=""
        width={32}
        height={32}
        aria-hidden="true"
        className="size-8 shrink-0 rounded-ck-md object-cover"
      />
      {!collapsed ? (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-ck-sm font-semibold tracking-tight text-ck-nav-ink">
            AHMED RED CARS
          </span>
          <span className="block truncate text-ck-meta text-ck-slate">{subtitle}</span>
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   BADGE DE NAVIGATION — un seul style : pastille rouge, texte blanc.
   Le rouge ne signifie plus « critique » (prop `critical` retirée).
   ------------------------------------------------------------------ */
function NavBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="ck-num ms-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ck-danger-solid px-1.5 text-ck-meta font-medium leading-none text-ck-on-danger">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/* ------------------------------------------------------------------
   TUILES D'ICÔNES — Phosphor `weight="fill"`, glyphe blanc 17 px
   sur tuile 28 px de couleur fixe (`--nav-*`, coins 7 px, fond
   plat). La clé est celle de `item.icon` (Lucide reste partout
   ailleurs) ; une clé inconnue retombe sur `AppIcon`.
   ------------------------------------------------------------------ */
const NAV_TILES: Record<string, { Icon: Icon; tile: string }> = {
  dashboard: { Icon: SquaresFour, tile: "bg-nav-dashboard" },
  calendar: { Icon: CalendarBlank, tile: "bg-nav-calendar" },
  fleet: { Icon: Car, tile: "bg-nav-fleet" },
  reservation: { Icon: ClipboardText, tile: "bg-nav-reservations" },
  clients: { Icon: Users, tile: "bg-nav-clients" },
  blacklist: { Icon: ProhibitInset, tile: "bg-nav-blacklist" },
  invoice: { Icon: Receipt, tile: "bg-nav-invoices" },
  maintenance: { Icon: Wrench, tile: "bg-nav-maintenance" },
  claims: { Icon: ShieldCheck, tile: "bg-nav-sinistres" },
  infraction: { Icon: Siren, tile: "bg-nav-infractions" },
  tasrih: { Icon: IdentificationCard, tile: "bg-nav-tasrih" },
  settings: { Icon: Gear, tile: "bg-nav-settings" },
  audit: { Icon: Scroll, tile: "bg-nav-audit" },
};

export function SidebarItem({
  item,
  active,
  collapsed,
  onSelect,
  tooltipSide = "right",
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onSelect: () => void;
  /** Côté de l'infobulle en replié : "right" en LTR, "left" en RTL. */
  tooltipSide?: "left" | "right";
}) {
  const label = item.label;
  const tile = NAV_TILES[item.icon];
  const tooltipLabel = `${label}${item.count ? ` · ${item.count}` : ""}`;
  const button = (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? tooltipLabel : undefined}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-[10px] text-[15px] transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] active:scale-[0.98]",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-brand",
        collapsed ? "ck-tap h-10 justify-center px-0" : "ck-tap h-10 px-2.5",
        active
          ? "bg-ck-brand-soft font-medium text-ck-brand"
          : "font-normal text-[var(--ck-n-800)] hover:bg-ck-slate-soft",
      )}
    >
      <span className="relative shrink-0">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 items-center justify-center rounded-[7px] text-white",
            tile?.tile,
          )}
        >
          {tile ? (
            <tile.Icon size={17} weight="fill" aria-hidden="true" />
          ) : (
            <AppIcon name={item.icon} size="sm" />
          )}
        </span>
        {collapsed && item.count ? (
          <span className="absolute -top-1 -end-1">
            <NavBadge count={item.count} />
          </span>
        ) : null}
      </span>
      {!collapsed ? (
        <>
          <span className="min-w-0 flex-1 truncate text-start">{label}</span>
          <NavBadge count={item.count ?? 0} />
        </>
      ) : null}
    </button>
  );
  if (!collapsed) return <li>{button}</li>;
  return (
    <li>
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side={tooltipSide}>{tooltipLabel}</TooltipContent>
      </Tooltip>
    </li>
  );
}

export function Sidebar({
  groups,
  activeId,
  collapsed,
  brandSubtitle,
  onSelect,
  onToggleCollapsed,
  user,
  onSignOut,
  footerExtra,
  mobileOpen,
  onCloseMobile,
  navLabel,
  lang = "fr",
}: {
  groups: NavGroup[];
  activeId: string;
  collapsed: boolean;
  brandSubtitle: string;
  onSelect: (id: string) => void;
  onToggleCollapsed: () => void;
  user: { name: string; role: string };
  onSignOut?: () => void;
  footerExtra?: React.ReactNode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  navLabel: string;
  lang?: "fr" | "ar";
}) {
  return (
    <>
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={cn(
          "fixed inset-0 z-40 bg-[var(--ck-scrim)] transition-opacity duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        aria-label={navLabel}
        style={{ width: collapsed ? 64 : 232 }}
        className={cn(
          "ck-nav z-50 flex shrink-0 flex-col border-e border-ck-nav-line bg-ck-nav-bg",
          "fixed inset-y-0 start-0 max-w-[84vw] transition-transform duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] lg:static lg:max-w-none",
          mobileOpen
            ? "translate-x-0 shadow-ck-pop"
            : "max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-ck-nav-line",
            collapsed ? "justify-center px-2" : "px-4",
          )}
        >
          <BrandLock collapsed={collapsed} subtitle={brandSubtitle} />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={lang === "fr" ? "Fermer le menu" : "إغلاق القائمة"}
            /* Phase 4 — même grammaire que les entrées de navigation :
               courbe tokenisée + outline bordeaux au focus. */
            className="ms-auto flex size-11 items-center justify-center rounded-ck-md text-ck-nav-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus lg:hidden"
          >
            <AppIcon name="close" size="md" />
          </button>
        </div>

        <nav className="ck-scroll flex-1 overflow-y-auto px-2.5 py-3">
          {groups.map((group, index) => {
            if (group.items.length === 0) return null;
            return (
              <div key={group.key} className={cn(index > 0 && "mt-4")}>
                {!collapsed ? (
                  <p className="px-2 pb-1.5 pt-1 text-ck-meta font-medium text-ck-slate-solid">
                    {group.label}
                  </p>
                ) : index > 0 ? (
                  <div className="mx-2 mb-2 border-t border-ck-nav-line" aria-hidden="true" />
                ) : null}
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => (
                    <SidebarItem
                      key={item.id}
                      item={item}
                      active={item.id === activeId}
                      collapsed={collapsed}
                      tooltipSide={lang === "ar" ? "left" : "right"}
                      onSelect={() => {
                        onSelect(item.id);
                        onCloseMobile();
                      }}
                    />
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-ck-nav-line p-2.5">
          {footerExtra ? <div className="mb-2">{footerExtra}</div> : null}
          <div className={cn("flex items-center gap-2", collapsed && "flex-col justify-center gap-1")}>
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ck-nav-line bg-ck-slate-line text-ck-meta font-semibold text-ck-nav-ink"
            >
              {user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")}
            </span>
            {!collapsed ? (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-ck-body font-medium text-ck-nav-ink">{user.name}</span>
                <span className="block truncate text-ck-meta text-ck-slate">{user.role}</span>
              </span>
            ) : null}
            {onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}
                title={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}
                /* Phase 4 — même grammaire que les entrées de navigation :
                   courbe tokenisée + outline bordeaux au focus. */
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-ck-sm border border-ck-line-strong bg-ck-nav-bg text-ck-slate transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-brand",
                  collapsed && "mt-1",
                )}
              >
                <SignOut size={17} weight="fill" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={
              collapsed
                ? lang === "fr"
                  ? "Déplier la navigation"
                  : "توسيع القائمة"
                : lang === "fr"
                  ? "Replier la navigation"
                  : "طي القائمة"
            }
            /* Phase 4 — même grammaire que les entrées de navigation :
               courbe tokenisée + outline bordeaux au focus. */
            className={cn(
              "mt-2 hidden h-10 w-full items-center gap-2 rounded-ck-sm px-2 text-ck-body font-medium text-ck-slate transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-brand lg:flex",
              collapsed && "justify-center px-0",
            )}
          >
            <SidebarSimple size={17} weight="fill" aria-hidden="true" className="shrink-0 rtl:rotate-180" />
            {!collapsed ? <span>{lang === "fr" ? "Replier" : "طي"}</span> : null}
          </button>
        </div>
      </aside>
    </>
  );
}

/* ------------------------------------------------------------------
   BARRE SUPÉRIEURE — fil d'ariane · recherche ⌘K · actions · profil
   ------------------------------------------------------------------ */
export function Topbar({
  section,
  onOpenSearch,
  searchPlaceholder,
  searchHint,
  onOpenMobileNav,
  lang = "fr",
  className,
  children,
  right,
}: {
  section: string;
  onOpenSearch: () => void;
  searchPlaceholder: string;
  searchHint: string;
  onOpenMobileNav: () => void;
  lang?: "fr" | "ar";
  className?: string;
  children?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <header className={cn("sticky top-0 z-30 flex min-h-14 shrink-0 items-center gap-2 border-b border-ck-line bg-ck-surface px-3 sm:min-h-16 sm:gap-4 sm:px-5 lg:px-6", className)}>
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label={lang === "fr" ? "Ouvrir le menu" : "فتح القائمة"}
        /* Phase 4 — courbe tokenisée + anneau `ring-ring/45` (fond
           clair), même motif que les boutons du dashboard. */
        className="flex size-11 items-center justify-center rounded-ck-md text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 lg:hidden"
      >
        <AppIcon name="menu" size="md" />
      </button>

      <div className="hidden min-w-0 items-center gap-1.5 text-ck-meta lg:flex">
        <span className="truncate text-ck-subtle">AHMED RED CARS</span>
        <AppIcon name="chevron-right" size="sm" className="shrink-0 text-ck-disabled" />
        <span className="truncate font-medium text-ck-ink">{section}</span>
      </div>
      <p className="min-w-0 flex-1 truncate text-ck-body font-medium text-ck-ink lg:hidden">{section}</p>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={searchPlaceholder}
        /* Phase 4 — courbe tokenisée (était `transition-colors` nu)
           + anneau de focus clair. */
        className={cn(
          "group hidden h-9 w-56 shrink-0 items-center gap-2 rounded-ck-md border border-ck-line bg-ck-sunken/60 px-2.5 text-ck-meta text-ck-subtle transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-ck-line-strong hover:bg-ck-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 md:flex lg:w-75",
        )}
      >
        <AppIcon name="search" size="sm" className="shrink-0" />
        <span className="truncate">{searchPlaceholder}</span>
        <span className="ms-auto flex shrink-0 items-center gap-0.5 rounded-ck-xs border border-ck-line bg-ck-surface px-1 py-0.5 text-ck-meta font-medium text-ck-subtle">
          <AppIcon name="command" size="sm" style={{ width: 12, height: 12 }} />K
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={searchPlaceholder}
        /* Phase 4 — courbe tokenisée + anneau de focus clair. */
        className="flex size-11 items-center justify-center rounded-ck-md text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 md:hidden"
      >
        <AppIcon name="search" size="md" />
      </button>

      <div className="flex flex-1 items-center justify-end gap-1 sm:gap-2">
        {children}
        <span className="sr-only">{searchHint}</span>
        {right}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------
   PASTILLE D'ICÔNE DE BARRE — 40 px desktop, 44 px mobile.
   ------------------------------------------------------------------ */
export const TopbarIconButton = React.forwardRef<
  HTMLButtonElement,
  {
    icon: AppIconName;
    label: string;
    onClick?: () => void;
    badge?: number;
    ariaExpanded?: boolean;
    ariaHasPopup?: React.ButtonHTMLAttributes<HTMLButtonElement>["aria-haspopup"];
    ariaControls?: string;
    className?: string;
  }
>(function TopbarIconButton(
  {
    icon,
    label,
    onClick,
    badge,
    ariaExpanded,
    ariaHasPopup,
    ariaControls,
    className,
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={badge ? `${label} (${badge})` : label}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
      aria-controls={ariaControls}
      title={label}
      /* Phase 4 — courbe tokenisée (était `transition-colors` nu)
         + anneau de focus clair, même motif que le dashboard. */
      className={cn(
        "relative flex size-10 items-center justify-center rounded-ck-md text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 max-sm:size-11",
        className,
      )}
    >
      <AppIcon name={icon} size="md" />
      {badge ? (
        <span className="ck-num absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-ck-surface bg-ck-brand-soft px-1 text-ck-brand-ink font-medium leading-none">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
});