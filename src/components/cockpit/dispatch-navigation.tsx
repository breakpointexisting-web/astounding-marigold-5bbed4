"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Command, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { AppIcon } from "@/components/shared/app-icon";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { NavGroup } from "./ck-shell";

type NavigationProps = {
  groups: NavGroup[];
  active: string;
  lang: Locale;
  onSelect: (id: string) => void;
};

function Directory({ groups, active, lang, onSelect, compact }: NavigationProps & {
  compact?: boolean;
}) {
  return (
    <nav className="dispatch-directory scrollbar-hide" aria-label={lang === "fr" ? "Navigation principale" : "التنقل الرئيسي"}>
      {groups.map(group => {
        const items = group.items;
        if (!items.length) return null;
        return (
          <div key={group.key} className="dispatch-nav-group">
            {!compact && <div className="dispatch-label">{group.label}</div>}
            <ul>
              {items.map(item => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={active === item.id ? "page" : undefined}
                    aria-label={compact ? item.label : undefined}
                    title={compact ? item.label : undefined}
                    onClick={() => onSelect(item.id)}
                  >
                    <AppIcon name={item.icon} size="sm" tone="current" />
                    {!compact && <span className="min-w-0 flex-1 text-start">{item.label}</span>}
                    {!!item.count && <span className="dispatch-nav-count" aria-hidden="true">{item.count > 99 ? "99+" : item.count}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function DispatchHeader({ groups, active, lang, onSelect, searchLabel, onSearch, onSignOut, right, className }: NavigationProps & {
  searchLabel: string;
  onSearch: () => void;
  onSignOut?: () => void;
  right: React.ReactNode;
  className?: string;
}) {
  const [drawer, setDrawer] = React.useState(false);
  const directoryLabel = lang === "fr" ? "Toutes les sections" : "جميع الأقسام";

  React.useEffect(() => {
    const breakpoint = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (breakpoint.matches) setDrawer(false); };
    breakpoint.addEventListener("change", closeOnDesktop);
    return () => breakpoint.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <header className="dispatch-header midnight-topbar">
      <div className={["dispatch-masthead", className].filter(Boolean).join(" ")}>
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Trigger asChild>
            <button className="dispatch-mobile-menu" type="button" aria-label={lang === "fr" ? "Ouvrir le menu" : "فتح القائمة"}><Menu size={21} /></button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dispatch-drawer-overlay" />
            <Dialog.Content className="dispatch-drawer">
              <div className="dispatch-drawer-heading">
                <Dialog.Title>{directoryLabel}</Dialog.Title>
                <Dialog.Close className="dispatch-plain-icon" aria-label={lang === "fr" ? "Fermer le menu" : "إغلاق القائمة"}><X size={20} /></Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">{lang === "fr" ? "Choisissez une section de votre espace de travail." : "اختر قسمًا من مساحة عملك."}</Dialog.Description>
              <Directory groups={groups} active={active} lang={lang} onSelect={id => { onSelect(id); setDrawer(false); }} />
              {onSignOut && <button className="dispatch-drawer-signout" type="button" onClick={() => { setDrawer(false); onSignOut(); }}>
                <AppIcon name="logout" size="sm" tone="current" />
                {lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}
              </button>}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="dispatch-brand">
          <span className="dispatch-brand-mark" aria-hidden="true"><img src="/logo-agence.png" alt="" width="36" height="36" /></span>
          <span><strong>AHMED RED CARS</strong><small>{lang === "fr" ? "ESPACE DE GESTION" : "مساحة الإدارة"}</small></span>
        </div>
        <button className="dispatch-search" type="button" onClick={onSearch} aria-label={searchLabel}>
          <Search size={17} aria-hidden="true" />
          <span>{lang === "fr" ? "Rechercher dans l’agence" : "البحث في الوكالة"}</span>
          <kbd><Command size={12} aria-hidden="true" /> K</kbd>
        </button>
        <div className="dispatch-tools">{right}</div>
      </div>
    </header>
  );
}

export function DispatchRail({ groups, active, lang, onSelect, compact, onToggle, agency, onSignOut, extra }: NavigationProps & {
  compact: boolean;
  onToggle: () => void;
  agency: string;
  onSignOut?: () => void;
  extra?: React.ReactNode;
}) {
  const Panel = compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = compact
    ? lang === "fr" ? "Déplier la navigation" : "توسيع القائمة"
    : lang === "fr" ? "Replier la navigation" : "طي القائمة";
  return (
    <aside className="dispatch-rail midnight-sidebar" data-compact={compact}>
      <div className="dispatch-rail-heading">
        <div className="dispatch-rail-brand" aria-label="AHMED RED CARS">
          <img src="/logo-agence.png" alt="" width="32" height="32" />
          {!compact && <span><strong>AHMED RED CARS</strong><small>{lang === "fr" ? "ESPACE DE GESTION" : "مساحة الإدارة"}</small></span>}
        </div>
        <button className="dispatch-plain-icon" type="button" title={toggleLabel} aria-label={toggleLabel} aria-expanded={!compact} onClick={onToggle}><Panel size={17} aria-hidden="true" /></button>
      </div>
      {!compact && <div className="dispatch-rail-divider" aria-hidden="true" />}
      <Directory groups={groups} active={active} lang={lang} onSelect={onSelect} compact={compact} />
      <div className="dispatch-agency">
        {extra}
        {agency && <span className="dispatch-agency-caption" title={agency}><ArrowUpRight size={16} aria-hidden="true" />{!compact && <span><small className="dispatch-label">{lang === "fr" ? "Agence" : "الوكالة"}</small><strong>{agency}</strong></span>}</span>}
        {onSignOut && <button className="dispatch-plain-icon" type="button" onClick={onSignOut}
          aria-label={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"} title={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}>
          <LogOut size={17} aria-hidden="true" />
        </button>}
      </div>
    </aside>
  );
}
