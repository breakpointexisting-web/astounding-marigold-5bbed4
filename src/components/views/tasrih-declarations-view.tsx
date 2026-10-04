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

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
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
import { TasrihPreDeclarationPanel } from "@/components/views/tasrih-pre-declaration-panel";
import {
  PRE_DECLARATION_STATUSES,
  PRE_DECLARATION_STATUS_COLORS,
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
  colorClass,
  active,
  onClick,
}: {
  label: string;
  count: number;
  colorClass: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex shrink-0 snap-start items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
        colorClass,
        active
          ? "border-current/40 shadow-sm ring-1 ring-current/25"
          : "border-transparent opacity-85 hover:opacity-100"
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
      <span className="whitespace-nowrap">{label}</span>
      <span className="rounded-full bg-current/15 px-1.5 text-[11px] font-semibold tabular-nums">
        {count}
      </span>
    </button>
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
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4",
        danger
          ? "border-destructive/30 bg-destructive/5"
          : "border-warning-border dark:border-warning/30 bg-warning-bg dark:bg-warning/5"
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {item.reference} · {plateLabel(item.vehicle)}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {clientName(item.client)} · {ar ? "البداية" : "Début"} {formatDateTime(item.startDate)}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={onDeclare}
        className={cn(
          "w-full shrink-0 gap-1.5 sm:w-auto",
          danger
            ? "border-destructive/30 text-destructive hover:bg-destructive/10"
            : "border-warning-border dark:border-warning/30 text-warning hover:bg-warning-bg dark:hover:bg-warning/10"
        )}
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
              "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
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

export function TasrihDeclarationsView() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [attention, setAttention] = useState<AttentionItem[]>([]);
  const [settings, setSettings] = useState<{ portalUrl: string; attentionWindowHours: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [openReservation, setOpenReservation] = useState<string | null>(null);

  const label = (s: PreDeclarationStatus) =>
    ar ? PRE_DECLARATION_STATUS_LABELS_AR[s] : PRE_DECLARATION_STATUS_LABELS[s];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/tasrih/pre-declarations?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setItems(json.items || []);
      setCounts(json.counts || {});
      setAttention(json.attention || []);
      setSettings(json.settings || null);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  // Deux groupes d'urgence, chacun trié de la plus ancienne (helper pur).
  const { ongoing, upcoming } = useMemo(() => splitAttention(attention), [attention]);
  const attentionCount = ongoing.length + upcoming.length;
  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const windowHours = settings?.attentionWindowHours ?? 24;

  return (
    <div className="space-y-5" dir={ar ? "rtl" : "ltr"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <AppIcon name="attention" tone="info" size="md" />
            {ar ? "التصاريح المسبقة" : "Déclarations préalables"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}.
          </p>
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={settings?.portalUrl || TASRIH_PORTAL_URL} target="_blank" rel="noopener noreferrer">
            <AppIcon name="external-link" size="sm" className="mr-1.5" />
            {ar ? "فتح البوابة" : "Ouvrir le portail"}
          </a>
        </Button>
      </div>

      {/* Puces de statut (filtre + compteur) — une ligne défilante sur mobile,
          entièrement visible sur ordinateur. */}
      <div
        className="-mx-1 flex snap-x flex-nowrap gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin"
        role="group"
        aria-label={ar ? "تصفية حسب الحالة" : "Filtrer par statut"}
      >
        <StatusCountChip
          label={ar ? "الكل" : "Tous"}
          count={totalCount}
          colorClass="bg-muted text-foreground"
          active={status === "all"}
          onClick={() => setStatus("all")}
        />
        {PRE_DECLARATION_STATUSES.map((s) => (
          <StatusCountChip
            key={s}
            label={label(s)}
            count={counts[s] ?? 0}
            colorClass={PRE_DECLARATION_STATUS_COLORS[s]}
            active={status === s}
            onClick={() => setStatus(s)}
          />
        ))}
      </div>

      {/* Nécessite votre attention — « Déjà en cours » puis « Commence bientôt » */}
      <Card className="p-4">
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
        <div className="mt-3 space-y-4">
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
      </Card>

      {/* Recherche */}
      <div className="relative">
        <AppIcon name="search" tone="neutral" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2" />
        <Input
          className="ps-9"
          placeholder={ar ? "بحث: مرجع، لوحة، عميل…" : "Rechercher : référence, plaque, client…"}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Liste */}
      {loading && (
        <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
          <AppIcon name="loading" size="sm" className="animate-spin" /> {ar ? "جار التحميل…" : "Chargement…"}
        </div>
      )}
      {!loading && items.length === 0 && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          {ar ? "لا يوجد تصريح مسبق." : "Aucune déclaration préalable."}
        </Card>
      )}

      {!loading && items.length > 0 && (
        <>
          {/* Ordinateur (≥ 1024 px) : tableau dense et alignable */}
          <Card className="hidden overflow-hidden p-0 lg:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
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
                    className="cursor-pointer"
                    onClick={() => d.reservation && setOpenReservation(d.reservation.id)}
                  >
                    <TableCell className="font-medium">{d.reservation?.reference || "—"}</TableCell>
                    <TableCell>{plateLabel(d.vehicle)}</TableCell>
                    <TableCell className="max-w-[16rem] truncate">{clientName(d.client)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(d.periodStart)} → {formatDate(d.periodEnd)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{d.externalRef || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-medium",
                            PRE_DECLARATION_STATUS_COLORS[d.status]
                          )}
                        >
                          {label(d.status)}
                        </span>
                        {d.periodNeedsUpdate && (
                          <span className="rounded-full bg-warning-bg dark:bg-warning/15 px-2 py-0.5 text-[11px] text-warning">
                            {ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE}
                          </span>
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

          {/* Mobile / tablette : cartes */}
          <div className="space-y-2 lg:hidden">
            {items.map((d) => (
              <Card
                key={d.id}
                className="cursor-pointer p-4 transition-colors hover:bg-surface-hover dark:hover:bg-muted/40"
                onClick={() => d.reservation && setOpenReservation(d.reservation.id)}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {d.reservation?.reference} · {plateLabel(d.vehicle)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {clientName(d.client)} · {formatDate(d.periodStart)} → {formatDate(d.periodEnd)}
                      {d.externalRef ? ` · ${ar ? "مرجع" : "Réf."} ${d.externalRef}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {d.periodNeedsUpdate && (
                      <span className="rounded-full bg-warning-bg dark:bg-warning/15 px-2.5 py-1 text-xs text-warning">
                        {ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium",
                        PRE_DECLARATION_STATUS_COLORS[d.status]
                      )}
                    >
                      {label(d.status)}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <Dialog open={!!openReservation} onOpenChange={(o) => { if (!o) { setOpenReservation(null); load(); } }}>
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
          {openReservation && <TasrihPreDeclarationPanel reservationId={openReservation} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
