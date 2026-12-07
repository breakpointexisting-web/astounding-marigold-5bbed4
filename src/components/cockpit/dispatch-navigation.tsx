"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Building2, ChevronDown, ChevronRight, Command, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react";
import { AppIcon } from "@/components/shared/app-icon";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { NavGroup } from "./ck-shell";

type NavigationProps = {
  groups: NavGroup[];
  active: string;
  lang: Locale;
  onSelect: (id: string) => void;
};

function ArcMark() {
  return <svg className="arc-monogram" width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="9" fill="currentColor" />
            <path d="M5 27 17 11h5l-4 16h-4l1.3-4.7h-3.8L8 27Zm9-8h2.2l1.4-5ZM22 12h7.5c6 0 5.6 8-1 10l3.2 5h-5l-3.8-7.5h3c3.5 0 4.2-3.9 1.3-3.9h-2.1L21.9 27h-4Z" fill="var(--arc-wordmark)" />
          </svg>;
}

function SignOutConfirmDialog({
  open,
  lang,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  lang: Locale;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const fr = lang === "fr";
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dispatch-drawer-overlay" />
        <Dialog.Content
          dir={fr ? "ltr" : "rtl"}
          role="alertdialog"
          className="dispatch-confirm-dialog"
        >
          <div className="dispatch-confirm-head">
            <span className="dispatch-confirm-icon" aria-hidden="true">
              <LogOut size={18} />
            </span>
            <div>
              <Dialog.Title>
                {fr ? "Se déconnecter de l’espace agence ?" : "تسجيل الخروج من مساحة الوكالة؟"}
              </Dialog.Title>
              <Dialog.Description>
                {fr
                  ? "Votre session en cours sera fermée sur cet appareil."
                  : "سيتم إنهاء جلستك الحالية على هذا الجهاز."}
              </Dialog.Description>
            </div>
          </div>
          <div className="dispatch-confirm-actions">
            <Dialog.Close asChild>
              <button type="button" className="dispatch-confirm-cancel">
                {fr ? "Annuler" : "إلغاء"}
              </button>
            </Dialog.Close>
            <button
              type="button"
              className="dispatch-confirm-submit"
              onClick={() => {
                onOpenChange(false);
                onConfirm();
              }}
            >
              <LogOut size={15} aria-hidden="true" />
              {fr ? "Se déconnecter" : "تسجيل الخروج"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NavigationGroup({ group, active, lang, compact, onSelect }: Omit<NavigationProps, "groups"> & {
  group: NavGroup; compact?: boolean;
}) {
  const section = React.useRef<HTMLDetailsElement>(null);
  const selected = group.items.some(item => item.id === active);
  // Seul le groupe actif est ouvert par défaut ; les autres restent repliés
  // (tous les liens restent atteignables à 768 px de hauteur) et l'utilisateur
  // peut les déplier. Le groupe qui devient actif s'ouvre.
  React.useEffect(() => {
    if (selected && section.current) section.current.open = true;
  }, [active, selected]);

  const items = <ul>{group.items.map(item => (
    <li key={item.id}><button type="button" aria-current={active === item.id ? "page" : undefined}
      aria-label={compact ? item.label : undefined} title={compact ? item.label : undefined}
      onClick={() => onSelect(item.id)}>
      <AppIcon name={item.icon} size="sm" tone="current" />
      {!compact && <span className="min-w-0 flex-1 text-start">{item.label}</span>}
      {!!item.count && <span className="dispatch-nav-count" aria-hidden="true">{item.count > 99 ? "99+" : item.count}</span>}
      {!compact && active === item.id && <span className="nav-position" aria-hidden="true"/>}
    </button></li>
  ))}</ul>;
  if (compact) return <div className="dispatch-nav-group" role="group" aria-label={group.label}>{items}</div>;
  return <details className="dispatch-nav-group" ref={section} open={selected || undefined}>
    <summary aria-label={lang === "fr" ? `Section : ${group.label}` : `القسم: ${group.label}`}>
      <span>{group.label}</span><ChevronDown size={12} aria-hidden="true"/>
    </summary>{items}
  </details>;
}

function Directory({ groups, ...props }: NavigationProps & { compact?: boolean }) {
  return <nav className="dispatch-directory" aria-label={props.lang === "fr" ? "Navigation principale" : "التنقل الرئيسي"}>
    {groups.filter(group=>group.items.length).map(group=><NavigationGroup key={group.key} group={group} {...props}/>)}
  </nav>;
}

function AgencyIdentity({agency,lang,compact}:{agency:string;lang:Locale;compact?:boolean}) {
  return <div className="rail-passport" title={compact ? agency : undefined}>
    <svg className="passport-road" viewBox="0 0 120 72" aria-hidden="true" fill="none">
      <path d="M-8 72C25 42 37 84 68 42S96 7 126 0M-8 63C23 37 40 74 64 39S94 2 126-6M-8 54C22 32 40 65 59 36S90-3 126-12M-8 81C30 50 40 94 73 46S101 12 126 7"/>
    </svg>
    <span className="passport-mark"><Building2 size={18} aria-hidden="true"/></span>
    <div className={compact ? "sr-only" : "passport-copy"}>
      <small>{lang === "fr" ? "Espace agence" : "مساحة الوكالة"}</small>
      <strong><bdi>{agency}</bdi></strong>
    </div>
  </div>;
}

export function DispatchHeader({ groups, active, lang, agency, onSelect, searchLabel, onSearch, onSignOut, right, className }: NavigationProps & {
  agency: string;
  searchLabel: string;
  onSearch: () => void;
  onSignOut?: () => void;
  right: React.ReactNode;
  className?: string;
}) {
  const [drawer, setDrawer] = React.useState(false);
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const currentItem = groups.flatMap(group => group.items).find(item => item.id === active);
  const hasDashboard = groups.some(group => group.items.some(item => item.id === "dashboard"));
  const directoryLabel = lang === "fr" ? "Toutes les sections" : "جميع الأقسام";
  const rootLabel = agency.trim() || (lang === "fr" ? "Agence" : "الوكالة");

  React.useEffect(() => {
    const breakpoint = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (breakpoint.matches) setDrawer(false); };
    breakpoint.addEventListener("change", closeOnDesktop);
    return () => breakpoint.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <header className="dispatch-header midnight-topbar arc-mast">
      <div className={["dispatch-masthead", className].filter(Boolean).join(" ")}>
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Trigger asChild>
            <button className="dispatch-mobile-menu" type="button" aria-label={lang === "fr" ? "Ouvrir le menu" : "فتح القائمة"}><Menu size={21} /></button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="dispatch-drawer-overlay" />
            <Dialog.Content dir={lang === "ar" ? "rtl" : "ltr"} className="dispatch-drawer arc-directory">
              <div className="dispatch-drawer-heading">
                <div className="drawer-signature"><ArcMark/><div>
                  <small>AHMED RED CARS</small><Dialog.Title>{directoryLabel}</Dialog.Title>
                </div></div>
                <Dialog.Close className="dispatch-plain-icon" aria-label={lang === "fr" ? "Fermer le menu" : "إغلاق القائمة"}><X size={20} /></Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">{lang === "fr" ? "Choisissez une section de votre espace de travail." : "اختر قسمًا من مساحة عملك."}</Dialog.Description>
              {agency && <AgencyIdentity agency={agency} lang={lang}/>}
              <Directory groups={groups} active={active} lang={lang} onSelect={id => { onSelect(id); setDrawer(false); }} />
              {onSignOut && <button className="dispatch-drawer-signout" type="button" onClick={() => { setDrawer(false); setConfirmSignOut(true); }}>
                <AppIcon name="logout" size="sm" tone="current" />
                {lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}
              </button>}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="dispatch-brand">
          <ArcMark/>
          <span><strong>AHMED RED CARS</strong><small>{lang === "fr" ? "ESPACE DE GESTION" : "مساحة الإدارة"}</small></span>
        </div>
        {currentItem && <nav className="arc-location" aria-label={lang === "fr" ? "Fil d’Ariane" : "مسار التنقل"}>
          {active !== "dashboard" && hasDashboard ? (
            <button
              type="button"
              className="arc-crumb-link"
              onClick={() => onSelect("dashboard")}
              title={lang === "fr" ? "Retour au tableau de bord" : "العودة إلى لوحة التحكم"}
            >
              <bdi>{rootLabel}</bdi>
            </button>
          ) : (
            <span><bdi>{rootLabel}</bdi></span>
          )}
          <ChevronRight size={13} aria-hidden="true" />
          <strong aria-current="page">{currentItem.label}</strong>
        </nav>}
        <button className="dispatch-search" type="button" onClick={onSearch} aria-label={searchLabel}>
          <Search size={17} aria-hidden="true" />
          <span>{lang === "fr" ? "Rechercher dans l’agence" : "البحث في الوكالة"}</span>
          <kbd><Command size={12} aria-hidden="true" /> K</kbd>
        </button>
        <div className="dispatch-tools">{right}</div>
      </div>
      {onSignOut && (
        <SignOutConfirmDialog
          open={confirmSignOut}
          lang={lang}
          onOpenChange={setConfirmSignOut}
          onConfirm={onSignOut}
        />
      )}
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
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const Panel = compact ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = compact
    ? lang === "fr" ? "Déplier la navigation" : "توسيع القائمة"
    : lang === "fr" ? "Replier la navigation" : "طي القائمة";
  return (
    <aside className="dispatch-rail midnight-sidebar arc-directory" data-compact={compact}>
      {agency && <AgencyIdentity agency={agency} lang={lang} compact={compact}/>}
      <Directory groups={groups} active={active} lang={lang} onSelect={onSelect} compact={compact} />
      <div className="rail-utilities">
        {extra}
        <button className="rail-collapse" type="button" title={toggleLabel} aria-label={toggleLabel} aria-expanded={!compact} onClick={onToggle}>
          <Panel size={17} aria-hidden="true"/>{!compact && <span>{lang === "fr" ? "Réduire le menu" : "طي القائمة"}</span>}
        </button>
        {onSignOut && <button className="dispatch-plain-icon" type="button" onClick={() => setConfirmSignOut(true)}
          aria-label={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"} title={lang === "fr" ? "Déconnexion" : "تسجيل الخروج"}>
          <LogOut size={17} aria-hidden="true" />
        </button>}
      </div>
      {onSignOut && (
        <SignOutConfirmDialog
          open={confirmSignOut}
          lang={lang}
          onOpenChange={setConfirmSignOut}
          onConfirm={onSignOut}
        />
      )}
    </aside>
  );
}
