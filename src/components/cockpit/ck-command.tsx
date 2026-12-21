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
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PlateBadge } from "./ck-primitives";
import type { Locale, SearchIndexEntry } from "@/lib/cockpit/dashboard-types";
import { parseReservationSearch, reservationOverlapsDay } from "@/lib/cockpit/reservation-search";
import { useI18n } from "@/lib/i18n";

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
  searchReservations,
}: {
  open: boolean;
  onClose: () => void;
  index: SearchIndexEntry[];
  lang: Locale;
  onSelect: (entry: SearchIndexEntry) => void;
  placeholder: string;
  emptyLabel: string;
  quickActions?: { id: string; label: string; icon: AppIconName; onSelect: () => void }[];
  searchReservations?: (query: string, signal: AbortSignal) => Promise<SearchIndexEntry[]>;
}) {
  const { t } = useI18n();
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const [remote, setRemote] = React.useState<{ key: string; results: SearchIndexEntry[]; failed?: boolean }>();
  const [prevOpen, setPrevOpen] = React.useState(open);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const keyboardNavigation = React.useRef(false);
  // Déclencheur à restituer à la fermeture (phase 5 étape 3) : la palette
  // ne restituait pas le focus — après Échap, le focus retombait sur
  // <body> au lieu du bouton qui avait ouvert ⌘K (vérifié au clavier).
  const triggerRef = React.useRef<HTMLElement | null>(null);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setActive(0);
      setRemote(undefined);
    }
  }

  const parsed = React.useMemo(() => parseReservationSearch(query), [query]);
  const searchKey = query.trim();
  const canSearchRemote = Boolean(searchReservations && searchKey.length >= 2 && searchKey.length <= 100 && (parsed.kind === "date" || parsed.kind === "text"));
  const remoteResult = remote?.key === searchKey ? remote : undefined;
  const remoteLoading = open && canSearchRemote && !remoteResult;

  React.useEffect(() => {
    if (!open || !canSearchRemote || !searchReservations) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchReservations(searchKey, controller.signal).then(results => {
        if (!controller.signal.aborted) setRemote({ key: searchKey, results });
      }).catch(() => {
        if (!controller.signal.aborted) setRemote({ key: searchKey, results: [], failed: true });
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, canSearchRemote, searchKey, searchReservations, query]);

  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (parsed.kind === "invalid-date" || parsed.kind === "incomplete-date") return [];
    if (parsed.kind === "date") {
      return searchReservations ? remoteResult?.results ?? [] : index.filter(entry => entry.kind === "reservation" && entry.reservationPeriod &&
        reservationOverlapsDay(entry.reservationPeriod.start, entry.reservationPeriod.end, parsed.day));
    }
    const fromServer = remoteResult?.results ?? [];
    const serverIds = new Set(fromServer.map(entry => entry.id));
    const local = index
      .filter((entry) =>
        !serverIds.has(entry.id) && `${entry.label} ${entry.meta} ${entry.plate ?? ""}`.toLowerCase().includes(q),
      )
      .slice(0, 8);
    return [...local, ...fromServer];
  }, [index, query, parsed, remoteResult, searchReservations]);

  const showQuick = query.trim().length === 0 && (quickActions?.length ?? 0) > 0;
  const rows = showQuick ? quickActions!.length : results.length;
  const activeIndex = Math.min(active, Math.max(0, rows - 1));

  React.useEffect(() => {
    if (!keyboardNavigation.current) return;
    keyboardNavigation.current = false;
    listRef.current?.querySelector(`#ck-search-row-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.target !== inputRef.current || event.isComposing) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        keyboardNavigation.current = true;
        setActive((prev) => (rows === 0 ? 0 : (prev + 1) % rows));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        keyboardNavigation.current = true;
        setActive((prev) => (rows === 0 ? 0 : (prev - 1 + rows) % rows));
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (!rows && (remoteLoading || remoteResult?.failed || parsed.kind === "invalid-date" || parsed.kind === "incomplete-date")) return;
        if (showQuick && quickActions?.[activeIndex]) {
          quickActions[activeIndex].onSelect();
          onClose();
        } else if (results[activeIndex]) {
          onSelect(results[activeIndex]);
          onClose();
        }
      }

    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, rows, activeIndex, results, showQuick, quickActions, onSelect, remoteLoading, remoteResult, parsed.kind]);

  return (
    <Dialog.Root open={open} onOpenChange={value => { if (!value) onClose(); }}>
      <Dialog.Portal container={typeof document === "undefined" ? undefined : document.querySelector<HTMLElement>(".dispatch-shell")}>
        <Dialog.Overlay className="dispatch-command-overlay" />
        <Dialog.Content
          aria-label={placeholder}
          aria-describedby={undefined}
          className="dispatch-command"
          onOpenAutoFocus={event => {
            triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            event.preventDefault();
            inputRef.current?.focus();
          }}
          onCloseAutoFocus={event => {
            const trigger = triggerRef.current;
            triggerRef.current = null;
            if (trigger?.isConnected && !trigger.closest("[inert], [aria-hidden=true]")) {
              event.preventDefault();
              trigger.focus({ preventScroll: true });
            }
          }}
        >
        <Dialog.Title className="sr-only">{placeholder}</Dialog.Title>
        <div className="dispatch-command-search flex items-center gap-2.5 px-3.5">
          <AppIcon name="search" size="sm" className="shrink-0 text-ck-subtle" />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
              setRemote(undefined);
              keyboardNavigation.current = false;
              listRef.current?.scrollTo({ top: 0 });
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="ck-search-results"
            aria-activedescendant={rows > 0 ? `ck-search-row-${activeIndex}` : undefined}
            className="dispatch-command-input text-ck-body text-ck-ink placeholder:text-ck-subtle [&::-webkit-search-cancel-button]:hidden"
          />
          {query && <button type="button" className="dispatch-command-clear" aria-label={lang === "fr" ? "Effacer la recherche" : "مسح البحث"} onClick={() => {
            setQuery(""); setActive(0); setRemote(undefined); inputRef.current?.focus();
          }}><X size={18} aria-hidden="true" /></button>}
          <Dialog.Close className="dispatch-command-close" aria-label={lang === "fr" ? "Fermer la recherche" : "إغلاق البحث"}>{lang === "fr" ? "Annuler" : "إلغاء"}</Dialog.Close>
          <kbd className="shrink-0 rounded-ck-xs border border-ck-line px-1.5 py-0.5 text-ck-meta font-medium text-ck-subtle">
            ESC
          </kbd>
        </div>

        <ul ref={listRef} id="ck-search-results" role="listbox" aria-busy={remoteLoading || undefined} className="ck-scroll max-h-[min(52vh,380px)] overflow-y-auto p-1.5">
          {showQuick
            ? quickActions!.map((action, index) => (
                <li key={action.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    id={`ck-search-row-${index}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      action.onSelect();
                      onClose();
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-ck-sm px-2.5 py-2 text-start text-ck-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
                      index === activeIndex ? "bg-ck-selected text-ck-ink" : "text-ck-text hover:bg-ck-hover",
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
                    aria-selected={index === activeIndex}
                    id={`ck-search-row-${index}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onSelect(entry);
                      onClose();
                    }}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-ck-sm px-2.5 py-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ck-nav-focus",
                      index === activeIndex ? "bg-ck-selected" : "hover:bg-ck-hover",
                    )}
                  >
                    <AppIcon name={KIND_ICON[entry.kind]} size="sm" className="shrink-0 text-ck-subtle" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-ck-sm font-medium text-ck-ink">{entry.label}</span>
                      <span className={cn("block truncate text-ck-sm", index === activeIndex ? "text-ck-muted" : "text-ck-subtle")}>{entry.meta}</span>
                      {entry.reservationStatus && <span className="block text-ck-meta text-ck-subtle">{t(`rstatus.${entry.reservationStatus}`)}</span>}
                    </span>
                    {entry.plate ? <PlateBadge plate={entry.plate} compact /> : null}
                    <span className={cn("shrink-0 text-ck-meta", index === activeIndex ? "text-ck-muted" : "text-ck-subtle")}>
                      {KIND_LABEL[entry.kind][lang]}
                    </span>
                  </button>
                </li>
              ))}

          {!showQuick && results.length === 0 && !remoteLoading && !remoteResult?.failed && parsed.kind === "text" ? (
            <li className="px-3 py-8 text-center">
              <p className="text-ck-sm font-medium text-ck-ink">{emptyLabel}</p>
              <p className="mt-1 text-ck-meta text-ck-subtle">
                {lang === "fr"
                  ? "Essaie un nom ou une référence."
                  : "جرّب اسمًا أو مرجعًا."}
              </p>
            </li>
          ) : null}
          {!showQuick && results.length === 0 && !remoteLoading && !remoteResult?.failed && parsed.kind === "date" ? (
            <li className="px-3 py-8 text-center text-ck-sm text-ck-subtle">{emptyLabel}</li>
          ) : null}
        </ul>

        {parsed.kind === "date" && !remoteLoading && !remoteResult?.failed && results.length > 0 && <p role="status" className="px-4 pb-3 text-ck-sm text-ck-subtle">
          {lang === "fr" ? `${results.length} réservation${results.length > 1 ? "s" : ""}` : `الحجوزات: ${results.length}`}
        </p>}

        {(remoteLoading || remoteResult?.failed || parsed.kind === "invalid-date" || parsed.kind === "incomplete-date") && <p role="status" className="px-4 pb-3 text-ck-sm text-ck-subtle">
          {remoteLoading ? (lang === "fr" ? "Recherche des réservations…" : "جار البحث عن الحجوزات…")
            : remoteResult?.failed ? (lang === "fr" ? "Recherche des réservations indisponible." : "البحث عن الحجوزات غير متاح.")
              : parsed.kind === "invalid-date" ? (lang === "fr" ? "Date invalide. Utilisez JJ/MM/AAAA." : "تاريخ غير صالح. استخدم يوم/شهر/سنة.")
                : (lang === "fr" ? "Saisissez une date complète : JJ/MM/AAAA." : "أدخل التاريخ كاملاً: يوم/شهر/سنة.")}
        </p>}

        <div className="dispatch-command-hints flex flex-wrap items-center justify-between gap-2 border-t border-ck-line bg-ck-sunken/50 px-3.5 py-2 text-ck-sm text-ck-subtle">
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
