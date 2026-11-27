"use client";

/* ============================================================
   COQUE — BARRE LATÉRALE + BARRE SUPÉRIEURE
   ------------------------------------------------------------
   Référence « Cars » (tableau de bord automobile, nov. 2026) :
   · 4 groupes, 11 entrées, un seul niveau. Aucun sous-menu.
   · UN SEUL type de badge : la pastille numérique. Elle n'apparaît
     que s'il y a quelque chose à traiter, et elle est chargée
     (rouge danger) uniquement pour un retard ou un impayé critique.
   · L'état actif est une PASTILLE BORDEAUX PLEINE (texte et icône
     blancs) ; le survol est un lavis neutre. Les icônes sont
     monochromes, le seul volume coloré de la sidebar est la
     pastille active et le verrou de marque.
   · Le rouge de marque ne vit QUE dans le verrou de marque, le
     CTA primaire et la pastille active.
   · Repli à 64 px, mémorisé.
   · ⌘K / Ctrl K toujours visible dans la barre de recherche.
   · Thème clair : sidebar BLANCHE (texte ink), insérée dans le
     canevas blanc de l'app ; thème sombre : sidebar ardoise
     historique. Les tokens `--ck-nav-*` portent les deux jeux.

   Phase 4 (cohérence premium) : TOUS les contrôles interactifs de
   la coque suivent la même grammaire de mouvement que le tableau
   de bord — `transition-colors duration-[var(--ck-dur-1)]
   ease-[var(--ck-ease)]` — et portent un anneau de focus visible :
   outline ink en clair / halo blanc en sombre (`--ck-nav-focus`)
   sur fond navigation, anneau `ring-ring/45` sur fond clair
   (topbar), même motif que les lignes d'action du dashboard.
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

export interface NavItem {
  id: string;
  label: string;
  icon: AppIconName;
  /** Nombre d'éléments à traiter. 0 ou absent = pas de badge. */
  count?: number;
  /** Donne au badge sa charge : critique (retards, impayés) ou neutre. */
  critical?: boolean;
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

/* ------------------------------------------------------------------
   VERROU DE MARQUE — identité premium.
   ------------------------------------------------------------------ */
export function BrandLock({
  collapsed,
  subtitle,
}: {
  collapsed: boolean;
  subtitle: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", collapsed && "justify-center")}>
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-ck-lg bg-ck-brand text-white font-bold tracking-tight"
        aria-hidden="true"
      >
        AR
      </span>
      {!collapsed ? (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-ck-sm font-bold text-ck-nav-ink tracking-tight">
            AHMED RED CARS
          </span>
          <span className="block truncate text-ck-micro font-medium text-ck-nav-subtle uppercase tracking-wide">{subtitle}</span>
        </span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   BADGE DE NAVIGATION — un seul format, deux charges.
   ------------------------------------------------------------------ */
function NavBadge({ count, critical }: { count: number; critical?: boolean }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "ck-num ms-auto inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-ck-xs px-1 text-ck-sm font-semibold leading-none",
        critical
          ? "bg-danger-solid text-on-danger"
          : "bg-ck-nav-badge text-ck-nav-text",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/* ------------------------------------------------------------------
   ICÔNES DE NAVIGATION — réf. « Cars » : monochromes, encre douce ;
   l'entrée active porte l'icône blanche sur la pastille bordeaux.
   ------------------------------------------------------------------ */

export function SidebarItem({
  item,
  active,
  collapsed,
  onSelect,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onSelect: () => void;
}) {
  const label = item.label;
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "page" : undefined}
        aria-label={
          collapsed ? `${label}${item.count ? ` · ${item.count}` : ""}` : undefined
        }
        title={collapsed ? `${label}${item.count ? ` · ${item.count}` : ""}` : undefined}
        className={cn(
          "group relative flex w-full items-center gap-3 rounded-ck-md text-ck-sm font-medium transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
          collapsed ? "ck-tap h-10 justify-center px-0" : "ck-tap h-10 px-3",
          active
            ? "bg-ck-brand-soft text-ck-brand"
            : "text-ck-nav-muted hover:bg-ck-sunken hover:text-ck-nav-ink",
        )}
      >
        <AppIcon
          name={item.icon}
          size="sm"
          className={cn(
            "shrink-0",
            active ? "text-ck-brand" : "text-ck-nav-muted group-hover:text-ck-nav-ink",
          )}
        />
        {!collapsed ? (
          <>
            <span className="min-w-0 flex-1 truncate text-start">{label}</span>
            <NavBadge count={item.count ?? 0} critical={item.critical} />
          </>
        ) : item.count ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute end-1 top-1 size-1.5 rounded-full",
              item.critical ? "bg-ck-danger" : "bg-ck-brand/30",
            )}
          />
        ) : null}
      </button>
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
        style={{ width: collapsed ? 72 : 256 }}
        className={cn(
          "ck-nav z-50 flex shrink-0 flex-col bg-ck-nav-bg",
          "fixed inset-y-0 start-0 max-w-[88vw] transition-all duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] lg:static lg:max-w-none",
          mobileOpen
            ? "translate-x-0 shadow-xl"
            : "max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-ck-nav-line px-4",
            collapsed && "justify-center",
          )}
        >
          <BrandLock collapsed={collapsed} subtitle={brandSubtitle} />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le menu"
            className="ms-auto flex size-11 items-center justify-center rounded-ck-md text-ck-nav-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus lg:hidden"
          >
            <AppIcon name="close" size="md" />
          </button>
        </div>

        <nav className="ck-scroll flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {groups.map((group, index) => {
            if (group.items.length === 0) return null;
            return (
              <div key={group.key}>
                {!collapsed ? (
                  <p className="px-2 pb-1.5 pt-0.5 text-ck-micro font-semibold text-ck-nav-subtle uppercase tracking-wider">
                    {group.label}
                  </p>
                ) : index > 0 ? (
                  <div className="mx-2 my-1 border-t border-ck-nav-line" aria-hidden="true" />
                ) : null}
                <ul className="flex flex-col gap-1">
                  {group.items.map((item) => (
                    <SidebarItem
                      key={item.id}
                      item={item}
                      active={item.id === activeId}
                      collapsed={collapsed}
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

        <div className="shrink-0 border-t border-ck-nav-line p-3 pt-4">
          {footerExtra ? <div className="mb-3">{footerExtra}</div> : null}
          <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ck-brand-soft text-ck-brand font-bold text-ck-sm"
            >
              {user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")}
            </span>
            {!collapsed ? (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-ck-sm font-semibold text-ck-nav-ink">{user.name}</span>
                <span className="block truncate text-ck-micro font-medium text-ck-nav-subtle">{user.role}</span>
              </span>
            ) : null}
            {onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Se déconnecter"
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-ck-md text-ck-nav-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
                  collapsed && "hidden",
                )}
              >
                <AppIcon name="logout" size="sm" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Déplier la navigation" : "Replier la navigation"}
            className={cn(
              "mt-3 hidden h-10 w-full items-center gap-2 rounded-ck-md px-3 text-ck-sm font-medium text-ck-nav-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-nav-hover hover:text-ck-nav-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus lg:flex",
              collapsed && "justify-center px-0",
            )}
          >
            <AppIcon name={collapsed ? "panel-open" : "panel-close"} size="sm" className="shrink-0 rtl:rotate-180" />
            {!collapsed ? <span>Replier</span> : null}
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
  children,
  right,
}: {
  section: string;
  onOpenSearch: () => void;
  searchPlaceholder: string;
  searchHint: string;
  onOpenMobileNav: () => void;
  children?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-ck-line bg-ck-surface/80 backdrop-blur-sm px-3 sm:h-16 sm:gap-4 sm:px-5 lg:px-6">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Ouvrir le menu"
        className="flex size-11 items-center justify-center rounded-ck-md text-ck-nav-text transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 lg:hidden"
      >
        <AppIcon name="menu" size="md" />
      </button>

      <div className="hidden min-w-0 items-center gap-2 text-ck-nav-muted lg:flex">
        <span className="truncate text-ck-nav-subtle font-medium tracking-wide uppercase">Ahmed Red Cars</span>
        <AppIcon name="chevron-right" size="sm" className="shrink-0 text-ck-disabled" />
        <span className="truncate font-semibold text-ck-nav-ink">{section}</span>
      </div>
      <p className="min-w-0 flex-1 truncate text-ck-nav-ink font-medium lg:hidden">{section}</p>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={searchPlaceholder}
        className={cn(
          "group hidden h-10 w-60 shrink-0 items-center gap-2.5 rounded-ck-lg border border-ck-line bg-ck-sunken/50 px-3 text-ck-sm font-medium text-ck-subtle transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-ck-brand/30 hover:bg-ck-surface hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ck-brand/40 focus-visible:ring-offset-2 md:flex lg:w-80",
        )}
      >
        <AppIcon name="search" size="sm" className="shrink-0 text-ck-brand/60" />
        <span className="truncate text-ck-muted">{searchPlaceholder}</span>
        <span className="ms-auto flex shrink-0 items-center gap-1 rounded-ck-xs border border-ck-line bg-ck-surface px-2 py-0.5 text-ck-micro font-semibold text-ck-subtle">
          <AppIcon name="command" size="sm" style={{ width: 10, height: 10 }} />K
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label={searchPlaceholder}
        className="flex size-11 items-center justify-center rounded-ck-md text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 md:hidden"
      >
        <AppIcon name="search" size="md" />
      </button>

      <div className="flex flex-1 items-center justify-end gap-2 sm:gap-3">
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
export function TopbarIconButton({
  icon,
  label,
  onClick,
  badge,
  className,
}: {
  icon: AppIconName;
  label: string;
  onClick?: () => void;
  badge?: number;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={badge ? `${label} (${badge})` : label}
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
        <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-ck-surface bg-ck-brand-soft px-1 text-ck-brand-ink font-medium leading-none text-on-brand">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
}