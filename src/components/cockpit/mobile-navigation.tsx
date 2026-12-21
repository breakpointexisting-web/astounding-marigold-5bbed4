"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronRight, MoreHorizontal, Plus, X } from "lucide-react";
import { AppIcon } from "@/components/shared/app-icon";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { NavGroup, NavItem } from "./ck-shell";
import { MobileSheetHandle } from "./mobile-sheet-handle";
import { MOBILE_SHELL_QUERY, isKeyboardViewportOccluded, restoreNavigationAfterResize } from "@/lib/mobile-shell";

export function mobileDockItems(groups: NavGroup[]): NavItem[] {
  const items = groups.flatMap(group => group.items);
  const home = items.find(item => item.id === "dashboard");
  const fleet = items.find(item => item.id === "vehicles");
  const reservations = items.find(item => item.id === "reservations");
  const alternatives = items.filter(item => !["dashboard", "vehicles", "reservations"].includes(item.id));
  return [home, fleet ?? alternatives.shift(), reservations ?? alternatives.shift()].filter((item): item is NavItem => Boolean(item));
}

/** Shortcuts are selected only from the already authorized navigation. */
export function mobileQuickItems(groups: NavGroup[]): NavItem[] {
  const items = groups.flatMap(group => group.items);
  return ["clients", "calendar", "invoices"].map(id => items.find(item => item.id === id)).filter((item): item is NavItem => Boolean(item));
}

export function mobileRemainingGroups(groups: NavGroup[], slots: NavItem[], quick: NavItem[]): NavGroup[] {
  const quickIds = new Set(quick.map(item => item.id));
  const dockIds = new Set(slots.map(item => item.id));
  return groups.map(group => ({ ...group, items: group.items.filter(item => !quickIds.has(item.id) && (!dockIds.has(item.id) || Boolean(item.count))) })).filter(group => group.items.length);
}

/** The same role-filtered groups used by the desktop rail drive the mobile menu. */
export function MobileNavigation({ groups, active, lang, onSelect, onCreateReservation, onCreateVehicle }: {
  groups: NavGroup[]; active: string; lang: Locale; onSelect: (id: string) => void;
  onCreateReservation?: () => void; onCreateVehicle?: () => void;
}) {
  const [sheet, setSheet] = React.useState<"more" | "create" | null>(null);
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);
  const createTrigger = React.useRef<HTMLButtonElement>(null);
  const moreTrigger = React.useRef<HTMLButtonElement>(null);
  const fr = lang === "fr";
  const slots = mobileDockItems(groups);
  const quick = mobileQuickItems(groups);
  const remainingGroups = mobileRemainingGroups(groups, slots, quick);
  const canCreate = Boolean(onCreateReservation || onCreateVehicle);
  const hasDirect = slots.some(item => item.id === active);

  React.useEffect(() => {
    const media = window.matchMedia(MOBILE_SHELL_QUERY);
    const close = () => { if (!media.matches) setSheet(null); };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);

  React.useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let initialHeight = viewport.height;
    let editingSession = false;
    let frame = 0;
    const editing = () => {
      const target = document.activeElement;
      return target instanceof HTMLElement && (target.matches("input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true]") || target.isContentEditable);
    };
    const onFocus = () => {
      if (editing() && !editingSession) { initialHeight = viewport.height; editingSession = true; }
    };
    const onResize = () => setKeyboardOpen(editing() && isKeyboardViewportOccluded(initialHeight, viewport.height, viewport.scale));
    const onBlur = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!editing()) { editingSession = false; setKeyboardOpen(false); }
      });
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    viewport.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      viewport.removeEventListener("resize", onResize);
    };
  }, []);

  const button = (item: NavItem) => <button key={item.id} type="button" className="mobile-dock-item" aria-label={item.id === "dashboard" ? (fr ? "Accueil" : "الرئيسية") : item.label}
    aria-current={active === item.id ? "page" : undefined} onClick={() => onSelect(item.id)}>
    <AppIcon name={item.icon} size="md" tone="current" />
    {item.id === "reservations" && fr ? <><span className="mobile-label-full">{item.label}</span><span className="mobile-label-short" aria-hidden="true">Résa.</span></> : <span>{item.id === "dashboard" ? (fr ? "Accueil" : "الرئيسية") : item.label}</span>}
  </button>;

  return <nav className="mobile-dock" data-keyboard-open={keyboardOpen || undefined} inert={keyboardOpen} aria-label={fr ? "Navigation mobile" : "التنقل عبر الهاتف"}>
    {slots.slice(0, 2).map(button)}
    {canCreate && <Dialog.Root open={sheet === "create"} onOpenChange={open => setSheet(open ? "create" : null)}>
      <Dialog.Trigger asChild><button ref={createTrigger} type="button" className="mobile-dock-create" aria-label={fr ? "Créer" : "إنشاء"}>
        <span><Plus size={23} aria-hidden="true" /></span><small>{fr ? "Créer" : "إنشاء"}</small>
      </button></Dialog.Trigger>
      <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content dir={fr ? "ltr" : "rtl"} aria-modal="true" className="mobile-sheet" onCloseAutoFocus={event => restoreNavigationAfterResize(event, createTrigger.current)}>
        <MobileSheetHandle onDismiss={() => setSheet(null)} />
        <div className="mobile-sheet-heading"><Dialog.Title>{fr ? "Créer" : "إنشاء"}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={fr ? "Fermer" : "إغلاق"}><X size={20} /></Dialog.Close></div>
        <Dialog.Description className="sr-only">{fr ? "Choisissez une action." : "اختر إجراءً."}</Dialog.Description>
        <div className="mobile-sheet-body"><div className="mobile-sheet-list mobile-create-list">
          {onCreateReservation && <button type="button" aria-label={fr ? "Nouvelle réservation" : "حجز جديد"} onClick={() => { setSheet(null); onCreateReservation(); }}><span className="mobile-create-icon"><AppIcon name="calendar-add" size="md" tone="current" /></span><span className="mobile-create-copy"><strong>{fr ? "Nouvelle réservation" : "حجز جديد"}</strong><small>{fr ? "Créer un dossier" : "إنشاء ملف"}</small></span><ChevronRight className="mobile-row-arrow" size={16} aria-hidden="true" /></button>}
          {onCreateVehicle && <button type="button" aria-label={fr ? "Nouveau véhicule" : "مركبة جديدة"} onClick={() => { setSheet(null); onCreateVehicle(); }}><span className="mobile-create-icon"><AppIcon name="fleet" size="md" tone="current" /></span><span className="mobile-create-copy"><strong>{fr ? "Nouveau véhicule" : "مركبة جديدة"}</strong><small>{fr ? "Ajouter au parc" : "إضافة إلى الأسطول"}</small></span><ChevronRight className="mobile-row-arrow" size={16} aria-hidden="true" /></button>}
        </div></div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>}
    {slots.slice(2).map(button)}
    <Dialog.Root open={sheet === "more"} onOpenChange={open => setSheet(open ? "more" : null)}>
      <Dialog.Trigger asChild><button ref={moreTrigger} type="button" className="mobile-dock-item" aria-current={!hasDirect ? "page" : undefined}>
        <MoreHorizontal size={21} aria-hidden="true" /><span>{fr ? "Plus" : "المزيد"}</span>
      </button></Dialog.Trigger>
      <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content dir={fr ? "ltr" : "rtl"} aria-modal="true" className="mobile-sheet" onCloseAutoFocus={event => restoreNavigationAfterResize(event, moreTrigger.current)}>
        <MobileSheetHandle onDismiss={() => setSheet(null)} />
        <div className="mobile-sheet-heading"><Dialog.Title>{fr ? "Tous les modules" : "جميع الأقسام"}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={fr ? "Fermer" : "إغلاق"}><X size={20} /></Dialog.Close></div>
        <Dialog.Description className="sr-only">{fr ? "Choisissez une section de votre espace de travail." : "اختر قسمًا من مساحة عملك."}</Dialog.Description>
        <div className="mobile-sheet-body">
          {quick.length > 0 && <section className="mobile-quick"><h3>{fr ? "Accès rapide" : "وصول سريع"}</h3><div className="mobile-quick-grid">{quick.map(item => <button type="button" key={item.id} aria-current={active === item.id ? "page" : undefined} onClick={() => { setSheet(null); onSelect(item.id); }}>
            <span className="mobile-quick-icon"><AppIcon name={item.icon} size="md" tone="current" />{Boolean(item.count) && <small>{item.count}</small>}</span><span>{item.label}</span>
          </button>)}</div></section>}
          <div className="mobile-sheet-groups">{remainingGroups.map(group => <section key={group.key}>
            <h3>{group.label}</h3><div className="mobile-sheet-list">{group.items.map(item => <button type="button" key={item.id} aria-current={active === item.id ? "page" : undefined} onClick={() => { setSheet(null); onSelect(item.id); }}>
              <AppIcon name={item.icon} size="md" tone="current" /><span>{item.label}</span>{Boolean(item.count) && <small className="mobile-count">{item.count}</small>}<ChevronRight className="mobile-row-arrow" size={16} aria-hidden="true" />
            </button>)}</div>
          </section>)}</div>
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </nav>;
}
