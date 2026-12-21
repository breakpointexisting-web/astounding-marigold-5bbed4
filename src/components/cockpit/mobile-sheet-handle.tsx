"use client";

import * as React from "react";

/** Only a deliberate downward drag on the handle can dismiss a sheet. */
export function shouldDismissSheet(distance: number, elapsed: number): boolean {
  return distance >= 100 || (distance >= 55 && elapsed > 0 && distance / elapsed >= 0.6);
}

export function MobileSheetHandle({ onDismiss }: { onDismiss: () => void }) {
  const drag = React.useRef<{ id: number; x: number; y: number; start: number; sheet: HTMLElement; vertical: boolean; offset: number } | null>(null);
  const settling = React.useRef<{ sheet: HTMLElement; timer: number } | null>(null);
  const clearSettlement = () => {
    const current = settling.current;
    settling.current = null;
    if (!current) return;
    window.clearTimeout(current.timer);
    current.sheet.removeAttribute("data-sheet-settling");
    current.sheet.style.removeProperty("translate");
  };
  const reset = (settle = false) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    if (settle && (current.vertical || current.offset > 0) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.sheet.setAttribute("data-sheet-settling", "");
      current.sheet.style.translate = "0 0";
      settling.current = { sheet: current.sheet, timer: window.setTimeout(clearSettlement, 220) };
    } else {
      current.sheet.removeAttribute("data-sheet-settling");
      current.sheet.style.removeProperty("translate");
    }
  };
  React.useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onPreference = () => { if (preference.matches) clearSettlement(); };
    preference.addEventListener("change", onPreference);
    return () => { preference.removeEventListener("change", onPreference); clearSettlement(); reset(); };
  }, []);
  return <div className="mobile-sheet-grip" aria-hidden="true"
    onPointerDown={event => {
      if (event.pointerType === "mouse" || !event.isPrimary || drag.current) return;
      const sheet = event.currentTarget.closest<HTMLElement>(".mobile-sheet");
      if (!sheet) return;
      // A new gesture can interrupt the return without jumping back to the top.
      const offset = sheet.hasAttribute("data-sheet-settling")
        ? Math.max(0, Number.parseFloat(getComputedStyle(sheet).translate.split(" ").at(-1) || "0") || 0)
        : 0;
      clearSettlement();
      if (offset) sheet.style.translate = `0 ${offset}px`;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: performance.now(), sheet, vertical: false, offset };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      const x = event.clientX - current.x;
      const y = event.clientY - current.y;
      if (!current.vertical && Math.abs(x) > 12 && Math.abs(x) > Math.abs(y)) { reset(true); return; }
      if (y > 8 && y > Math.abs(x)) current.vertical = true;
      if (current.vertical) current.sheet.style.translate = `0 ${Math.max(0, current.offset + y)}px`;
    }}
    onPointerUp={event => {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      const dismiss = current.vertical && shouldDismissSheet(event.clientY - current.y, performance.now() - current.start);
      reset(!dismiss);
      if (dismiss) onDismiss();
    }}
    onPointerCancel={event => { if (drag.current?.id === event.pointerId) reset(true); }}
    onLostPointerCapture={event => { if (drag.current?.id === event.pointerId) reset(true); }}
  />;
}
