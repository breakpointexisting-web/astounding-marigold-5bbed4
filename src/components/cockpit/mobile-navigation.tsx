"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { MoreHorizontal, Plus, X } from "lucide-react";
import { AppIcon } from "@/components/shared/app-icon";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import type { NavGroup, NavItem } from "./ck-shell";
import { MOBILE_SHELL_QUERY, restoreNavigationAfterResize } from "@/lib/mobile-shell";

export function mobileDockItems(groups: NavGroup[]): NavItem[] {
  const items = groups.flatMap(group => group.items);
  const home = items.find(item => item.id === "dashboard");
  const fleet = items.find(item => item.id === "vehicles");
  const reservations = items.find(item => item.id === "reservations");
  const alternatives = items.filter(item => !["dashboard", "vehicles", "reservations"].includes(item.id));
  return [home, fleet ?? alternatives.shift(), reservations ?? alternatives.shift()].filter((item): item is NavItem => Boolean(item));
}

/** The same role-filtered groups used by the desktop rail drive the mobile menu. */
export function MobileNavigation({ groups, active, lang, onSelect, onCreateReservation, onCreateVehicle }: {
  groups: NavGroup[]; active: string; lang: Locale; onSelect: (id: string) => void;
  onCreateReservation?: () => void; onCreateVehicle?: () => void;
}) {
  const [sheet, setSheet] = React.useState<"more" | "create" | null>(null);
  const [keyboardOpen, setKeyboardOpen] = React.useState(false);
  const fr = lang === "fr";
  const slots = mobileDockItems(groups);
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
    let frame = 0;
    const editing = () => {
      const target = document.activeElement;
      return target instanceof HTMLElement && (target.matches("input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true]") || target.isContentEditable);
    };
    const onFocus = () => { if (editing()) initialHeight = viewport.height; };
    const onResize = () => setKeyboardOpen(editing() && initialHeight - viewport.height > 120);
    const onBlur = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (!editing()) setKeyboardOpen(false); }); };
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
      <Dialog.Trigger asChild><button type="button" className="mobile-dock-create" aria-label={fr ? "Créer" : "إنشاء"}>
        <span><Plus size={23} aria-hidden="true" /></span><small>{fr ? "Créer" : "إنشاء"}</small>
      </button></Dialog.Trigger>
      <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content dir={fr ? "ltr" : "rtl"} aria-modal="true" className="mobile-sheet" onCloseAutoFocus={restoreNavigationAfterResize}>
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <div className="mobile-sheet-heading"><Dialog.Title>{fr ? "Créer" : "إنشاء"}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={fr ? "Fermer" : "إغلاق"}><X size={20} /></Dialog.Close></div>
        <Dialog.Description className="mobile-sheet-description">{fr ? "Choisissez une action." : "اختر إجراءً."}</Dialog.Description>
        <div className="mobile-sheet-list">
          {onCreateReservation && <button type="button" onClick={() => { setSheet(null); onCreateReservation(); }}><AppIcon name="calendar-add" size="md" tone="current" /><span>{fr ? "Nouvelle réservation" : "حجز جديد"}</span></button>}
          {onCreateVehicle && <button type="button" onClick={() => { setSheet(null); onCreateVehicle(); }}><AppIcon name="fleet" size="md" tone="current" /><span>{fr ? "Nouveau véhicule" : "مركبة جديدة"}</span></button>}
        </div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>}
    {slots.slice(2).map(button)}
    <Dialog.Root open={sheet === "more"} onOpenChange={open => setSheet(open ? "more" : null)}>
      <Dialog.Trigger asChild><button type="button" className="mobile-dock-item" aria-current={!hasDirect ? "page" : undefined}>
        <MoreHorizontal size={21} aria-hidden="true" /><span>{fr ? "Plus" : "المزيد"}</span>
      </button></Dialog.Trigger>
      <Dialog.Portal><Dialog.Overlay className="mobile-sheet-overlay" /><Dialog.Content dir={fr ? "ltr" : "rtl"} aria-modal="true" className="mobile-sheet" onCloseAutoFocus={restoreNavigationAfterResize}>
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <div className="mobile-sheet-heading"><Dialog.Title>{fr ? "Toutes les sections" : "جميع الأقسام"}</Dialog.Title><Dialog.Close className="mobile-sheet-close" aria-label={fr ? "Fermer" : "إغلاق"}><X size={20} /></Dialog.Close></div>
        <Dialog.Description className="mobile-sheet-description">{fr ? "Votre espace de travail" : "مساحة عملك"}</Dialog.Description>
        <div className="mobile-sheet-groups">{groups.map(group => <section key={group.key}>
          <h3>{group.label}</h3><div className="mobile-sheet-list">{group.items.map(item => <button type="button" key={item.id} aria-current={active === item.id ? "page" : undefined} onClick={() => { setSheet(null); onSelect(item.id); }}>
            <AppIcon name={item.icon} size="md" tone="current" /><span>{item.label}</span>{Boolean(item.count) && <small>{item.count}</small>}
          </button>)}</div>
        </section>)}</div>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </nav>;
}
