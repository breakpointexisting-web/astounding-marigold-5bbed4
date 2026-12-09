"use client";

/**
 * Page « Déclarations préalables » (Tasrih-Saeq / NARSA).
 *
 * - Ligne de puces (statut + compteur) qui sert aussi de filtre : défilement
 *   horizontal sur mobile, une seule ligne sur ordinateur (≥ 1024 px).
 * - Section « Nécessite votre attention » en deux groupes :
 *     « Déjà en cours »    (rouge)  — la location a commencé, aucune
 *                                     déclaration Active ne la couvre ;
 *     « Commence bientôt » (ambre) — départ dans la fenêtre paramétrable.
 *   Les réservations annulées, terminées ou non honorées sont ignorées.
 * - Liste des déclarations : cartes sur mobile, tableau sur ordinateur.
 *
 * Rappel : le portail est 100% manuel, l'application ne synchronise rien.
 * Aucune règle métier n'est modifiée ici : le tri et le regroupement sont
 * de simples fonctions de présentation (`splitAttention`).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { TasrihReservationQueue } from "@/components/views/tasrih-reservation-queue";
import { TasrihPreDeclarationPanel } from "@/components/views/tasrih-pre-declaration-panel";
import {
  PRE_DECLARATION_STATUSES,
  PRE_DECLARATION_STATUS_LABELS,
  PRE_DECLARATION_STATUS_LABELS_AR,
  PERIOD_UPDATE_NOTICE,
  PERIOD_UPDATE_NOTICE_AR,
  TASRIH_PORTAL_URL,
  TASRIH_UNSYNCED_NOTICE,
  TASRIH_UNSYNCED_NOTICE_AR,
  splitAttention,
  type PreDeclarationStatus,
} from "@/lib/tasrih/pre-declaration";
import { portalPlate } from "@/lib/tasrih/vehicles";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/badges";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { StatusTone } from "@/components/shared/icon-tile";

interface Item {
  id: string;
  status: PreDeclarationStatus;
  externalRef: string | null;
  periodStart: string;
  periodEnd: string;
  periodNeedsUpdate?: boolean;
  reservation?: { id: string; reference: string } | null;
  vehicle?: {
    plate: string;
    brand: string;
    model: string;
    /** Phase 2 : plaque au format du portail (repli sur `plate` si absents). */
    plateNumber?: string | null;
    plateLetterAr?: string | null;
    plateWilaya?: string | null;
  } | null;
  client?: { firstName: string; lastName: string; companyName: string | null } | null;
}

interface AttentionItem {
  reservationId: string;
  reference: string;
  startDate: string;
  endDate: string;
  status?: string | null;
  vehicle: {
    plate: string;
    brand: string;
    model: string;
    /** Phase 2 : plaque au format du portail (repli sur `plate` si absents). */
    plateNumber?: string | null;
    plateLetterAr?: string | null;
    plateWilaya?: string | null;
  };
  client: { firstName: string; lastName: string; companyName: string | null };
}

type ClientLike = { firstName: string; lastName: string; companyName: string | null } | null | undefined;

const clientName = (c: ClientLike) =>
  c ? c.companyName || `${c.firstName} ${c.lastName}`.trim() : "—";

/** Statut de déclaration → ton du StatusBadge unique (affichage pur).
 *  Violet document conservé : aucun statut de déclaration n'est violet. */
const PRE_DECLARATION_TONE: Record<PreDeclarationStatus, StatusTone> = {
  A_DECLARER: "warning",
  EN_ATTENTE_TRANSMISSION: "warning",
  ACTIVE: "success",
  REJETEE: "danger",
  CLOTUREE: "neutral",
  ANNULEE: "neutral",
};

/** Ton → classe de texte du point (variante mobile neutre de la puce). */
const TONE_DOT_TEXT: Record<StatusTone, string> = {
  success: "text-success",
  info: "text-info",
  warning: "text-warning",
  amber: "text-warning",
  danger: "text-danger",
  neutral: "text-muted-foreground",
  teal: "text-success",
  violet: "text-violet",
  admin: "text-violet",
  brand: "text-brand-text",
};

/**
 * Phase 2 : plaque affichée au FORMAT DU PORTAIL « numéro - lettre arabe -
 * préfecture », avec repli sur la plaque d'origine tant que les trois champs
 * ne sont pas renseignés sur la fiche véhicule.
 */
const plateLabel = (v: Item["vehicle"]) =>
  v ? portalPlate(v, v.plate) || "—" : "—";

/**
 * Puce « statut + compteur » : couleur du statut, pastille, et état actif
 * quand elle filtre la liste. Ne se comprime jamais (défilement horizontal).
 */
function StatusCountChip({
  label,
  count,
  tone,
  active,
  onClick,
}: {
  label: string;
  count: number;
  tone: StatusTone;
  active: boolean;
  onClick: () => void;
}) {
  // Mobile : pastille inactive = teinte du statut ; active = règle globale
  // `.status-chip[data-active]` (neutre), le statut reste porté par le point.
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      data-active={active || undefined}
      className={cn(
        "status-chip h-badge min-h-11 shrink-0 snap-start gap-2 px-3 py-1.5 transition-colors",
        `tone-${tone}`,
        // Aucun filet : l'état retenu densifie la teinte du statut (cf. globals.css).
        active ? "opacity-100" : "opacity-85 hover:opacity-100",
        "max-lg:rounded-full max-lg:border max-lg:px-4 max-lg:py-0",
        // Clair et sombre : la règle globale `.status-chip[data-active]`
        // (neutre) gouverne ; le statut reste porté par le point.
        active
          ? ""
          : "max-lg:!border-border max-lg:!bg-surface-card max-lg:!text-ink"
      )}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70", !active && TONE_DOT_TEXT[tone])} />
      <span className="whitespace-nowrap">{label}</span>
      <span className="rounded-full bg-current/15 px-1.5 text-ck-meta font-semibold tabular-nums">
        {count}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------
   MOBILE (< lg) — helpers de présentation uniquement : date courte,
   ancienneté, et tons des groupes. Aucune règle métier ici.
   ------------------------------------------------------------------ */

/** « 04/10 à 15:33 » (sans année, comme la maquette mobile). */
const shortDateTime = (value: string) => {
  const d = new Date(value);
  const day = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit" }).format(d);
  const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(d);
  return `${day} à ${time}`;
};

/** Nombre de jours pleins écoulés depuis le début (calculé à l'affichage). */
const daysSince = (value: string, now: Date) =>
  Math.max(0, Math.floor((now.getTime() - new Date(value).getTime()) / 86_400_000));

/** Groupe d'urgence mobile : titre + point coloré + lignes séparées. */
function MobileAttentionGroup({
  title,
  hint,
  tone,
  items,
  ar,
  now,
  onDeclare,
}: {
  title: string;
  hint: string;
  tone: "danger" | "warning";
  items: AttentionItem[];
  ar: boolean;
  now: Date;
  onDeclare: (reservationId: string) => void;
}) {
  if (items.length === 0) return null;
  const danger = tone === "danger";
  return (
    <div className="border-t border-border">
      <div className="px-4 pt-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", danger ? "bg-danger" : "bg-warning")} />
          {title} <span className="tabular-nums">({items.length})</span>
        </p>
        <p className="ps-4 text-xs text-ck-muted">{hint}</p>
      </div>
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const started = new Date(item.startDate).getTime() <= now.getTime();
          return (
            <li key={item.reservationId}>
              <div className={cn("border-s-[3px] px-4 py-3", danger ? "border-danger" : "border-warning")}>
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate font-semibold text-ink">{clientName(item.client)}</p>
                  <button
                    type="button"
                    onClick={() => onDeclare(item.reservationId)}
                    className="inline-flex h-11 shrink-0 items-center rounded-full bg-brand-solid px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/60"
                  >
                    {ar ? "تصريح" : "Déclarer"}
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <PlateBadge plate={plateLabel(item.vehicle)} compact />
                  <span className="text-xs text-text-faint">{item.reference}</span>
                </div>
                <p className="mt-1 text-xs text-ck-muted">
                  {ar ? "البداية" : "Début"} {shortDateTime(item.startDate)}
                  {started ? ` · ${ar ? "جارية منذ" : "en cours depuis"} ${daysSince(item.startDate, now)} j` : ""}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * « Nécessite votre attention » — mobile : UNE carte, bouton info qui
 * déplie la règle (replié par défaut), deux groupes séparés par un filet.
 */
function MobileAttentionPanel({
  ongoing,
  upcoming,
  windowHours,
  ar,
  onDeclare,
}: {
  ongoing: AttentionItem[];
  upcoming: AttentionItem[];
  windowHours: number;
  ar: boolean;
  onDeclare: (reservationId: string) => void;
}) {
  const [ruleOpen, setRuleOpen] = useState(false);
  const count = ongoing.length + upcoming.length;
  const now = new Date();
  return (
    <section
      aria-labelledby="tasrih-attention-title"
      className="module-record-card overflow-hidden rounded-card border border-border bg-surface-card lg:hidden"
    >
      <div className="flex items-center gap-2 ps-4 pe-2">
        <h3 id="tasrih-attention-title" className="flex min-w-0 items-center gap-2 py-3 text-sm font-semibold text-ink">
          <AppIcon name="warning" tone="warning" size="sm" />
          <span className="truncate">{ar ? "يتطلب انتباهكم" : "Nécessite votre attention"}</span>
          <span className="rounded-full border border-border bg-surface-subtle px-2 py-0.5 text-xs font-semibold tabular-nums text-text-subtitle">
            {count}
          </span>
        </h3>
        <button
          type="button"
          aria-expanded={ruleOpen}
          aria-controls="tasrih-attention-rule"
          aria-label={ar ? "قاعدة الاحتساب" : "Règle de calcul"}
          onClick={() => setRuleOpen((v) => !v)}
          className="ms-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ck-muted transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/60"
        >
          <AppIcon name="info" size="sm" />
        </button>
      </div>
      <p id="tasrih-attention-rule" hidden={!ruleOpen} className="px-4 pb-3 text-xs text-ck-muted">
        {ar
          ? `حجوزات جارية أو تبدأ خلال ${windowHours} ساعة بدون تصريح نشط (المدة قابلة للضبط).`
          : `Locations en cours ou qui commencent dans les ${windowHours} h sans déclaration Active (délai paramétrable).`}
      </p>
      {count === 0 && <p className="border-t border-border px-4 py-3 text-sm text-ck-muted">{ar ? "لا شيء" : "Rien à signaler."}</p>}
      <MobileAttentionGroup
        title={ar ? "جارية بالفعل" : "Déjà en cours"}
        hint={ar ? "المركبة تسير بدون تصريح نشط" : "Le véhicule roule sans déclaration Active"}
        tone="danger"
        items={ongoing}
        ar={ar}
        now={now}
        onDeclare={onDeclare}
      />
      <MobileAttentionGroup
        title={ar ? "تبدأ قريبًا" : "Commence bientôt"}
        hint={ar ? `خلال ${windowHours} ساعة` : `Dans les ${windowHours} h`}
        tone="warning"
        items={upcoming}
        ar={ar}
        now={now}
        onDeclare={onDeclare}
      />
    </section>
  );
}

/** Carte d'une réservation à déclarer + action « Déclarer ». */
function AttentionCard({
  item,
  tone,
  ar,
  onDeclare,
}: {
  item: AttentionItem;
  tone: "danger" | "warning";
  ar: boolean;
  onDeclare: () => void;
}) {
  const danger = tone === "danger";
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}
      className={cn(
        "flex flex-col gap-2 rounded-lg p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4",
        danger
          ? "bg-destructive/5 dark:bg-destructive/15"
          : "bg-warning-bg dark:bg-warning/15"
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">
          {item.reference} · <span dir="ltr">{plateLabel(item.vehicle)}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {clientName(item.client)} · {ar ? "البداية" : "Début"} {formatDateTime(item.startDate)}
        </p>
      </div>
      <Button
        size="sm"
        variant="brand"
        onClick={onDeclare}
        className="w-full shrink-0 gap-1.5 sm:w-auto"
      >
        <AppIcon name="attention" size="sm" />
        {ar ? "تصريح" : "Déclarer"}
      </Button>
    </motion.div>
  );
}

/** Groupe d'urgence (titre + compteur + cartes). */
function AttentionGroup({
  title,
  hint,
  tone,
  icon,
  items,
  ar,
  onDeclare,
}: {
  title: string;
  hint: string;
  tone: "danger" | "warning";
  icon: AppIconName;
  items: AttentionItem[];
  ar: boolean;
  onDeclare: (reservationId: string) => void;
}) {
  if (items.length === 0) return null;
  const danger = tone === "danger";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs font-semibold",
            danger ? "text-destructive" : "text-warning"
          )}
        >
          <AppIcon name={icon} size="sm" tone={danger ? "danger" : "warning"} />
          {title}
          <span
            className={cn(
              "rounded-full px-1.5 text-ck-meta font-semibold tabular-nums",
              danger ? "bg-destructive/15" : "bg-warning-bg dark:bg-warning/15"
            )}
          >
            {items.length}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <div className="space-y-2">
        {items.map((item) => (
          <AttentionCard
            key={item.reservationId}
            item={item}
            tone={tone}
            ar={ar}
            onDeclare={() => onDeclare(item.reservationId)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * `onPortalUrl` : reçoit l'URL du portail des paramètres (bouton « Ouvrir le
 * portail » de l'en-tête mobile, rendu par TasrihView). Doit être stable
 * (ex. setState) : elle figure dans les dépendances de `load`.
 */
export function TasrihDeclarationsView({ onPortalUrl, canViewReservations }: { onPortalUrl?: (url: string) => void; canViewReservations: boolean }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [queueRevision, setQueueRevision] = useState(0);
  const [readiness, setReadiness] = useState<Record<string, "incomplete" | "ready" | undefined>>({});
  const updateReadiness = useCallback((id: string, value: "incomplete" | "ready" | undefined) => {
    setReadiness(current => ({ ...current, [id]: value }));
  }, []);
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [attention, setAttention] = useState<AttentionItem[]>([]);
  const [settings, setSettings] = useState<{ portalUrl: string; attentionWindowHours: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [openReservation, setOpenReservation] = useState<string | null>(null);

  const label = (s: PreDeclarationStatus) =>
    ar ? PRE_DECLARATION_STATUS_LABELS_AR[s] : PRE_DECLARATION_STATUS_LABELS[s];

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/tasrih/pre-declarations?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (request !== latestRequest.current) return;
      setItems(json.items || []);
      setCounts(json.counts || {});
      setAttention(json.attention || []);
      setSettings(json.settings || null);
      if (json.settings?.portalUrl) onPortalUrl?.(json.settings.portalUrl);
    } catch {
      if (request !== latestRequest.current) return;
      setItems([]);
      setAttention([]);
      setCounts({});
      setLoadError(true);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [status, search, onPortalUrl]);

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; load(); return; }
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  // Deux groupes d'urgence, chacun trié de la plus ancienne (helper pur).
  const { ongoing, upcoming } = useMemo(() => splitAttention(attention), [attention]);
  const attentionCount = ongoing.length + upcoming.length;
  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const windowHours = settings?.attentionWindowHours ?? 24;

  return (
    <div className="flex flex-col gap-3 max-lg:gap-4 max-lg:px-1" dir={ar ? "rtl" : "ltr"}>
      {/* Bloc titre : mobile → remplacé par l'en-tête de page (TasrihView). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between max-lg:hidden">
        <div className="min-w-0">
          <h2 className="h-section flex items-center gap-2">
            <AppIcon name="attention" tone="info" size="md" />
            {ar ? "التصاريح المسبقة" : "Déclarations préalables"}
          </h2>
          <p className="h-meta mt-1">{ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}.</p>
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={settings?.portalUrl || TASRIH_PORTAL_URL} target="_blank" rel="noopener noreferrer">
            <AppIcon name="external-link" size="sm" className="me-1.5" />
            {ar ? "فتح البوابة" : "Ouvrir le portail"}
          </a>
        </Button>
      </div>

      {canViewReservations && <TasrihReservationQueue ar={ar} windowHours={windowHours} revision={queueRevision} onOpen={setOpenReservation} readiness={readiness} />}
      <h3 className="font-semibold">{ar ? "سجل التصاريح" : "Historique des déclarations"}</h3>
      {/* Puces de statut (filtre + compteur) — une ligne défilante sur mobile,
          entièrement visible sur ordinateur. */}
      <div
        className="-mx-1 flex snap-x flex-nowrap gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin max-lg:-mx-4 max-lg:px-4 max-lg:pb-0 max-lg:[scrollbar-width:none]! max-lg:[&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label={ar ? "تصفية حسب الحالة" : "Filtrer par statut"}
      >
        <StatusCountChip
          label={ar ? "الكل" : "Tous"}
          count={totalCount}
          tone="neutral"
          active={status === "all"}
          onClick={() => setStatus("all")}
        />
        {PRE_DECLARATION_STATUSES.map((s) => (
          <StatusCountChip
            key={s}
            label={label(s)}
            count={counts[s] ?? 0}
            tone={PRE_DECLARATION_TONE[s]}
            active={status === s}
            onClick={() => setStatus(s)}
          />
        ))}
      </div>

      {/* Mobile : carte unique « Nécessite votre attention » */}
      {!canViewReservations && !loading && !loadError && <MobileAttentionPanel
        ongoing={ongoing}
        upcoming={upcoming}
        windowHours={windowHours}
        ar={ar}
        onDeclare={setOpenReservation}
      />}

      {/* Nécessite votre attention — « Déjà en cours » puis « Commence bientôt » (ordinateur) */}
      {!canViewReservations && !loading && !loadError && <Card className="hidden p-4 lg:flex">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <AppIcon name="warning" tone="warning" size="sm" />
          {ar ? "يتطلب انتباهكم" : "Nécessite votre attention"}
          <span className="rounded-full bg-warning-bg dark:bg-warning/15 px-2 py-0.5 text-xs text-warning">{attentionCount}</span>
        </h3>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
          <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
          {ar
            ? `حجوزات جارية أو تبدأ خلال ${windowHours} ساعة بدون تصريح نشط (المدة قابلة للضبط).`
            : `Locations en cours ou qui commencent dans les ${windowHours} h sans déclaration Active (délai paramétrable).`}
        </p>
        <div className="mt-2 space-y-3">
          {attentionCount === 0 && (
            <p className="text-sm text-muted-foreground">{ar ? "لا شيء" : "Rien à signaler."}</p>
          )}
          <AttentionGroup
            title={ar ? "جارية بالفعل" : "Déjà en cours"}
            hint={ar ? "المركبة تسير بدون تصريح نشط" : "Le véhicule roule sans déclaration Active"}
            tone="danger"
            icon="vehicle"
            items={ongoing}
            ar={ar}
            onDeclare={setOpenReservation}
          />
          <AttentionGroup
            title={ar ? "تبدأ قريبًا" : "Commence bientôt"}
            hint={ar ? `خلال ${windowHours} ساعة` : `Dans les ${windowHours} h`}
            tone="warning"
            icon="clock"
            items={upcoming}
            ar={ar}
            onDeclare={setOpenReservation}
          />
        </div>
      </Card>}

      {/* Recherche */}
      <FilterBar contentClassName="block" className="max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none">
        <div className="relative">
          <AppIcon name="search" tone="neutral" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 max-lg:start-4" />
          <Input aria-label={ar ? "بحث: مرجع، لوحة، عميل…" : "Rechercher : référence, plaque, client…"} className="ps-9 max-lg:h-11 max-lg:rounded-xl max-lg:border max-lg:border-border max-lg:bg-surface-card max-lg:px-4 max-lg:ps-10 max-lg:text-ink max-lg:hover:bg-surface-hover" placeholder={ar ? "بحث: مرجع، لوحة، عميل…" : "Rechercher : référence, plaque, client…"} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </FilterBar>

      {!loading && loadError && <SectionLoadError title={ar ? "التصاريح غير متاحة" : "Déclarations indisponibles"}
        retryLabel={ar ? "إعادة المحاولة" : "Réessayer"} onRetry={load} />}
      {!loading && !loadError && <SectionResults label={ar ? `${items.length} نتيجة` : `${items.length} résultat${items.length === 1 ? "" : "s"}`}
        onReset={search || status !== "all" ? () => { setSearch(""); setStatus("all"); } : undefined}
        resetLabel={ar ? "إعادة ضبط الفلاتر" : "Réinitialiser les filtres"} />}
      {/* Liste */}
      {loading && (
        <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل التصاريح" : "Chargement des déclarations"}>
          <Skeleton className="h-24" />
          <Skeleton className="mt-2 h-24" />
        </div>
      )}
      {!loading && !loadError && items.length === 0 && (
        <EmptyState icon="tasrih" title={ar ? "لا يوجد تصريح مسبق" : "Aucune déclaration préalable"} description={search || status !== "all" ? (ar ? "لا نتائج لهذه الفلاتر." : "Aucun dossier ne correspond aux filtres.") : (ar ? "ستظهر الملفات المسجلة هنا." : "Les dossiers enregistrés apparaîtront ici.")} />
      )}

      {!loading && !loadError && items.length > 0 && (
        <>
          {/* Ordinateur (≥ 1024 px) : tableau dense et alignable */}
          <Card className="hidden overflow-hidden p-0 lg:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-card-hover">
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "الحجز" : "Réservation"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "اللوحة" : "Plaque"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "العميل" : "Client"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "الفترة" : "Période"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "مرجع البوابة" : "Réf. portail"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "الحالة" : "Statut"}
                  </TableHead>
                  <TableHead className="text-end normal-case tracking-normal">
                    {ar ? "إجراء" : "Action"}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((d) => (
                  <TableRow
                    key={d.id}
                    className={d.reservation ? "cursor-pointer" : undefined}
                    onClick={() => d.reservation && setOpenReservation(d.reservation.id)}
                  >
                    <TableCell className="font-medium">
                      {d.reservation ? (
                        <button
                          type="button"
                          className="min-h-11 rounded-md text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          aria-label={`${ar ? "فتح التصريح" : "Ouvrir la déclaration"} \u2068${d.reservation.reference}\u2069 — \u2068${clientName(d.client)}\u2069`}
                          onClick={(e) => { e.stopPropagation(); if (d.reservation) setOpenReservation(d.reservation.id); }}
                        >
                          <bdi dir="ltr">{d.reservation.reference}</bdi>
                        </button>
                      ) : "—"}
                    </TableCell>
                    <TableCell><PlateBadge plate={plateLabel(d.vehicle)} compact /></TableCell>
                    <TableCell className="max-w-[16rem] truncate">{clientName(d.client)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {formatDate(d.periodStart)}
                        <AppIcon name="arrow-right" size="sm" />
                        {formatDate(d.periodEnd)}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{d.externalRef || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={PRE_DECLARATION_TONE[d.status]} label={label(d.status)} />
                        {d.periodNeedsUpdate && (
                          <StatusBadge tone="warning" dot={false} label={ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE} />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (d.reservation) setOpenReservation(d.reservation.id);
                        }}
                        disabled={!d.reservation}
                      >
                        <AppIcon name="attention" size="sm" />
                        {ar ? "تصريح" : "Déclarer"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile : UNE carte, lignes séparées (toute la ligne est tappable) */}
          <div className="module-record-card overflow-hidden rounded-card border border-border bg-surface-card lg:hidden">
            <ul className="divide-y divide-border">
              {items.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full flex-col gap-1.5 px-4 py-3 text-start transition-colors hover:bg-surface-hover active:bg-surface-hover",
                      d.reservation ? "cursor-pointer" : "cursor-default"
                    )}
                    onClick={() => d.reservation && setOpenReservation(d.reservation.id)}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold text-ink">{clientName(d.client)}</span>
                      <StatusBadge tone={PRE_DECLARATION_TONE[d.status]} label={label(d.status)} className="shrink-0" />
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <PlateBadge plate={plateLabel(d.vehicle)} compact />
                      <span className="text-xs text-text-faint">{d.reservation?.reference || "—"}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ck-muted">
                      <span className="inline-flex items-center gap-1">
                        {formatDate(d.periodStart)}
                        <AppIcon name="arrow-right" size="sm" />
                        {formatDate(d.periodEnd)}
                      </span>
                      {d.externalRef && (
                        <span>
                          · {ar ? "مرجع" : "Réf."} {d.externalRef}
                        </span>
                      )}
                      {d.periodNeedsUpdate && (
                        <StatusBadge tone="warning" dot={false} label={ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE} />
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <Dialog open={!!openReservation} onOpenChange={(o) => { if (!o) { setOpenReservation(null); setQueueRevision(n => n + 1); load(); } }}>
        {/* pt-8 : la poignée de la feuille mobile reste au-dessus du titre,
            qui n'est donc plus tronqué. */}
        <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto scrollbar-thin pt-8 sm:w-auto sm:pt-6">
          <DialogHeader className="pe-8 text-start">
            <DialogTitle className="leading-snug">
              {ar ? "التصريح المسبق" : "Déclaration préalable"}
            </DialogTitle>
            <DialogDescription>
              {ar
                ? "تحضير الإدخال اليدوي على البوابة الرسمية."
                : "Préparation de la saisie manuelle sur le portail officiel."}
            </DialogDescription>
          </DialogHeader>
          {openReservation && <TasrihPreDeclarationPanel reservationId={openReservation} onReadiness={updateReadiness} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
