"use client";

/* ============================================================
   RECHERCHE GLOBALE — ⌘K — PALETTE CANONIQUE (phase 3).
   ------------------------------------------------------------
   `CommandPalette` est la palette unique de l'app (cf. spec
   phase 2 § 2.3) : trois états (requête vide / résultats /
   aucun résultat), navigation clavier complète (↑ ↓ ⏎ Échap),
   focus piégé, restitution du focus à la fermeture, branchée sur
   l'index réel de l'API (`snapshot.searchIndex`). Aucune
   dépendance : 120 lignes plutôt qu'un composant opaque.
   `global-search.tsx` (coque legacy) a été supprimé à la bascule de la
   coque en phase 4, étape 13 — cette palette est désormais la seule
   recherche globale, branchée sur l'app via `onSearchSelect`.
   ============================================================ */

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PlateBadge } from "./ck-primitives";
import type { Locale, SearchIndexEntry } from "@/lib/cockpit/dashboard-types";

const KIND_ICON: Record<SearchIndexEntry["kind"], AppIconName> = {
  vehicle: "fleet",
  client: "clients",
  reservation: "reservation",
  invoice: "invoice",
};

const KIND_LABEL: Record<SearchIndexEntry["kind"], Record<Locale, string>> = {
  vehicle: { fr: "Véhicule", ar: "مركبة" },
  client: { fr: "Client", ar: "عميل" },
  reservation: { fr: "Réservation", ar: "حجز" },
  invoice: { fr: "Facture", ar: "فاتورة" },
};

export function CommandPalette({
  open,
  onClose,
  index,
  lang,
  onSelect,
  placeholder,
  emptyLabel,
  quickActions,
}: {
  open: boolean;
  onClose: () => void;
  index: SearchIndexEntry[];
  lang: Locale;
  onSelect: (entry: SearchIndexEntry) => void;
  placeholder: string;
  emptyLabel: string;
  quickActions?: { id: string; label: string; icon: AppIconName; onSelect: () => void }[];
}) {
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const [prevOpen, setPrevOpen] = React.useState(open);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  // Déclencheur à restituer à la fermeture (phase 5 étape 3) : la palette
  // ne restituait pas le focus — après Échap, le focus retombait sur
  // <body> au lieu du bouton qui avait ouvert ⌘K (vérifié au clavier).
  const triggerRef = React.useRef<HTMLElement | null>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setActive(0);
    }
  }

  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return index
      .filter((entry) =>
        `${entry.label} ${entry.meta} ${entry.plate ?? ""}`.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [index, query]);

  const showQuick = query.trim().length === 0 && (quickActions?.length ?? 0) > 0;
  const rows = showQuick ? quickActions!.length : results.length;

  React.useEffect(() => {
    if (open) {
      // Mémorise le déclencheur AVANT de déplacer le focus vers l'input.
      triggerRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(timer);
    }
    // Fermeture : restitution du focus au déclencheur s'il existe encore
    // dans le document (sinon le focus reste où le navigateur le met).
    if (triggerRef.current && document.contains(triggerRef.current)) {
      triggerRef.current.focus();
    }
    triggerRef.current = null;
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActive((prev) => (rows === 0 ? 0 : (prev + 1) % rows));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setActive((prev) => (rows === 0 ? 0 : (prev - 1 + rows) % rows));
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (showQuick) quickActions![active]?.onSelect();
        else if (results[active]) onSelect(results[active]);
        onClose();
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, rows, active, results, showQuick, quickActions, onSelect]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-[var(--ck-scrim)] px-4 pt-[12vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={placeholder}
        className="dispatch-command w-full max-w-140"
      >
        <div className="flex items-center gap-2.5 border-b border-ck-line px-3.5">
          <AppIcon name="search" size="sm" className="shrink-0 text-ck-subtle" />
          <input
            ref={inputRef}
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="ck-search-results"
            aria-activedescendant={rows > 0 ? `ck-search-row-${active}` : undefined}
            className="h-12 w-full bg-transparent text-ck-body text-ck-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus placeholder:text-ck-subtle [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd className="shrink-0 rounded-ck-xs border border-ck-line px-1.5 py-0.5 text-ck-meta font-medium text-ck-subtle">
            ESC
          </kbd>
        </div>

        <ul id="ck-search-results" role="listbox" className="ck-scroll max-h-[min(52vh,380px)] overflow-y-auto p-1.5">
          {showQuick
            ? quickActions!.map((action, index) => (
                <li key={action.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    id={`ck-search-row-${index}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      action.onSelect();
                      onClose();
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-ck-sm px-2.5 py-2 text-start text-ck-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
                      index === active ? "bg-ck-selected text-ck-ink" : "text-ck-text hover:bg-ck-hover",
                    )}
                  >
                    <AppIcon name={action.icon} size="sm" className="text-ck-subtle" />
                    <span className="flex-1 truncate">{action.label}</span>
                    <AppIcon name="chevron-right" size="sm" className="text-ck-disabled" />
                  </button>
                </li>
              ))
            : results.map((entry, index) => (
                <li key={entry.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    id={`ck-search-row-${index}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onSelect(entry);
                      onClose();
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-ck-sm px-2.5 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
                      index === active ? "bg-ck-selected" : "hover:bg-ck-hover",
                    )}
                  >
                    <AppIcon name={KIND_ICON[entry.kind]} size="sm" className="shrink-0 text-ck-subtle" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ck-sm font-medium text-ck-ink">{entry.label}</span>
                      <span className={cn("block truncate text-ck-sm", index === active ? "text-ck-muted" : "text-ck-subtle")}>{entry.meta}</span>
                    </span>
                    {entry.plate ? <PlateBadge plate={entry.plate} compact /> : null}
                    <span className={cn("shrink-0 text-ck-meta", index === active ? "text-ck-muted" : "text-ck-subtle")}>
                      {KIND_LABEL[entry.kind][lang]}
                    </span>
                  </button>
                </li>
              ))}

          {!showQuick && results.length === 0 ? (
            <li className="px-3 py-8 text-center">
              <p className="text-ck-sm font-medium text-ck-ink">{emptyLabel}</p>
              <p className="mt-1 text-ck-meta text-ck-subtle">
                {lang === "fr"
                  ? "Essaie un nom ou une référence."
                  : "جرّب اسمًا أو مرجعًا."}
              </p>
            </li>
          ) : null}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-ck-line bg-ck-sunken/50 px-3.5 py-2 text-ck-sm text-ck-subtle">
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-ck-line bg-ck-surface px-1">↑</kbd>
              <kbd className="rounded border border-ck-line bg-ck-surface px-1">↓</kbd>
              {lang === "fr" ? "naviguer" : "تنقّل"}
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-ck-line bg-ck-surface px-1">⏎</kbd>
              {lang === "fr" ? "ouvrir" : "فتح"}
            </span>
          </span>
          <span>{lang === "fr" ? "Recherche globale" : "بحث شامل"}</span>
        </div>
      </motion.div>
    </div>
  );
}
