"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * STRUCTURE DES FORMULAIRES — une seule grammaire pour toute l'application.
 *
 *   <FormNav items={…} />          sommaire cliquable (formulaires longs)
 *   <FormSection …>champs</FormSection>   un thème = une carte titrée
 *   <FormSummary …>lignes</FormSummary>   total calculé, toujours visible
 *
 * Ces composants ne portent que la présentation : noms, identifiants et
 * validation des champs restent dans chaque formulaire.
 * Styles : src/app/aurora-modules.css.
 */
export type FormText = string | { fr: string; ar: string };
export type FormTone = "indigo" | "teal" | "blue" | "amber" | "pink";

function useFormText() {
  const { lang } = useI18n();
  return (text: FormText) => (typeof text === "string" ? text : text[lang === "ar" ? "ar" : "fr"]);
}

export function FormSection({ id, icon, tone = "indigo", title, description, action, className, children }: {
  id?: string;
  icon: AppIconName;
  tone?: FormTone;
  title: FormText;
  description?: FormText;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const text = useFormText();
  const titleId = useId();
  return (
    <section id={id} role="group" aria-labelledby={titleId} data-slot="form-section" data-tone={tone} className={cn("form-section", className)}>
      <header className="form-section-head">
        <span className="form-section-icon" aria-hidden="true"><AppIcon name={icon} /></span>
        <div className="form-section-heading">
          <h3 id={titleId}>{text(title)}</h3>
          {description && <p>{text(description)}</p>}
        </div>
        {action}
      </header>
      <div className="form-section-body">{children}</div>
    </section>
  );
}

export function FormNav({ items }: { items: { id: string; label: FormText }[] }) {
  const text = useFormText();
  const { lang } = useI18n();
  const [active, setActive] = useState<string | undefined>(items[0]?.id);
  const key = items.map(item => item.id).join(" ");

  useEffect(() => {
    const sections = key.split(" ").map(id => document.getElementById(id)).filter((node): node is HTMLElement => node !== null);
    const scroller = sections[0]?.closest<HTMLElement>("[data-form-scroll], [data-slot=dialog-body]");
    if (!scroller) return;
    const update = () => {
      const top = scroller.getBoundingClientRect().top;
      const atEnd = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      const passed = sections.filter(section => section.getBoundingClientRect().top - top <= 90);
      setActive((atEnd ? sections.at(-1) : passed.at(-1) ?? sections[0])?.id);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [key]);

  return (
    <nav className="form-nav" aria-label={lang === "ar" ? "أقسام النموذج" : "Sections du formulaire"}>
      {items.map((item, index) => (
        <button key={item.id} type="button" aria-current={active === item.id ? "step" : undefined}
          onClick={() => {
            const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const section = document.getElementById(item.id);
            const scroller = section?.closest<HTMLElement>("[data-form-scroll], [data-slot=dialog-body]");
            if (section && scroller) {
              const navHeight = scroller.querySelector<HTMLElement>(".form-nav")?.getBoundingClientRect().height ?? 0;
              const paddingTop = Number.parseFloat(window.getComputedStyle(scroller).paddingTop) || 0;
              const top = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - navHeight - paddingTop - 16;
              scroller.scrollTo({ top: Math.max(0, top), behavior: calm ? "auto" : "smooth" });
            } else {
              section?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
            }
          }}>
          <span aria-hidden="true">{index + 1}</span>{text(item.label)}
        </button>
      ))}
    </nav>
  );
}

export function FormSummary({ title, rows, totalLabel, total, note, empty, children }: {
  title: FormText;
  rows?: { label: ReactNode; value: ReactNode }[];
  totalLabel?: ReactNode;
  total?: ReactNode;
  note?: ReactNode;
  /** Affiché tant que le calcul n'est pas possible. */
  empty?: FormText;
  children?: ReactNode;
}) {
  const text = useFormText();
  return (
    <aside className="form-summary" aria-label={text(title)}>
      <p className="form-summary-title"><AppIcon name="wallet" size="sm" />{text(title)}</p>
      {total == null ? empty && <p className="form-summary-empty">{text(empty)}</p> : <>
        <p className="form-summary-total"><span>{totalLabel}</span><strong><bdi>{total}</bdi></strong>{note && <small>{note}</small>}</p>
        {rows && rows.length > 0 && <dl>{rows.map((row, index) => <div key={index}><dt>{row.label}</dt><dd><bdi>{row.value}</bdi></dd></div>)}</dl>}
      </>}
      {children}
    </aside>
  );
}
