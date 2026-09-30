"use client";

/**
 * Page « Déclarations préalables » (Tasrih-Saeq / NARSA).
 * Filtres par statut + compteurs, et section « Nécessite votre attention » :
 * réservations qui commencent dans la fenêtre configurée (24 h par défaut,
 * paramétrable) sans déclaration Active.
 *
 * Rappel : le portail est 100% manuel, l'application ne synchronise rien.
 */

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Search, ShieldAlert, ExternalLink, AlertTriangle, Loader2, Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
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
  type PreDeclarationStatus,
} from "@/lib/tasrih/pre-declaration";

interface Item {
  id: string;
  status: PreDeclarationStatus;
  externalRef: string | null;
  periodStart: string;
  periodEnd: string;
  periodNeedsUpdate?: boolean;
  reservation?: { id: string; reference: string } | null;
  vehicle?: { plate: string; brand: string; model: string } | null;
  client?: { firstName: string; lastName: string; companyName: string | null } | null;
}

interface AttentionItem {
  reservationId: string;
  reference: string;
  startDate: string;
  endDate: string;
  vehicle: { plate: string; brand: string; model: string };
  client: { firstName: string; lastName: string; companyName: string | null };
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

  const clientName = (c?: { firstName: string; lastName: string; companyName: string | null } | null) =>
    c ? (c.companyName || `${c.firstName} ${c.lastName}`.trim()) : "—";

  return (
    <div className="space-y-5" dir={ar ? "rtl" : "ltr"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <ShieldAlert className="h-5 w-5 text-info" />
            {ar ? "التصاريح المسبقة" : "Déclarations préalables"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}.
          </p>
        </div>
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={settings?.portalUrl || TASRIH_PORTAL_URL} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-4 w-4" />
            {ar ? "فتح البوابة" : "Ouvrir le portail"}
          </a>
        </Button>
      </div>

      {/* Compteurs / filtres par statut */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
        <button
          onClick={() => setStatus("all")}
          className={cn(
            "rounded-xl border border-border p-3 text-start transition-colors",
            status === "all" ? "bg-muted" : "bg-card hover:bg-muted/50"
          )}
        >
          <p className="text-xs text-muted-foreground">{ar ? "الكل" : "Tous"}</p>
          <p className="text-lg font-semibold">
            {Object.values(counts).reduce((a, b) => a + b, 0)}
          </p>
        </button>
        {PRE_DECLARATION_STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={cn(
              "rounded-xl border border-border p-3 text-start transition-colors",
              status === s ? "bg-muted" : "bg-card hover:bg-muted/50"
            )}
          >
            <p className="truncate text-xs text-muted-foreground">{label(s)}</p>
            <p className="text-lg font-semibold">{counts[s] ?? 0}</p>
          </button>
        ))}
      </div>

      {/* Nécessite votre attention */}
      <Card className="p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="h-4 w-4 text-warning" />
          {ar ? "يتطلب انتباهكم" : "Nécessite votre attention"}
          <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs text-warning">{attention.length}</span>
        </h3>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {ar
            ? `حجوزات تبدأ خلال ${settings?.attentionWindowHours ?? 24} ساعة بدون تصريح نشط.`
            : `Réservations qui commencent dans les ${settings?.attentionWindowHours ?? 24} h sans déclaration Active (délai paramétrable).`}
        </p>
        <div className="mt-3 space-y-2">
          {attention.length === 0 && (
            <p className="text-sm text-muted-foreground">{ar ? "لا شيء" : "Rien à signaler."}</p>
          )}
          {attention.map((a) => (
            <motion.button
              key={a.reservationId}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => setOpenReservation(a.reservationId)}
              className="flex w-full flex-col gap-1 rounded-lg border border-warning/30 bg-warning/5 p-3 text-start hover:bg-warning/10 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm font-medium">
                {a.reference} · {a.vehicle?.plate}
              </span>
              <span className="text-xs text-muted-foreground">
                {clientName(a.client)} · {ar ? "البداية" : "Début"} {formatDate(a.startDate)}
              </span>
            </motion.button>
          ))}
        </div>
      </Card>

      {/* Recherche */}
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="ps-9"
          placeholder={ar ? "بحث: مرجع، لوحة، عميل…" : "Rechercher : référence, plaque, client…"}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Liste */}
      <div className="space-y-2">
        {loading && (
          <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {ar ? "جار التحميل…" : "Chargement…"}
          </div>
        )}
        {!loading && items.length === 0 && (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            {ar ? "لا يوجد تصريح مسبق." : "Aucune déclaration préalable."}
          </Card>
        )}
        {items.map((d) => (
          <Card
            key={d.id}
            className="cursor-pointer p-4 transition-colors hover:bg-muted/40"
            onClick={() => d.reservation && setOpenReservation(d.reservation.id)}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {d.reservation?.reference} · {d.vehicle?.plate}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {clientName(d.client)} · {formatDate(d.periodStart)} → {formatDate(d.periodEnd)}
                  {d.externalRef ? ` · ${ar ? "مرجع" : "Réf."} ${d.externalRef}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {d.periodNeedsUpdate && (
                  <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs text-warning">
                    {ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE}
                  </span>
                )}
                <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", PRE_DECLARATION_STATUS_COLORS[d.status])}>
                  {label(d.status)}
                </span>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={!!openReservation} onOpenChange={(o) => { if (!o) { setOpenReservation(null); load(); } }}>
        <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto scrollbar-thin sm:w-auto">
          <DialogHeader>
            <DialogTitle>{ar ? "التصريح المسبق" : "Déclaration préalable"}</DialogTitle>
            <DialogDescription>
              {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}.
            </DialogDescription>
          </DialogHeader>
          {openReservation && <TasrihPreDeclarationPanel reservationId={openReservation} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
