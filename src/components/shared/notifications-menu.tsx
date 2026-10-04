"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarPlus,
  CalendarClock,
  CarFront,
  AlertTriangle,
  Clock,
  PenLine,
  Wrench,
  Banknote,
  Gavel,
  CheckCheck,
  RefreshCw,
  Loader2,
  ChevronRight,
  Inbox,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  countUnread,
  isUnread,
  type AppNotification,
  type NotificationKind,
  type NotificationTone,
  type NotificationsPayload,
} from "@/lib/notifications";
import { onCountersRefresh } from "@/lib/refresh-bus";

/* ============================================================
   Centre de notifications (bouton cloche de l'en-tête).

   Auparavant la cloche n'affichait qu'un compteur de maintenances et
   renvoyait vers l'onglet Maintenance : aucune nouvelle réservation,
   aucun retour en retard, aucun impayé n'était visible. Elle ouvre
   désormais un vrai fil d'événements, daté, avec les **nouvelles
   réservations en tête**.

   - actualisation automatique toutes les 60 s + au retour sur l'onglet ;
   - pastille = nombre d'événements apparus depuis la dernière lecture
     (mémorisée localement, bouton « Tout marquer comme lu ») ;
   - un clic sur une ligne ouvre l'écran concerné.
   ============================================================ */

const STORAGE_KEY = "arc.notifications.lastReadAt";
/** Lectures unitaires : ids des notifications cliquées (lues une à une). */
const STORAGE_READ_IDS_KEY = "arc.notifications.readIds";
const REFRESH_MS = 60_000;
/** Au-delà de ce nombre, la pastille affiche « 99+ » (nombre exact avant). */
const BADGE_MAX = 99;

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  reservation_new: CalendarPlus,
  reservation_pending: CalendarClock,
  departure_soon: CarFront,
  return_overdue: AlertTriangle,
  return_soon: Clock,
  signature_missing: PenLine,
  maintenance_overdue: Wrench,
  maintenance_soon: Wrench,
  payment_unpaid: Banknote,
  infraction_action: Gavel,
};

const TONE_TEXT: Record<NotificationTone, string> = {
  danger: "text-destructive",
  warning: "text-warning",
  info: "text-info",
  success: "text-success",
  neutral: "text-muted-foreground",
};

const TONE_BG: Record<NotificationTone, string> = {
  danger: "bg-destructive/10",
  warning: "bg-warning-bg dark:bg-warning/10",
  info: "bg-info/10",
  success: "bg-success/10",
  neutral: "bg-muted",
};

/** Dernière lecture mémorisée sur le poste (pas de table supplémentaire). */
function readLastReadAt(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // stockage indisponible : tout est considéré comme non lu
  }
}

/** Ids des notifications lues une à une (clic sur la ligne). */
function readReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_READ_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

function persistReadIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(STORAGE_READ_IDS_KEY, JSON.stringify([...ids]));
  } catch {
    /* stockage indisponible : la lecture unitaire ne survivra pas au rechargement */
  }
}

export function NotificationsMenu({
  onNavigate,
  className,
}: {
  onNavigate?: (tab: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastReadAt, setLastReadAt] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = () => setReloadKey((k) => k + 1);

  // Chargement du fil : au montage, à chaque actualisation demandée
  // (bouton, minuterie, retour sur l'onglet, ouverture du panneau).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/notifications", { credentials: "include" });
        if (!res.ok) throw new Error(String(res.status));
        const data: NotificationsPayload = await res.json();
        if (cancelled) return;
        const list = Array.isArray(data?.notifications) ? data.notifications : [];
        setItems(list);
        setGeneratedAt(data?.generatedAt ?? new Date().toISOString());
        setLastReadAt(readLastReadAt());
        // Purge : on ne conserve que les lectures d'éléments encore présents
        // (les éléments traités sortent du fil — inutile de garder leur id).
        const stored = readReadIds();
        const present = new Set(list.map((n) => n.id));
        const pruned = new Set([...stored].filter((id) => present.has(id)));
        if (pruned.size !== stored.size) persistReadIds(pruned);
        setReadIds(pruned);
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  // Actualisation automatique toutes les 60 s + au retour sur l'onglet
  // + immédiatement après chaque action réussie ailleurs dans l'application
  // (confirmation, maintenance terminée, retour, paiement…) via le bus.
  useEffect(() => {
    const timer = setInterval(() => setReloadKey((k) => k + 1), REFRESH_MS);
    const onFocus = () => setReloadKey((k) => k + 1);
    window.addEventListener("focus", onFocus);
    const offRefresh = onCountersRefresh(() => setReloadKey((k) => k + 1));
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      offRefresh();
    };
  }, []);

  const unreadCount = useMemo(
    () => countUnread(items, lastReadAt, readIds),
    [items, lastReadAt, readIds]
  );
  const newItems = useMemo(() => items.filter((n) => n.group === "new"), [items]);
  const alertItems = useMemo(() => items.filter((n) => n.group === "alert"), [items]);

  const markAllRead = () => {
    const stamp = generatedAt ?? new Date().toISOString();
    setLastReadAt(stamp);
    try {
      window.localStorage.setItem(STORAGE_KEY, stamp);
    } catch {
      /* ignoré */
    }
    // Les lectures unitaires deviennent redondantes : on repart à zéro.
    const empty = new Set<string>();
    setReadIds(empty);
    persistReadIds(empty);
  };

  // Cliquer une notification la marque LUE (et ouvre l'écran concerné).
  const handleSelect = (n: AppNotification) => {
    setReadIds((prev) => {
      if (prev.has(n.id)) return prev;
      const next = new Set(prev);
      next.add(n.id);
      persistReadIds(next);
      return next;
    });
    setOpen(false);
    onNavigate?.(n.target);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Rafraîchit à l'ouverture pour ne jamais afficher un fil périmé.
        if (next) refresh();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative", className)}
          title={
            unreadCount > 0
              ? `${unreadCount} nouvel(le)s événement(s)`
              : items.length > 0
                ? `${items.length} élément(s) en cours`
                : "Aucune notification"
          }
          aria-label={
            unreadCount > 0
              ? `Notifications — ${unreadCount} nouvelle(s)`
              : "Notifications"
          }
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            // Nombre exact jusqu'à 99, puis « 99+ » (l'ancien plafond « 9+ »
            // masquait toute évolution du compteur).
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-info px-1 text-[10px] font-bold tabular-nums text-info-foreground ring-2 ring-card">
              {unreadCount > BADGE_MAX ? `${BADGE_MAX}+` : unreadCount}
            </span>
          ) : (
            // Tout est lu mais des dossiers restent ouverts : point discret,
            // la cloche ne paraît jamais « vide » quand il reste du travail.
            items.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-n500" />
            )
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="notification-popover w-[min(26rem,calc(100vw-1.5rem))] overflow-hidden p-0"
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-2 border-b border-border/70 px-4 py-3">
          <div>
            <p className="h-data-1">Notifications</p>
            <p className="h-meta mt-0.5">
              {loading
                ? "Chargement…"
                : error
                  ? "Connexion interrompue"
                  : items.length === 0
                    ? "Aucun événement en cours"
                    : `${newItems.length} nouvelle${newItems.length > 1 ? "s" : ""} réservation${newItems.length > 1 ? "s" : ""} · ${alertItems.length} alerte${alertItems.length > 1 ? "s" : ""}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => { setLoading(true); refresh(); }}
              title="Actualiser"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-[11px] font-medium text-muted-foreground"
                onClick={markAllRead}
                title="Tout marquer comme lu"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Tout lu
              </Button>
            )}
          </div>
        </div>

        {/* Corps */}
        <div
          data-notification-scroll
          className="max-h-[min(30rem,70vh)] overflow-y-auto scrollbar-thin"
        >
          {loading && items.length === 0 ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-lg bg-muted/60" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <Inbox className="mb-2 h-8 w-8 text-n400" />
              <p className="h-data-2">Aucune notification</p>
              <p className="h-meta mt-1">
                {error
                  ? "Impossible de joindre le serveur — réessayez."
                  : "Nouvelles réservations et alertes apparaîtront ici."}
              </p>
            </div>
          ) : (
            <>
              {newItems.length > 0 && (
                <NotificationSection
                  label="Nouvelles réservations"
                  hint="les plus récentes d'abord"
                  items={newItems}
                  lastReadAt={lastReadAt}
                  readIds={readIds}
                  onSelect={handleSelect}
                />
              )}
              {alertItems.length > 0 && (
                <NotificationSection
                  label="À traiter"
                  hint="par ordre d'urgence"
                  items={alertItems}
                  lastReadAt={lastReadAt}
                  readIds={readIds}
                  onSelect={handleSelect}
                />
              )}
            </>
          )}
        </div>

        {/* Pied */}
        <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-muted/30 px-4 py-2">
          <span className="h-ref">
            {generatedAt
              ? `Actualisé à ${new Date(generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
              : "—"}
          </span>
          <button
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-info transition-colors hover:text-info/80"
            onClick={() => { setOpen(false); onNavigate?.("reservations"); }}
          >
            Voir les réservations <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function NotificationSection({
  label,
  hint,
  items,
  lastReadAt,
  readIds,
  onSelect,
}: {
  label: string;
  hint: string;
  items: AppNotification[];
  lastReadAt: string | null;
  readIds: ReadonlySet<string>;
  onSelect: (n: AppNotification) => void;
}) {
  return (
    <div>
      <div className="sticky top-0 z-10 flex items-baseline gap-2 bg-popover/95 px-4 py-2 backdrop-blur-sm">
        <span className="h-eyebrow">{label}</span>
        <span className="h-ref">{items.length} · {hint}</span>
      </div>
      <ul className="px-2 pb-2">
        {items.map((n) => (
          <li key={n.id}>
            <NotificationRow n={n} unread={isUnread(n, lastReadAt, readIds)} onSelect={onSelect} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function NotificationRow({
  n,
  unread,
  onSelect,
}: {
  n: AppNotification;
  unread: boolean;
  onSelect: (n: AppNotification) => void;
}) {
  const Icon = KIND_ICON[n.kind] ?? Bell;
  return (
    <button
      onClick={() => onSelect(n)}
      className={cn(
        "flex w-full gap-3 rounded-lg border border-transparent px-2 py-2.5 text-left transition-colors hover:border-border/60 hover:bg-surface-hover dark:hover:bg-muted/50",
        unread && "bg-info/5"
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          TONE_BG[n.tone]
        )}
      >
        <Icon className={cn("h-4 w-4", TONE_TEXT[n.tone])} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn("h-data-2 truncate", unread && "font-semibold text-ink")}>
            {n.title}
          </span>
          {unread && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-info" />}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <span className="h-data-1 truncate text-[13px]">{n.subject}</span>
        </span>
        <span className="h-meta mt-0.5 block truncate">{n.detail}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={cn("h-ref tabular-nums", TONE_TEXT[n.tone])}>{n.dateLabel}</span>
          {n.periodLabel && <span className="h-ref tabular-nums">{n.periodLabel}</span>}
          {n.reference && <span className="h-ref">{n.reference}</span>}
        </span>
      </span>
    </button>
  );
}
