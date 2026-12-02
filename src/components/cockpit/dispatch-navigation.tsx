"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { ArrowUpRight, Command, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { AppIcon } from "@/components/shared/app-icon";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { NavGroup, NavItem } from "./ck-shell";

const PRIMARY = ["dashboard", "reservations", "vehicles", "calendar"];

type NavigationProps = {
  groups: NavGroup[];
  active: string;
  lang: Locale;
  onSelect: (id: string) => void;
};

function Directory({ groups, active, lang, onSelect, compact, primary }: NavigationProps & {
  compact?: boolean;
  primary?: boolean;
}) {
  return (
    <nav className="dispatch-directory ck-scroll" aria-label={lang === "fr" ? "Navigation principale" : "التنقل الرئيسي"}>
      {groups.map(group => {
        const items = group.items.filter(item => primary || !PRIMARY.includes(item.id));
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
  const primary = PRIMARY.map(id => groups.flatMap(group => group.items).find(item => item.id === id))
    .filter((item): item is NavItem => Boolean(item));
  const directoryLabel = lang === "fr" ? "Toutes les sections" : "جميع الأقسام";

  React.useEffect(() => {
    const breakpoint = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (breakpoint.matches) setDrawer(false); };
    breakpoint.addEventListener("change", closeOnDesktop);
    return () => breakpoint.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <header className="dispatch-header">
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
              <Directory groups={groups} active={active} lang={lang} onSelect={id => { onSelect(id); setDrawer(false); }} primary />
              {onSignOut && <button className="dispatch-drawer-signout" type="button" onClick={() => { setDrawer(false); onSignOut(); }}>
                <AppIcon name="logout" size="sm" tone="current" />
                {lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}
              </button>}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="dispatch-brand">
          <span className="dispatch-brand-mark" aria-hidden="true"><svg width="25" height="25" viewBox="0 0 26 26" fill="none"><path d="M4 20 12 6h4l-8 14H4Zm8 0 8-14h3l-8 14h-3Z" fill="currentColor" /></svg></span>
          <span><strong>AHMED RED CARS</strong><small>{lang === "fr" ? "ESPACE DE GESTION" : "مساحة الإدارة"}</small></span>
        </div>
        <button className="dispatch-search" type="button" onClick={onSearch} aria-label={searchLabel}>
          <Search size={17} aria-hidden="true" />
          <span>{lang === "fr" ? "Rechercher dans l’agence" : "البحث في الوكالة"}</span>
          <kbd><Command size={12} aria-hidden="true" /> K</kbd>
        </button>
        <div className="dispatch-tools">{right}</div>
      </div>
      <nav className="dispatch-primary" aria-label={lang === "fr" ? "Opérations courantes" : "العمليات اليومية"}>
        {primary.map(item => (
          <button key={item.id} type="button" aria-current={active === item.id ? "page" : undefined} onClick={() => onSelect(item.id)}>
            <AppIcon name={item.icon} size="sm" tone="current" />
            <span>{item.label}</span>
            {active === item.id && <motion.span className="dispatch-active-rule" layoutId="dispatch-active-rule" transition={{ duration: .22, ease: "easeOut" }} aria-hidden="true" />}
          </button>
        ))}
      </nav>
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
    <aside className="dispatch-rail" data-compact={compact}>
      <div className="dispatch-rail-heading">
        {!compact && <span className="dispatch-label">{lang === "fr" ? "Espace de travail" : "مساحة العمل"}</span>}
        <button className="dispatch-plain-icon" type="button" title={toggleLabel} aria-label={toggleLabel} onClick={onToggle}><Panel size={17} aria-hidden="true" /></button>
      </div>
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
