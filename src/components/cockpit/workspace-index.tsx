"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Layers3, ListChecks, Route, WalletCards } from "lucide-react";
import type { Locale } from "@/lib/cockpit/dashboard-types";

export function WorkspaceIndex({ lang, movements, financeId, planning, onJump }: {
  lang: Locale;
  movements: boolean;
  financeId: string | null;
  planning: boolean;
  onJump: (id: string) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState("ck-actions-title");
  const fr = lang === "fr";
  const chapters = [
    { id: "ck-actions-title", label: fr ? "Exploitation" : "العمليات", Icon: ListChecks },
    ...(movements ? [{ id: "ck-activity-title", label: fr ? "Mouvements" : "الحركات", Icon: Route }] : []),
    ...(financeId ? [{ id: financeId, label: fr ? "Finances" : "المالية", Icon: WalletCards }] : []),
    ...(planning ? [{ id: "fleet-planning-title", label: fr ? "Planning" : "التخطيط", Icon: CalendarDays }] : []),
  ];
  const destinations = chapters.map(c => c.id).join(" ");
  useEffect(() => {
    const bar = nav.current;
    const port = bar?.closest<HTMLElement>(".dispatch-scroll");
    if (!port || !bar) return;
    const sections = Array.from(bar.parentElement?.querySelectorAll<HTMLElement>("[data-desk-target]") ?? []);
    let frame = 0;
    function readPosition() {
      frame = 0;
      if (!port || !bar || !sections.length) return;
      const atEnd = port.scrollTop > 0 && port.scrollHeight - port.clientHeight - port.scrollTop < 3;
      const edge = port.getBoundingClientRect().top + bar.offsetHeight + 48;
      const reached = sections.filter(h => h.getBoundingClientRect().top <= edge);
      const active = atEnd ? sections.at(-1) : reached.at(-1);
      setCurrent(active?.dataset.deskTarget ?? "ck-actions-title");
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(readPosition); }
    schedule();
    port.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(port);
    if (bar.parentElement) observer.observe(bar.parentElement);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); port.removeEventListener("scroll", schedule); };
  }, [destinations]);
  return <nav className="desk-filter" ref={nav} aria-label={fr ? "Sommaire du cockpit" : "فهرس لوحة القيادة"}>
    <span className="desk-filter-heading"><Layers3 size={15} aria-hidden="true"/>{fr ? "Espace de travail" : "مساحة العمل"}</span>
    <div className="desk-index-links">{chapters.map(({ id, label, Icon }) =>
      <a key={id} href={`#${id}`} aria-current={current === id ? "location" : undefined}
        onClick={e => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault(); onJump(id);
        }}>
        <Icon size={15} aria-hidden="true"/><span>{label}</span>
      </a>
    )}</div>
  </nav>;
}
