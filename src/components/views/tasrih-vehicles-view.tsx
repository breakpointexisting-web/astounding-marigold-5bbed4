"use client";

/**
 * Page « Véhicules Tasrih » (Tasrih-Saeq / NARSA) — phase 2.
 *
 * - Ligne de puces (statut portail + compteur) qui sert aussi de filtre,
 *   plus les puces « Complets / Incomplets » (contrôle de complétude).
 * - Liste des véhicules : cartes sur mobile, tableau sur ordinateur, avec
 *   plaque au FORMAT DU PORTAIL (numéro - lettre arabe - préfecture), badge
 *   de complétude (« Complet » ou liste des champs manquants/invalides) et
 *   statut portail SAISI MANUELLEMENT (jamais synchronisé).
 * - Export Excel au modèle fixe du portail : un RAPPORT est affiché avant
 *   l'export (véhicules exportables sélectionnés par défaut = tous les
 *   complets, véhicules exclus avec la raison), puis le fichier .xlsx est
 *   généré côté serveur (rien n'est stocké) et téléchargé. L'import sur le
 *   portail reste 100 % manuel.
 *
 * Rappel : aucune API, aucun scraping, aucun identifiant du portail.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { toast } from "@/lib/sonner-util";
import { AppIcon } from "@/components/shared/app-icon";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/badges";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { StatusTone } from "@/components/shared/icon-tile";
import {
  TASRIH_CONTRACT_TYPE_LABELS,
  TASRIH_CONTRACT_TYPE_LABELS_AR,
  TASRIH_FIELD_LABELS,
  TASRIH_FIELD_LABELS_AR,
  TASRIH_PLATE_TEST_DATA_NOTICE,
  TASRIH_PLATE_TEST_DATA_NOTICE_AR,
  TASRIH_VEHICLE_STATUSES,
  TASRIH_VEHICLE_STATUS_LABELS,
  TASRIH_VEHICLE_STATUS_LABELS_AR,
  TASRIH_VEHICLE_UNSYNCED_NOTICE,
  TASRIH_VEHICLE_UNSYNCED_NOTICE_AR,
  type TasrihVehicleStatus,
} from "@/lib/tasrih/vehicles";

interface VehicleItem {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  vin: string | null;
  status: string;
  plateNumber: string | null;
  plateLetterAr: string | null;
  plateWilaya: string | null;
  tasrihContractType: string | null;
  firstRegistrationDate: string | null;
  mutationDate: string | null;
  tasrihPurchaseDate: string | null;
  contractStart: string | null;
  contractEnd: string | null;
  tasrihVehicleStatus: TasrihVehicleStatus;
  tasrihRejectReason: string | null;
  portalPlate: string;
  completeness: {
    complete: boolean;
    missing: string[];
    invalid: string[];
    missingLabels: string[];
  };
}

interface ListResponse {
  items: VehicleItem[];
  counts: {
    byStatus: Record<TasrihVehicleStatus, number>;
    complete: number;
    incomplete: number;
  };
  settings: { portalUrl: string };
  canEdit: boolean;
  canExport: boolean;
}

/** Statut portail → ton du StatusBadge unique (affichage pur). */
const TASRIH_VEHICLE_TONE: Record<TasrihVehicleStatus, StatusTone> = {
  A_AJOUTER: "warning",
  AJOUTE: "warning",
  ACCEPTE: "success",
  REJETE: "danger",
};

/** Puce « statut + compteur » (même composant visuel que la phase 1). */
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
        active ? "opacity-100" : "opacity-85 hover:opacity-100"
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-70" />
      <span className="whitespace-nowrap">{label}</span>
      <span className="rounded-full bg-current/15 px-1.5 text-ck-meta font-semibold tabular-nums">
        {count}
      </span>
    </button>
  );
}

export function TasrihVehiclesView() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [completenessFilter, setCompletenessFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Changement de statut (saisi manuellement)
  const [statusTarget, setStatusTarget] = useState<VehicleItem | null>(null);
  const [statusValue, setStatusValue] = useState<TasrihVehicleStatus>("A_AJOUTER");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  // Export : rapport + sélection
  const [showExport, setShowExport] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exporting, setExporting] = useState(false);

  const label = (s: TasrihVehicleStatus) =>
    ar ? TASRIH_VEHICLE_STATUS_LABELS_AR[s] : TASRIH_VEHICLE_STATUS_LABELS[s];
  const fieldLabels = ar ? TASRIH_FIELD_LABELS_AR : TASRIH_FIELD_LABELS;

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (completenessFilter !== "all") params.set("completeness", completenessFilter);
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/tasrih/vehicles?${params}`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const json: ListResponse = await res.json();
      if (request === latestRequest.current) setData(json);
    } catch {
      if (request !== latestRequest.current) return;
      setData(null);
      setLoadError(true);
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [statusFilter, completenessFilter, search]);

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; load(); return; }
    const id = setTimeout(load, 250);
    return () => clearTimeout(id);
  }, [load]);

  const items = data?.items || [];
  const totalCount =
    data?.counts.byStatus
      ? Object.values(data.counts.byStatus).reduce((a, b) => a + b, 0)
      : 0;

  // Rapport d'export : véhicules exportables (complets) et exclus (raison).
  const { exportable, excluded } = useMemo(() => {
    const exportable = items.filter((v) => v.completeness.complete);
    const excluded = items.filter((v) => !v.completeness.complete);
    return { exportable, excluded };
  }, [items]);

  const openExport = () => {
    // Tous les véhicules COMPLETS sont sélectionnés par défaut.
    setSelected(new Set(exportable.map((v) => v.id)));
    setShowExport(true);
  };

  const doExport = async () => {
    const ids = [...selected];
    if (ids.length === 0) {
      toast.error(ar ? "لم يتم تحديد أي مركبة" : "Aucun véhicule sélectionné");
      return;
    }
    setExporting(true);
    try {
      const res = await fetch("/api/tasrih/vehicles/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ vehicleIds: ids }),
      });
      if (!res.ok) {
        let message = ar ? "فشل التصدير" : "Échec de l'export";
        try {
          const err = await res.json();
          if (err?.error) message = err.error;
        } catch { /* réponse non-JSON */ }
        toast.error(message);
        return;
      }
      // Fichier construit en mémoire côté serveur, téléchargé directement :
      // aucune donnée sensible n'est stockée.
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="?([^";]+)"?/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || "tasrih-saeq-vehicules.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const exported = res.headers.get("X-Tasrih-Exported");
      const excludedCount = res.headers.get("X-Tasrih-Excluded");
      toast.success(
        ar
          ? `تم تصدير الملف (${exported ?? ids.length} مركبة${excludedCount && excludedCount !== "0" ? `، ${excludedCount} مستبعدة` : ""}) — الاستيراد يتم يدويًا على البوابة`
          : `Fichier généré (${exported ?? ids.length} véhicule(s)${excludedCount && excludedCount !== "0" ? `, ${excludedCount} exclu(s)` : ""}) — import manuel sur le portail`
      );
      setShowExport(false);
    } catch {
      toast.error(ar ? "خطأ في الشبكة أثناء التصدير" : "Erreur réseau pendant l'export");
    } finally {
      setExporting(false);
    }
  };

  const confirmStatus = async () => {
    if (!statusTarget) return;
    if (statusValue === "REJETE" && !reason.trim()) {
      toast.error(ar ? "سبب الرفض إجباري" : "Le motif de rejet est obligatoire.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tasrih/vehicles/${statusTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          tasrihVehicleStatus: statusValue,
          ...(statusValue === "REJETE" ? { tasrihRejectReason: reason } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      toast.success(`${ar ? "الحالة" : "Statut"} : ${label(statusValue)}`);
      setStatusTarget(null);
      setReason("");
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const contractLabel = (v: VehicleItem) =>
    v.tasrihContractType === "achat" || v.tasrihContractType === "location"
      ? ar
        ? TASRIH_CONTRACT_TYPE_LABELS_AR[v.tasrihContractType]
        : TASRIH_CONTRACT_TYPE_LABELS[v.tasrihContractType]
      : "—";

  return (
    <div className="flex flex-col gap-3" dir={ar ? "rtl" : "ltr"}>
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="h-section flex items-center gap-2">
            <AppIcon name="attention" tone="info" size="md" />
            {ar ? "مركبات Tasrih" : "Véhicules Tasrih"}
          </h2>
          <p className="h-meta mt-1">{ar ? TASRIH_VEHICLE_UNSYNCED_NOTICE_AR : TASRIH_VEHICLE_UNSYNCED_NOTICE}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <a
              href={data?.settings?.portalUrl || "https://tasrih-saeq.narsa.gov.ma/InfractionPro/login"}
              target="_blank"
              rel="noopener noreferrer"
            >
              <AppIcon name="external-link" size="sm" className="me-1.5" />
              {ar ? "فتح البوابة" : "Ouvrir le portail"}
            </a>
          </Button>
          {data?.canExport && (
            <Button onClick={openExport} className="w-full gap-2 sm:w-auto" variant="brand">
              <AppIcon name="spreadsheet" size="sm" />
              {ar ? "تصدير Excel" : "Exporter Excel"}
            </Button>
          )}
        </div>
      </div>

      {/* Avertissement : formats de plaque actuels = données de test */}
      <p className="flex items-start gap-2 rounded-lg bg-warning-bg dark:bg-warning/15 p-3 text-xs text-warning">
        <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
        <span>
          {ar ? TASRIH_PLATE_TEST_DATA_NOTICE_AR : TASRIH_PLATE_TEST_DATA_NOTICE}
          {" "}
          {ar
            ? "تُقرأ الحروف العربية من البطاقة الرمادية."
            : "La lettre arabe se lit sur la carte grise."}
        </span>
      </p>

      {/* Puces de statut (filtre + compteur) */}
      <div
        className="-mx-1 flex snap-x flex-nowrap gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin"
        role="group"
        aria-label={ar ? "تصفية حسب حالة البوابة" : "Filtrer par statut portail"}
      >
        <StatusCountChip
          label={ar ? "الكل" : "Tous"}
          count={totalCount}
          tone="neutral"
          active={statusFilter === "all"}
          onClick={() => setStatusFilter("all")}
        />
        {TASRIH_VEHICLE_STATUSES.map((s) => (
          <StatusCountChip
            key={s}
            label={label(s)}
            count={data?.counts.byStatus[s] ?? 0}
            tone={TASRIH_VEHICLE_TONE[s]}
            active={statusFilter === s}
            onClick={() => setStatusFilter(s)}
          />
        ))}
        <StatusCountChip
          label={ar ? "مكتملة" : "Complets"}
          count={data?.counts.complete ?? 0}
          tone="success"
          active={completenessFilter === "complete"}
          onClick={() =>
            setCompletenessFilter(completenessFilter === "complete" ? "all" : "complete")
          }
        />
        <StatusCountChip
          label={ar ? "غير مكتملة" : "Incomplets"}
          count={data?.counts.incomplete ?? 0}
          tone="warning"
          active={completenessFilter === "incomplete"}
          onClick={() =>
            setCompletenessFilter(completenessFilter === "incomplete" ? "all" : "incomplete")
          }
        />
      </div>

      {/* Recherche */}
      <FilterBar contentClassName="block">
        <div className="relative">
          <AppIcon name="search" tone="neutral" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2" />
          <Input aria-label={ar ? "بحث: لوحة، رقم هيكل، ماركة…" : "Rechercher : plaque, châssis, marque…"} className="ps-9" placeholder={ar ? "بحث: لوحة، رقم هيكل، ماركة…" : "Rechercher : plaque, châssis, marque…"} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </FilterBar>

      {!loading && loadError && <SectionLoadError title={ar ? "المركبات غير متاحة" : "Véhicules indisponibles"}
        retryLabel={ar ? "إعادة المحاولة" : "Réessayer"} onRetry={load} />}
      {!loading && !loadError && <SectionResults label={ar ? `${items.length} نتيجة` : `${items.length} résultat${items.length === 1 ? "" : "s"}`}
        onReset={search || statusFilter !== "all" || completenessFilter !== "all" ? () => { setSearch(""); setStatusFilter("all"); setCompletenessFilter("all"); } : undefined}
        resetLabel={ar ? "إعادة ضبط الفلاتر" : "Réinitialiser les filtres"} />}
      {/* Liste */}
      {loading && (
        <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل المركبات" : "Chargement des véhicules"}>
          <Skeleton className="h-24" />
          <Skeleton className="mt-2 h-24" />
        </div>
      )}
      {!loading && !loadError && items.length === 0 && (
        <EmptyState icon="vehicle" title={ar ? "لا توجد مركبات مطابقة" : "Aucun véhicule correspondant"} description={ar ? "عدّل عوامل التصفية أو البحث." : "Modifiez vos filtres ou votre recherche."} />
      )}

      {!loading && !loadError && items.length > 0 && (
        <>
          {/* Ordinateur (≥ 1024 px) : tableau */}
          <Card className="hidden overflow-hidden p-0 lg:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-card-hover">
                  <TableHead className="text-start normal-case tracking-normal">{ar ? "المركبة" : "Véhicule"}</TableHead>
                  <TableHead className="text-start normal-case tracking-normal">
                    {ar ? "اللوحة (تنسيق البوابة)" : "Plaque (format portail)"}
                  </TableHead>
                  <TableHead className="text-start normal-case tracking-normal">{ar ? "العقد" : "Contrat"}</TableHead>
                  <TableHead className="text-start normal-case tracking-normal">{ar ? "الاكتمال" : "Complétude"}</TableHead>
                  <TableHead className="text-start normal-case tracking-normal">{ar ? "حالة البوابة" : "Statut portail"}</TableHead>
                  <TableHead className="text-end normal-case tracking-normal">{ar ? "إجراء" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <p className="font-medium text-ink">{v.brand} {v.model}</p>
                      <p className="text-xs text-muted-foreground">
                        <span dir="ltr">{v.plate}</span> · {v.vin || (ar ? "بدون رقم هيكل" : "châssis manquant")}
                      </p>
                    </TableCell>
                    <TableCell>
                      <PlateBadge plate={v.portalPlate || v.plate} compact />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <p className="text-xs text-muted-foreground">{contractLabel(v)}</p>
                      {v.tasrihContractType === "location" && (
                        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {v.contractStart ? formatDate(v.contractStart) : "?"}
                          <AppIcon name="arrow-right" size="sm" />
                          {v.contractEnd ? formatDate(v.contractEnd) : "?"}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <CompletenessBadge item={v} ar={ar} fieldLabels={fieldLabels} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <StatusBadge tone={TASRIH_VEHICLE_TONE[v.tasrihVehicleStatus]} label={label(v.tasrihVehicleStatus)} className="w-fit" />
                        {v.tasrihVehicleStatus === "REJETE" && v.tasrihRejectReason && (
                          <span className="max-w-[14rem] truncate text-ck-meta text-destructive" title={v.tasrihRejectReason}>
                            {v.tasrihRejectReason}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-end">
                      {data?.canEdit ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => {
                            setStatusTarget(v);
                            setStatusValue(v.tasrihVehicleStatus);
                            setReason(v.tasrihRejectReason || "");
                          }}
                        >
                          <AppIcon name="attention" size="sm" />
                          {ar ? "تغيير الحالة" : "Statut"}
                        </Button>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile / tablette : cartes */}
          <div className="space-y-2 lg:hidden">
            {items.map((v) => (
              <Card key={v.id} className="tasrih-vehicle-card p-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{v.brand} {v.model}</p>
                      <p className="truncate text-xs text-muted-foreground" dir="ltr">{v.plate}</p>
                    </div>
                    <StatusBadge tone={TASRIH_VEHICLE_TONE[v.tasrihVehicleStatus]} label={label(v.tasrihVehicleStatus)} className="shrink-0" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <PlateBadge plate={v.portalPlate || v.plate} compact />
                    {" · "}
                    {contractLabel(v)}
                  </p>
                  <CompletenessBadge item={v} ar={ar} fieldLabels={fieldLabels} />
                  {v.tasrihVehicleStatus === "REJETE" && v.tasrihRejectReason && (
                    <p className="rounded-md bg-destructive/10 p-2 text-ck-meta text-destructive">
                      {ar ? "سبب الرفض" : "Motif de rejet"} : {v.tasrihRejectReason}
                    </p>
                  )}
                  {data?.canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full gap-1.5"
                      onClick={() => {
                        setStatusTarget(v);
                        setStatusValue(v.tasrihVehicleStatus);
                        setReason(v.tasrihRejectReason || "");
                      }}
                    >
                      <AppIcon name="attention" size="sm" />
                      {ar ? "تغيير الحالة (يدويًا)" : "Changer le statut (manuel)"}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* ===== Dialog : changement de statut portail (manuel) ===== */}
      <Dialog
        open={!!statusTarget}
        onOpenChange={(o) => {
          if (!o) {
            setStatusTarget(null);
            setReason("");
          }
        }}
      >
        <DialogContent className="max-w-md w-[95vw]">
          <DialogHeader className="text-start">
            <DialogTitle>{ar ? "تغيير حالة البوابة (يدويًا)" : "Changer le statut portail (manuel)"}</DialogTitle>
            <DialogDescription>
              {statusTarget ? <>{statusTarget.brand} {statusTarget.model} · <span dir="ltr">{statusTarget.portalPlate || statusTarget.plate}</span></> : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="flex items-start gap-1.5 rounded-lg bg-surface-card-hover p-2.5 text-xs text-muted-foreground">
              <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
              <span>
                {ar ? TASRIH_VEHICLE_UNSYNCED_NOTICE_AR : TASRIH_VEHICLE_UNSYNCED_NOTICE}.
                {" "}
                {ar
                  ? "انسخ الحالة كما تظهر على البوابة."
                  : "Recopiez le statut tel qu'affiché sur le portail."}
              </span>
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="tasrih-vehicle-status">{ar ? "الحالة" : "Statut"}</Label>
              <Select value={statusValue} onValueChange={(v) => setStatusValue(v as TasrihVehicleStatus)}>
                <SelectTrigger id="tasrih-vehicle-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASRIH_VEHICLE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{label(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {statusValue === "REJETE" && (
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-vehicle-reason">
                  {ar ? "سبب الرفض (إجباري)" : "Motif de rejet (obligatoire)"}
                </Label>
                <Textarea
                  id="tasrih-vehicle-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    ar
                      ? "السبب المعروض على البوابة، يجب تصحيحه"
                      : "Motif affiché par le portail, à corriger"
                  }
                />
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => { setStatusTarget(null); setReason(""); }}>
                {ar ? "إلغاء" : "Annuler"}
              </Button>
              <Button onClick={confirmStatus} disabled={busy}>
                {busy && <AppIcon name="loading" size="sm" className="me-1.5 animate-spin" />}
                {ar ? "تأكيد" : "Confirmer"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ===== Dialog : rapport avant export Excel ===== */}
      <Dialog open={showExport} onOpenChange={setShowExport}>
        <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto scrollbar-thin">
          <DialogHeader className="text-start">
            <DialogTitle className="flex items-center gap-2">
              <AppIcon name="spreadsheet" tone="success" size="md" />
              {ar ? "تصدير Excel — تقرير قبل التصدير" : "Export Excel — rapport avant export"}
            </DialogTitle>
            <DialogDescription>
              {ar
                ? "نموذج البوابة: نفس الأعمدة وبنفس الترتيب. الاستيراد يتم يدويًا على البوابة."
                : "Modèle du portail : mêmes colonnes, même ordre. L'import se fait manuellement sur le portail."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {/* Périmètre : véhicules affichés (filtres et recherche actifs) */}
            {(statusFilter !== "all" || completenessFilter !== "all" || search.trim()) && (
              <p className="flex items-start gap-1.5 rounded-md bg-surface-card-hover p-2.5 text-ck-meta text-muted-foreground">
                <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
                <span>
                  {ar
                    ? `التقرير يشمل المركبات المعروضة فقط (${items.length}) — أزل عوامل التصفية لعرض الكل.`
                    : `Rapport établi sur les ${items.length} véhicule(s) affiché(s) — retirez les filtres pour tous les voir.`}
                </span>
              </p>
            )}

            {/* Véhicules exportables (sélection modifiable, complets par défaut) */}
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <AppIcon name="success" tone="success" size="sm" />
                {ar ? "مركبات قابلة للتصدير" : "Véhicules exportables"}
                <span className="rounded-full bg-success/15 px-2 text-xs text-success tabular-nums">
                  {exportable.length}
                </span>
              </p>
              {exportable.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {ar ? "لا شيء — أكمل الحقول الناقصة أولًا." : "Aucun — complétez d'abord les champs manquants."}
                </p>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto scrollbar-thin rounded-lg p-2 bg-surface-card">
                  {exportable.map((v) => (
                    <label
                      key={v.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md p-1.5 text-sm transition-colors hover:bg-surface-hover dark:hover:bg-surface-card-hover"
                    >
                      <Checkbox
                        checked={selected.has(v.id)}
                        onCheckedChange={(checked) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(v.id);
                            else next.delete(v.id);
                            return next;
                          })
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {v.brand} {v.model} · <PlateBadge plate={v.portalPlate || v.plate} compact />
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {exportable.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-xs"
                    onClick={() => setSelected(new Set(exportable.map((v) => v.id)))}
                  >
                    {ar ? "تحديد الكل" : "Tout sélectionner"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-xs"
                    onClick={() => setSelected(new Set())}
                  >
                    <AppIcon name="close" size="sm" className="me-1" />
                    {ar ? "إلغاء التحديد" : "Tout désélectionner"}
                  </Button>
                </div>
              )}
            </div>

            {/* Véhicules exclus (avec la raison) */}
            {excluded.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <AppIcon name="warning" tone="warning" size="sm" />
                  {ar ? "مركبات مستبعدة" : "Véhicules exclus"}
                  <span className="rounded-full bg-warning-bg dark:bg-warning/15 px-2 text-xs text-warning tabular-nums">
                    {excluded.length}
                  </span>
                </p>
                <div className="max-h-56 space-y-1.5 overflow-y-auto scrollbar-thin rounded-lg bg-warning-bg dark:bg-warning/15 p-2">
                  {excluded.map((v) => (
                    <div key={v.id} className="rounded-md p-1.5 text-xs">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                        {v.brand} {v.model} · <PlateBadge plate={v.plate} compact />
                      </p>
                      <p className="mt-0.5 text-warning">
                        {ar ? "ناقص أو غير صالح" : "Manquant ou invalide"} :{" "}
                        {[...v.completeness.missing, ...v.completeness.invalid]
                          .map((f) => fieldLabels[f as keyof typeof fieldLabels])
                          .join(" · ")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-ck-meta text-muted-foreground">
              {ar
                ? "يُنشأ الملف على الخادم دون تخزين أي بيانات. النوع « normale »، التواريخ JJ/MM/AAAA، نوع العقد بأحرف صغيرة."
                : "Le fichier est généré côté serveur sans stockage de données. Type « normale », dates JJ/MM/AAAA, type de contrat en minuscules."}
            </p>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setShowExport(false)}>
                {ar ? "إلغاء" : "Annuler"}
              </Button>
              <Button
                onClick={doExport}
                variant="brand"
                className="gap-2"
                disabled={exporting || selected.size === 0}
              >
                {exporting ? (
                  <AppIcon name="loading" size="sm" className="animate-spin" />
                ) : (
                  <AppIcon name="download" size="sm" />
                )}
                {ar
                  ? `تصدير (${selected.size})`
                  : `Exporter (${selected.size})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Badge « Complet » ou liste des champs manquants / invalides. */
function CompletenessBadge({
  item,
  ar,
  fieldLabels,
}: {
  item: VehicleItem;
  ar: boolean;
  fieldLabels: typeof TASRIH_FIELD_LABELS;
}) {
  if (item.completeness.complete) {
    return (
      <StatusBadge tone="success" icon="success" label={ar ? "مكتمل" : "Complet"} className="w-fit" />
    );
  }
  const fields = [...item.completeness.missing, ...item.completeness.invalid]
    .map((f) => fieldLabels[f as keyof typeof fieldLabels])
    .join(" · ");
  return (
    <span title={fields} className="contents">
      <StatusBadge tone="warning" icon="warning" className="w-fit items-start">
        <span className="max-w-[16rem] truncate">{fields}</span>
      </StatusBadge>
    </span>
  );
}
