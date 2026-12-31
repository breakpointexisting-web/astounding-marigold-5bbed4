"use client";

import type { CollectionFilter } from "@/lib/cockpit/receivables";
import { DetailOverview } from "@/components/shared/detail-overview";

import { RegisterOverview } from "@/components/shared/register-overview";
import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { DossierTrash, TrashDossierButton } from "@/components/shared/dossier-trash";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { formatMAD, formatDate } from "@/lib/format";
import { PAYMENT_STATUS, PAYMENT_METHOD } from "@/lib/constants";
import { StatusBadge } from "@/components/shared/badges";
import { IconTile, IndicatorIcon } from "@/components/shared/icon-tile";
import { toast } from "@/lib/sonner-util";
import { emitCountersRefresh } from "@/lib/refresh-bus";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";

interface Invoice {
  id: string;
  number: string;
  reservationId?: string | null;
  clientId?: string | null;
  clientName: string;
  clientCin?: string | null;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientAddress?: string | null;
  clientCity?: string | null;
  clientCompany?: string | null;
  clientIce?: string | null;
  vehicleLabel?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  days?: number | null;
  lines: string;
  subtotalHT: number;
  tvaRate: number;
  tvaAmount: number;
  totalTTC: number;
  paymentStatus: string;
  paymentMethod?: string | null;
  paidAmount: number;
  paidAt?: string | null;
  depositAmount: number;
  depositStatus: string;
  status: string;
  notes?: string | null;
  issueDate: string;
  dueDate?: string | null;
}

const INVOICE_STATUS = {
  issued: { label: "Émise", color: "tone-info" },
  paid: { label: "Payée", color: "tone-success" },
  cancelled: { label: "Annulée", color: "tone-neutral" },
} as const;

const DEPOSIT_STATUS = {
  pending: { label: "En attente", color: "tone-warning" },
  returned: { label: "Restituée", color: "tone-success" },
  withheld: { label: "Conservée", color: "tone-danger" },
} as const;

export function InvoicesView({ initialSearch, initialInvoiceId, initialCollection, canDelete = false }: {
  canDelete?: boolean;
  initialSearch?: { query: string; nonce: number };
  initialInvoiceId?: string;
  initialCollection?: CollectionFilter;
} = {}) {
  const { t: trUi , lang } = useI18n();
  const [records, setRecords] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useNavigationReady(!loading);
  // Pré-rempli par la recherche globale de l'en-tête (numéro de facture choisi).
  const [search, setSearch] = useInitialSearch(initialSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [collection, setCollection] = useState(initialCollection);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [showForm, setShowForm] = useState(false);
  const hasFilters = Boolean(search || collection) || statusFilter !== "all" || paymentFilter !== "all";
  const clearFilters = () => { setSearch(""); setStatusFilter("all"); setPaymentFilter("all"); setCollection(undefined); };

  const query = search.trim().toLocaleLowerCase();
  const invoices = records.filter(i =>
    (!collection || (statusFilter === "all" || i.status === statusFilter) &&
      (paymentFilter === "all" || i.paymentStatus === paymentFilter)) &&
    (!query || [i.number, i.clientName, i.clientCompany, i.clientCin, i.vehicleLabel]
      .some(value => value?.toLocaleLowerCase().includes(query))));

  const latestRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams();
    if (collection) params.set("collection", collection);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (paymentFilter !== "all") params.set("paymentStatus", paymentFilter);

    try {
      const res = await fetch(`/api/invoices?${params.toString()}`);
      if (!res.ok) throw new Error("Chargement indisponible");
      if (res.ok) {
        const data: Invoice[] = await res.json();
        if (request === latestRequest.current) setRecords(data);
      }
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true); } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [collection, statusFilter, paymentFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const openedInvoiceId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!initialInvoiceId || loading || loadError || openedInvoiceId.current === initialInvoiceId) return;
    const frame = requestAnimationFrame(() => {
      openedInvoiceId.current = initialInvoiceId;
      const invoice = records.find(record => record.id === initialInvoiceId);
      if (invoice) setSelected(invoice);
      else toast.error(trUi("message.cette_facture_n_est_plus_disponible"));
    });
    return () => cancelAnimationFrame(frame);
  }, [initialInvoiceId, loading, loadError, records]);

  const handleCancel = async (inv: Invoice) => {
    if (!confirm(trUi("action.cancel_invoice").replace("{reference}", `\u2068${inv.number}\u2069`))) return;
    const res = await fetch(`/api/invoices/${inv.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(trUi("message.facture_annulee"));
      setSelected(null);
      loadData();
      emitCountersRefresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(localizeApiError(err.error, lang) || trUi("action.http_cancel").replace("{status}", String(res.status)));
    }
  };

  const handleMarkPaid = async (inv: Invoice) => {
    const res = await fetch(`/api/invoices/${inv.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentStatus: "paid",
        paidAmount: inv.totalTTC,
        paidAt: new Date().toISOString(),
      }),
    });
    if (res.ok) {
      toast.success(trUi("message.facture_marquee_comme_payee"));
      const updated = await res.json();
      setSelected(updated);
      loadData();
      // L'encaissement est répercuté sur la réservation liée (API) :
      // le compteur « impayées » baisse immédiatement.
      emitCountersRefresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast.error(localizeApiError(err.error, lang) || trUi("action.http_payment").replace("{status}", String(res.status)));
    }
  };

  const handleExport = () => {
    window.open(`/api/invoices/export?status=${statusFilter}`, "_blank");
  };

  // Stats
  const stats = {
    total: invoices.length,
    totalHT: invoices.filter(i => i.status !== "cancelled").reduce((s, i) => s + i.subtotalHT, 0),
    totalTVA: invoices.filter(i => i.status !== "cancelled").reduce((s, i) => s + i.tvaAmount, 0),
    totalTTC: invoices.filter(i => i.status !== "cancelled").reduce((s, i) => s + i.totalTTC, 0),
    paid: invoices.filter(i => i.paymentStatus === "paid").length,
    unpaid: invoices.filter(i => i.paymentStatus === "unpaid").length,
  };

  const headerSubtitle = trUi("invoice.header").replace("{count}", String(invoices.length));
  const headerActions = <>
    {canDelete && <DossierTrash module="invoices" onRestored={loadData} />}
    <Button variant="outline" onClick={handleExport} className="flex-1 sm:flex-none">
      <AppIcon name="spreadsheet" size="sm" /> {trUi("ui.export_csv")}
    </Button>
    <Button onClick={() => setShowForm(true)} className="flex-1 sm:flex-none" variant="brand">
      <AppIcon name="add" size="sm" /> {trUi("ui.nouvelle_facture")}
    </Button>
  </>;

  return (
    <PageShell
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={trUi("search.group.invoices")} subtitle={headerSubtitle} mobileActions={headerActions} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={trUi("search.group.invoices")} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >

      <FilterBar>
          <div className="relative flex-1">
            <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
            <Input
              aria-label={trUi("ui.rechercher_une_facture_numero_client_vehicule")}
              placeholder={trUi("ui.rechercher_numero_client_vehicule")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-44" aria-label={trUi("ui.filtrer_par_statut")}>
              <SelectValue placeholder={trUi("ui.statut")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_statuts")}</SelectItem>
              {Object.keys(INVOICE_STATUS).map((k) => (
                <SelectItem key={k} value={k}>{trUi(`invoice.status.${k}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-full md:w-44" aria-label={trUi("ui.filtrer_par_paiement")}>
              <SelectValue placeholder={trUi("ui.paiement")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.tous_paiements")}</SelectItem>
              {Object.keys(PAYMENT_STATUS).map((k) => (
                <SelectItem key={k} value={k}>{trUi(`payment.${k}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
      </FilterBar>

      <RegisterOverview title={trUi("search.group.invoices")} >
      <div className="workspace-stats">
        <StatCard label={trUi("ui.total_ht")} value={formatMAD(stats.totalHT)} icon="wallet" tone="neutral" />
        <StatCard label={trUi("ui.tva_collectee")} value={formatMAD(stats.totalTVA)} icon="tax" tone="warning" />
        <StatCard label={trUi("ui.total_ttc")} value={formatMAD(stats.totalTTC)} icon="cash" tone="success" />
        <StatCard label={trUi("ui.impayees")} value={String(stats.unpaid)} icon="clock" tone="danger" />
      </div>

      </RegisterOverview>

      {!loading && !loadError && stats.total > 0 && <section className="studio-ledger">
        <h2>{trUi("ui.repartition_des_paiements")}</h2>
        <p>{trUi("invoice.payment_distribution").replace("{count}", String(stats.total))}</p>
        <div className="studio-ledger-bar" aria-hidden="true">
          {Object.keys(PAYMENT_STATUS).map(key => <i key={key} data-payment={key}
            style={{ flexGrow: invoices.filter(invoice => invoice.paymentStatus === key).length }} />)}
        </div>
        <div className="studio-ledger-legend">{Object.keys(PAYMENT_STATUS).map((key) =>
          <button key={key} type="button" aria-pressed={paymentFilter === key}
            onClick={() => setPaymentFilter(paymentFilter === key ? "all" : key)}>
            <i data-payment={key} />{trUi(`payment.${key}`)} <b>{invoices.filter(invoice => invoice.paymentStatus === key).length}</b>
          </button>)}</div>
      </section>}
      {/* Filtres */}
      {collection && <div className="mb-3 flex flex-wrap items-center gap-3" role="status">
        <strong>{collection === "overdue"
          ? lang === "ar" ? "الفواتير المتأخرة" : "Factures en retard"
          : lang === "ar" ? "فواتير للتحصيل" : "Factures à encaisser"}</strong>
        <button type="button" className="underline underline-offset-2" onClick={clearFilters}>
          {lang === "ar" ? "عرض كل الفواتير" : "Voir toutes les factures"}
        </button>
      </div>}


      {!loading && !loadError && <SectionResults label={trUi(invoices.length === 1 ? "invoice.displayed_one" : "invoice.displayed").replace("{count}", String(invoices.length))}
        onReset={hasFilters ? clearFilters : undefined} />}
      {/* Liste */}
      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-card border border-line bg-surface-card p-3">
              <Skeleton className="size-10 shrink-0 rounded-lg" />
              {/* Mêmes dimensions que la ligne chargée (phase 5 étape 3) :
                  3 lignes de texte (20 + 4 + 16 + 2 + 18 = 60 px, cf. h-data-1 /
                  h-ref / h-meta de InvoiceRow), montant (20 mobile / 26 bureau,
                  cf. h-amount-md / h-amount-lg) + ligne HT (bureau), chevron.
                  Avant : 2 lignes + montant h-5 seul = 64 px contre ~83 px
                  chargés, soit ~19 px de saut par ligne. */}
              <div className="min-w-0 flex-1">
                <Skeleton className="h-5 w-2/5" />
                <Skeleton className="mt-1 h-4 w-3/5" />
                <Skeleton className="mt-0.5 h-[18px] w-1/2" />
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <Skeleton className="h-5 w-20 sm:h-[26px]" />
                <Skeleton className="mt-0.5 hidden h-4 w-24 sm:block" />
              </div>
              <Skeleton className="size-4 shrink-0 rounded-sm" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <SectionLoadError title={trUi("ui.factures_indisponibles")} onRetry={loadData} />
      ) : invoices.length === 0 ? (
        <EmptyState
          icon="document"
          title={hasFilters ? "Aucune facture ne correspond" : "Aucune facture"}
          description={hasFilters ? "Modifiez la recherche ou les critères de paiement et de statut." : "Créez une nouvelle facture pour commencer."}
          action={hasFilters ? undefined : <Button onClick={() => setShowForm(true)}>{trUi("ui.nouvelle_facture")}</Button>}
        />
      ) : (
        <div className="space-y-3">
          {invoices.map((inv) => (
            <InvoiceRow key={inv.id} invoice={inv} onClick={() => setSelected(inv)} />
          ))}
        </div>
      )}

      {/* Modales */}
      {showForm && (
        <InvoiceFormDialog
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadData(); }}
        />
      )}

      {selected && (
        <InvoiceDetailDialog
          invoice={selected}
          onClose={() => setSelected(null)}
          onCancel={() => handleCancel(selected)}
          onTrashed={canDelete ? () => { setSelected(null); void loadData(); } : undefined}
          onMarkPaid={() => handleMarkPaid(selected)}
        />
      )}
    </PageShell>
  );
}

function StatCard({ label, value, icon, tone }: { label: string; value: string; icon: AppIconName; tone: "neutral" | "success" | "warning" | "danger" }) {
  return (
    <Card data-tone={tone} className="p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="h-eyebrow">{label}</p>
          <p className="h-amount-lg mt-1.5 break-words" title={value}>{value}</p>
        </div>
        <IconTile name={icon} tone={tone} className="hidden shrink-0 xl:inline-flex" />
      </div>
    </Card>
  );
}

function InvoiceRow({ invoice: i, onClick }: { invoice: Invoice; onClick: () => void }) {
  const { t: trUi } = useI18n();
  const status = INVOICE_STATUS[i.status as keyof typeof INVOICE_STATUS];
  const payStatus = PAYMENT_STATUS[i.paymentStatus as keyof typeof PAYMENT_STATUS];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}>
      <Card
        role="button"
        tabIndex={0}
        aria-label={trUi("invoice.open").replace("{number}", `\u2068${i.number}\u2069`).replace("{client}", `\u2068${i.clientCompany || i.clientName}\u2069`).replace("{amount}", `\u2068${formatMAD(i.totalTTC)}\u2069`)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
        className="register-result cursor-pointer transition-colors hover:bg-surface-hover active:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand dark:hover:bg-surface-card-hover"
        onClick={onClick}
      >
        <CardContent className="flex items-center gap-3 p-3">
          {/* IconTile */}
          <IconTile name="invoice" tone={i.paymentStatus === "unpaid" ? "danger" : "neutral"} />

          {/* Infos — client d'abord, référence administrative discrète.
              Règle « 2 badges max » : statut en badge, paiement en icône. */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="h-data-1 truncate">{i.clientCompany || i.clientName}</span>
              {status && (
                <StatusBadge tone={status.color.replace("tone-", "") as never} label={trUi(`invoice.status.${i.status}`)} />
              )}
              {payStatus && (
                <IndicatorIcon
                  name={payStatus.color === "tone-success" ? "success" : payStatus.color === "tone-warning" ? "clock" : "error"}
                  label={trUi("invoice.payment").replace("{status}", trUi(`payment.${i.paymentStatus}`))}
                  tone={payStatus.color.replace("tone-", "") as never}
                />
              )}
            </div>
            <p className="h-ref mt-1"><bdi dir="ltr">{i.number}</bdi></p>
            <p className="h-meta mt-0.5 flex flex-wrap items-center gap-x-2">
              <AppIcon name="calendar" tone="neutral" size="sm" className="shrink-0" />
              <span className="tabular-nums">{formatDate(i.issueDate)}</span>
              {i.dueDate && (<><span className="text-text-faint hidden sm:inline">·</span><span className="tabular-nums">{trUi("ui.echeance")} {formatDate(i.dueDate)}</span></>)}
              {i.vehicleLabel && (<><span className="text-text-faint hidden sm:inline">·</span><span className="truncate">{i.vehicleLabel}</span></>)}
            </p>
          </div>

          {/* Montant — TOTAL TTC prioritaire, visible aussi sur mobile */}
          <div className="flex shrink-0 flex-col items-end">
            <p className="h-amount-md sm:h-amount-lg">{formatMAD(i.totalTTC)}</p>
            <p className="h-ref mt-0.5 hidden sm:block">HT {formatMAD(i.subtotalHT)} + TVA {formatMAD(i.tvaAmount)}</p>
          </div>
          <AppIcon name="chevron-right" tone="neutral" size="sm" className="shrink-0" />
        </CardContent>
      </Card>
    </motion.div>
  );
}

function InvoiceDetailDialog({
  invoice: i,
  onClose,
  onCancel,
  onTrashed,
  onMarkPaid,
}: {
  invoice: Invoice;
  onClose: () => void;
  onCancel: () => void;
  onTrashed?: () => void;
  onMarkPaid: () => void;
}) {
  const { t: trUi, lang } = useI18n();
  const lines = JSON.parse(i.lines) as Array<{ designation: string; quantity: number; unitPriceHT: number; totalHT: number }>;
  const status = INVOICE_STATUS[i.status as keyof typeof INVOICE_STATUS];
  const payStatus = PAYMENT_STATUS[i.paymentStatus as keyof typeof PAYMENT_STATUS];
  const depositStatus = DEPOSIT_STATUS[i.depositStatus as keyof typeof DEPOSIT_STATUS];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent layout="sections" className="max-w-3xl">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div>
              <DialogTitle className="text-xl"><bdi dir="ltr">{i.number}</bdi></DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-1.5">
                {status && (
                  <StatusBadge tone={status.color.replace("tone-", "") as never} label={trUi(`invoice.status.${i.status}`)} />
                )}
                {payStatus && (
                  <StatusBadge tone={payStatus.color.replace("tone-", "") as never} label={trUi("invoice.payment").replace("{status}", trUi(`payment.${i.paymentStatus}`))} />
                )}
                <span className="h-meta tabular-nums">{trUi("ui.emise_le")} {formatDate(i.issueDate)}</span>
                {i.dueDate && <span className="h-meta tabular-nums">· Échéance {formatDate(i.dueDate)}</span>}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <DialogBody className="space-y-4">
        <DetailOverview items={[
          { label: trUi("ui.client_facture"), value: i.clientName },
          { label: trUi("ui.emise_le"), value: formatDate(i.issueDate) },
          { label: trUi("ui.total_ttc"), value: formatMAD(i.totalTTC) },
          { label: trUi("ui.paye"), value: formatMAD(i.paidAmount) },
        ]} />
        {/* Client */}
        <Card className="p-3">
          <div className="h-eyebrow flex items-center gap-1.5">
            <AppIcon name="client" size="sm" /> {trUi("ui.client_facture")}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div>
              <p className="h-data-1">{i.clientName}</p>
              {i.clientCompany && <p className="h-data-2 mt-0.5">{i.clientCompany}</p>}
              {i.clientCin && <p className="h-ref mt-0.5">{trUi("ui.cin")} {i.clientCin}</p>}
            </div>
            <div className="text-end">
              {i.clientPhone && <p className="h-data-2 tabular-nums">{i.clientPhone}</p>}
              {i.clientEmail && <p className="h-meta mt-0.5">{i.clientEmail}</p>}
              {(i.clientAddress || i.clientCity) && (
                <p className="h-meta mt-0.5">
                  {[i.clientAddress, i.clientCity].filter(Boolean).join(", ")}
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Véhicule + période */}
        {(i.vehicleLabel || i.startDate) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {i.vehicleLabel && (
              <Card className="p-3">
                <div className="h-eyebrow flex items-center gap-1.5">
                  <AppIcon name="vehicle" size="sm" /> {trUi("ui.vehicule")}
                </div>
                <p className="h-data-2 mt-2">{i.vehicleLabel}</p>
              </Card>
            )}
            {i.startDate && (
              <Card className="p-3">
                <div className="h-eyebrow flex items-center gap-1.5">
                  <AppIcon name="calendar" size="sm" /> {trUi("ui.periode")}
                </div>
                <p className="h-data-2 mt-2 tabular-nums">
                  {formatDate(i.startDate)} → {formatDate(i.endDate)}
                </p>
                {i.days && <p className="h-meta mt-0.5 tabular-nums">{i.days} jour(s)</p>}
              </Card>
            )}
          </div>
        )}

        {/* Lignes */}
        <Card className="p-0 overflow-hidden">
          <div className="h-eyebrow grid grid-cols-6 gap-2 bg-surface-card-hover px-4 py-2 sm:grid-cols-12">
            <div className="col-span-6">{trUi("ui.designation")}</div>
            <div className="col-span-2 text-start sm:col-span-1 sm:text-center">{trUi("ui.qte")}</div>
            <div className="col-span-2 text-end">{trUi("ui.p_u_ht")}</div>
            <div className="col-span-2 text-end sm:col-span-3">{trUi("ui.total_ht")}</div>
          </div>
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-6 gap-2 px-4 py-2.5 sm:grid-cols-12">
              <div className="col-span-6 h-data-2 font-normal text-ink-mute">{l.designation}</div>
              <div className="col-span-2 text-start h-meta tabular-nums sm:col-span-1 sm:text-center">{l.quantity}</div>
              <div className="col-span-2 text-end h-meta tabular-nums">{formatMAD(l.unitPriceHT)}</div>
              <div className="col-span-2 text-end h-amount-sm sm:col-span-3">{formatMAD(l.totalHT)}</div>
            </div>
          ))}
        </Card>

        {/* Totaux — div au rendu Card : la regle globale non layeree
            [data-slot="card"] (globals.css:1353) ecrase tout bg-* passe a
            <Card> ; le fond secondaire ne rendrait jamais (cf. etape 6). */}
        <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-secondary shadow-hairline dark:border-line dark:shadow-none">
          <CardContent className="space-y-2 p-3">
            <div className="flex justify-between text-sm">
              <span className="h-meta">{trUi("ui.sous_total_ht")}</span>
              <span className="h-amount-sm">{formatMAD(i.subtotalHT)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="h-meta flex items-center gap-1">
                <AppIcon name="tax" size="sm" /> TVA ({(i.tvaRate * 100).toFixed(0)}%)
              </span>
              <span className="h-amount-sm">{formatMAD(i.tvaAmount)}</span>
            </div>
            <div className="pt-2.5 flex items-baseline justify-between gap-3">
              <span className="h-eyebrow">{trUi("ui.total_ttc")}</span>
              <span className="h-amount-xl">{formatMAD(i.totalTTC)}</span>
            </div>
            {i.depositAmount > 0 && (
              <div className="flex justify-between text-xs">
                <span className="h-meta">Caution ({depositStatus?.label})</span>
                <span className="h-meta tabular-nums">{formatMAD(i.depositAmount)}</span>
              </div>
            )}
            {i.paidAmount > 0 && i.paymentStatus !== "paid" && (
              <div className="flex justify-between text-xs">
                <span className="font-medium text-warning">{trUi("ui.reste_a_payer")}</span>
                <span className="h-amount-sm text-warning">{formatMAD(i.totalTTC - i.paidAmount)}</span>
              </div>
            )}
          </CardContent>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() => window.open(`/api/invoices/${i.id}/pdf?lang=${lang}`, "_blank", "noopener,noreferrer")}
          >
            <AppIcon name="download" size="sm" /> {trUi("ui.facture_pdf")}
          </Button>
          {i.paidAmount > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-success hover:bg-success/10 dark:text-success"
              onClick={() => window.open(`/api/invoices/${i.id}/receipt?lang=${lang}`, "_blank", "noopener,noreferrer")}
            >
              <AppIcon name="receipt" size="sm" /> {trUi("ui.quittance")}
            </Button>
          )}
          {i.paymentStatus !== "paid" && i.status !== "cancelled" && (
            <Button size="sm" variant="outline" className="gap-1.5 text-success hover:bg-success/10 dark:text-success" onClick={onMarkPaid}>
              <AppIcon name="success" size="sm" /> {trUi("ui.marquer_payee")}
            </Button>
          )}
          {onTrashed && <TrashDossierButton module="invoices" id={i.id} onMoved={onTrashed} />}
          {i.status !== "cancelled" && (
            <Button size="sm" variant="destructive-outline" className="gap-1.5" onClick={onCancel}>
              <AppIcon name="close" size="sm" /> {trUi("ui.annuler_facture")}
            </Button>
          )}
        </div>

        </DialogBody>
        <DialogFooter>
          <Button size="sm" onClick={onClose}>{trUi("common.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceFormDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t: trUi , lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState([{ designation: "", quantity: 1, unitPriceHT: 0, totalHT: 0 }]);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientCin, setClientCin] = useState("");
  const [vehicleLabel, setVehicleLabel] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("unpaid");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [notes, setNotes] = useState("");

  const updateLine = (idx: number, field: string, value: any) => {
    const newLines = [...lines];
    newLines[idx] = { ...newLines[idx], [field]: value };
    if (field === "quantity" || field === "unitPriceHT") {
      newLines[idx].totalHT = newLines[idx].quantity * newLines[idx].unitPriceHT;
    }
    setLines(newLines);
  };

  const addLine = () => setLines([...lines, { designation: "", quantity: 1, unitPriceHT: 0, totalHT: 0 }]);
  const removeLine = (idx: number) => setLines(lines.filter((_, i) => i !== idx));

  const subtotalHT = lines.reduce((s, l) => s + l.totalHT, 0);
  const tvaAmount = Math.round(subtotalHT * 0.20);
  const totalTTC = subtotalHT + tvaAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      toast.error(trUi("message.veuillez_saisir_le_nom_du_client"));
      return;
    }
    if (lines.length === 0 || lines.every(l => !l.designation.trim())) {
      toast.error(trUi("message.veuillez_ajouter_au_moins_une_ligne"));
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientName,
          clientPhone,
          clientCin,
          vehicleLabel,
          lines: lines.filter(l => l.designation.trim()),
          paymentStatus,
          paymentMethod: paymentMethod || undefined,
          notes,
        }),
      });
      if (res.ok) {
        toast.success(trUi("message.facture_creee"));
        onSaved();
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.erreur"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent layout="sections" className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="document" tone="neutral" size="md" /> {trUi("ui.nouvelle_facture")}
          </DialogTitle>
          <DialogDescription>
            Numérotation automatique FACT-2026-XXXX · TVA 20% appliquée automatiquement
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} data-dialog-form="">
          <DialogBody className="space-y-4">
          {/* Client */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="clientName">{trUi("ui.client_raison_sociale")}</Label>
              <Input id="clientName" required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Sophie Dubois ou TechMaroc SARL" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clientCin">{trUi("ui.cin_passeport")}</Label>
              <Input id="clientCin" value={clientCin} onChange={(e) => setClientCin(e.target.value)} placeholder="EE123456" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clientPhone">{trUi("reservation.second_driver.phone")}</Label>
              <Input id="clientPhone" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="+212 6XX-XXXXXX" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="vehicleLabel">{trUi("ui.vehicule_optionnel")}</Label>
              <Input id="vehicleLabel" value={vehicleLabel} onChange={(e) => setVehicleLabel(e.target.value)} placeholder="Mercedes Classe C · 24680-L-8" />
            </div>
          </div>

          {/* Lignes */}
          <div className="rounded-lg p-4 bg-surface-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{trUi("ui.lignes_de_facturation")}</h3>
              <Button type="button" size="sm" variant="outline" className="gap-1.5 text-xs" onClick={addLine}>
                <AppIcon name="add" size="sm" /> {trUi("ui.ajouter_ligne")}
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2 rounded-lg p-2.5 sm:grid-cols-12 sm:items-end sm:p-0 bg-surface-card">
                  <div className="col-span-2 space-y-1 sm:col-span-5">
                    <Label htmlFor={`line-designation-${idx}`}>{trUi("ui.designation")}</Label>
                    <Input
                      id={`line-designation-${idx}`}
                      value={l.designation}
                      onChange={(e) => updateLine(idx, "designation", e.target.value)}
                      placeholder="Location Mercedes 7 jours..."
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor={`line-quantity-${idx}`}>{trUi("ui.qte")}</Label>
                    <Input
                      id={`line-quantity-${idx}`}
                      type="number" inputMode="decimal"
                      value={l.quantity}
                      onChange={(e) => updateLine(idx, "quantity", parseInt(e.target.value) || 0)}
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor={`line-unitPriceHT-${idx}`}>{trUi("ui.p_u_ht")}</Label>
                    <Input
                      id={`line-unitPriceHT-${idx}`}
                      type="number" inputMode="decimal"
                      value={l.unitPriceHT}
                      onChange={(e) => updateLine(idx, "unitPriceHT", parseInt(e.target.value) || 0)}
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>{trUi("ui.total_ht")}</Label>
                    <div className="flex h-11 items-center justify-end rounded-md bg-surface-card px-2 text-sm font-medium">
                      {formatMAD(l.totalHT)}
                    </div>
                  </div>
                  <div className="flex items-end justify-end sm:col-span-1 sm:justify-center">
                    {lines.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" aria-label={`Supprimer la ligne ${idx + 1}`} className="text-danger hover:bg-danger-soft" onClick={() => removeLine(idx)}>
                        <AppIcon name="delete" size="sm" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Aperçu totaux — div au rendu Card (meme piege que le detail :
              [data-slot="card"] ecrase bg-surface-secondary). */}
          <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-secondary shadow-hairline dark:border-line dark:shadow-none">
            <CardContent className="p-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{trUi("ui.sous_total_ht")}</span>
                <span className="font-medium">{formatMAD(subtotalHT)}</span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <AppIcon name="tax" size="sm" /> {trUi("ui.tva_20")}
                </span>
                <span className="font-medium">{formatMAD(tvaAmount)}</span>
              </div>
              <div className="pt-1.5 flex justify-between">
                <span className="font-semibold">{trUi("ui.total_ttc")}</span>
                <span className="text-lg font-bold">{formatMAD(totalTTC)}</span>
              </div>
            </CardContent>
          </div>

          {/* Paiement */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="paymentStatus">{trUi("ui.statut_paiement")}</Label>
              <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                <SelectTrigger id="paymentStatus"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(PAYMENT_STATUS).map((k) => (
                    <SelectItem key={k} value={k}>{trUi(`payment.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentMethod">{trUi("ui.methode")}</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger id="paymentMethod"><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {Object.keys(PAYMENT_METHOD).map((k) => (
                    <SelectItem key={k} value={k}>{trUi(`payment_method.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">{trUi("ui.notes")}</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={trUi("ui.notes_internes_4f1eac")} />
          </div>

          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} className="gap-1.5">
              {saving ? trUi("invoice.creating") : trUi("invoice.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
