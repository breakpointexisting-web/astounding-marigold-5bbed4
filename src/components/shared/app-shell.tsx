"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/lib/i18n";

/* ============================================================
   <AppShell /> — COQUE DE L'APPLICATION
   ------------------------------------------------------------
   Barre latérale · barre du haut · zone de contenu.

   Barre latérale (≥ 1024 px) — 248 px, surface BLANCHE, filet
   de 1 px côté fin :
     · verrou de marque en haut (logo + nom + sous-titre) ;
     · groupes de navigation avec libellés 11 px capitales ;
     · entrée de 36 px : icône 20 px + libellé 13 px, rayon 8 px ;
     · état actif = lavis de marque + texte de marque + barre de
       2 px côté début (jamais un bloc rouge plein) ;
     · compteurs critiques discrets, jamais clignotants ;
     · préférences (langue, thème) et déconnexion en pied.

   Barre du haut — 64 px, surface blanche, filet bas :
     · fil d'ariane contextuel à gauche (nom de l'espace > page) ;
     · recherche globale, notifications, préférences, avatar à droite.

   Mobile (< 1024 px) — la barre latérale devient un tiroir, la barre
   du haut garde le menu, le titre de la page et les contrôles ; la
   navigation principale reste la rangée du bas, inchangée.
   ============================================================ */

export type ShellNavItem = {
  id: string;
  label: string;
  icon: AppIconName;
  group: string;
  badge?: number;
  /** Compteur critique (retards) — ton d'erreur, sans animation. */
  alert?: boolean;
};

export type ShellNavGroup = { key: string; label: string };

const SIDEBAR_WIDTH = 248;
const SIDEBAR_COLLAPSED = 72;

export function AppShellSidebar({
  items,
  groups,
  activeId,
  collapsed,
  mobileOpen,
  onNavigate,
  onCloseMobile,
  onToggleCollapsed,
  brand,
  footer,
  preferences,
}: {
  items: ShellNavItem[];
  groups: ShellNavGroup[];
  activeId: string;
  collapsed: boolean;
  mobileOpen: boolean;
  onNavigate: (id: string) => void;
  onCloseMobile: () => void;
  onToggleCollapsed: () => void;
  brand: React.ReactNode;
  footer?: React.ReactNode;
  preferences?: React.ReactNode;
}) {
  const { dir, t } = useI18n();

  return (
    <>
      {/* Voile mobile */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={cn(
          "fixed inset-0 z-40 bg-[rgba(17,19,22,0.44)] transition-opacity duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        aria-label={t("nav.mobile")}
        style={{
          width: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_WIDTH,
        }}
        className={cn(
          "app-sidebar z-50 flex shrink-0 flex-col border-e border-border bg-surface-card",
          "fixed inset-y-0 start-0 max-w-[86vw] transition-transform duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]",
          "lg:static lg:z-auto lg:max-w-none lg:translate-x-0",
          mobileOpen
            ? "translate-x-0 shadow-lg"
            : "max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full",
        )}
      >
        {/* ---- Verrou de marque ---- */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-border",
            collapsed ? "justify-center px-2" : "gap-2.5 px-4",
          )}
        >
          {brand}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t("common.close")}
            className="ms-auto flex h-9 w-9 items-center justify-center rounded-control text-text-subtitle hover:bg-surface-hover hover:text-text-title lg:hidden"
          >
            <AppIcon name="close" size="md" />
          </button>
        </div>

        {/* ---- Navigation ---- */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 scrollbar-thin">
          {groups.map((group, groupIndex) => {
            const groupItems = items.filter((item) => item.group === group.key);
            if (groupItems.length === 0) return null;
            return (
              <div key={group.key} className={cn(groupIndex > 0 && "mt-5")}>
                {!collapsed && (
                  <p className="drawer-label px-2 pb-2">{group.label}</p>
                )}
                {collapsed && groupIndex > 0 && (
                  <div className="mx-2 mb-2 border-t border-border" aria-hidden="true" />
                )}
                <ul className="flex flex-col gap-0.5">
                  {groupItems.map((item) => {
                    const isActive = item.id === activeId;
                    const button = (
                      <button
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={item.label}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          "group relative flex w-full items-center gap-2.5 rounded-control text-[13px] font-medium transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card",
                          collapsed ? "h-9 justify-center px-0" : "h-9 px-2.5",
                          isActive
                            ? "bg-brand-soft text-brand-text"
                            : "text-text-subtitle hover:bg-surface-hover hover:text-text-title",
                        )}
                      >
                        <AppIcon
                          name={item.icon}
                          size="md"
                          tone="current"
                          className={cn(
                            "shrink-0",
                            isActive
                              ? "text-brand"
                              : "text-text-muted group-hover:text-text-body",
                          )}
                        />
                        {!collapsed && (
                          <span className="min-w-0 flex-1 truncate text-start">{item.label}</span>
                        )}
                        {!collapsed && item.badge ? (
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                              item.alert
                                ? "bg-danger-soft text-danger"
                                : "bg-surface-subtle text-text-subtitle",
                            )}
                          >
                            {item.badge}
                          </span>
                        ) : null}
                        {collapsed && item.badge ? (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full",
                              item.alert ? "bg-danger" : "bg-text-muted",
                            )}
                          />
                        ) : null}
                      </button>
                    );

                    if (!collapsed) return <li key={item.id}>{button}</li>;
                    return (
                      <li key={item.id}>
                        <Tooltip>
                          <TooltipTrigger asChild>{button}</TooltipTrigger>
                          <TooltipContent side={dir === "rtl" ? "left" : "right"} sideOffset={8}>
                            {item.label}
                          </TooltipContent>
                        </Tooltip>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* ---- Préférences (mobile) / repli (desktop) ---- */}
        <div className="mt-auto shrink-0 border-t border-border px-2.5 py-2.5">
          {preferences ? <div className="lg:hidden">{preferences}</div> : null}
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Déplier la navigation" : "Replier la navigation"}
            className={cn(
              "hidden h-8 w-full items-center gap-2 rounded-control text-[12px] font-medium text-text-muted hover:bg-surface-hover hover:text-text-title lg:flex",
              collapsed ? "justify-center" : "px-2",
            )}
          >
            <AppIcon
              name={collapsed ? "chevron-right" : "chevron-left"}
              size="sm"
              className={cn("shrink-0", dir === "rtl" && "rotate-180")}
            />
            {!collapsed && <span>Replier</span>}
          </button>
          {footer ? <div className={cn("mt-2", collapsed && "flex justify-center")}>{footer}</div> : null}
        </div>
      </aside>
    </>
  );
}

/* ------------------------------------------------------------
   Barre du haut — fil d'ariane + contrôles globaux.
   ------------------------------------------------------------ */
export function AppShellTopbar({
  workspace = "AHMED RED CARS",
  section,
  onOpenMobileNav,
  children,
}: {
  workspace?: string;
  section: string;
  onOpenMobileNav: () => void;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-30 hidden h-16 shrink-0 items-center gap-4 border-b border-border bg-surface-card px-6 lg:flex">
      <div className="flex min-w-0 items-center gap-1.5 text-[13px]">
        <span className="truncate font-medium text-text-muted">{workspace}</span>
        <AppIcon name="chevron-right" size="sm" className="shrink-0 text-text-disabled" />
        <span className="truncate font-semibold text-text-title">{section}</span>
      </div>
      <div className="flex flex-1 items-center justify-end gap-1.5">
        {children}
      </div>
      <span className="sr-only">{t("nav.more")}</span>
      <button type="button" onClick={onOpenMobileNav} className="sr-only">Menu</button>
    </header>
  );
}
