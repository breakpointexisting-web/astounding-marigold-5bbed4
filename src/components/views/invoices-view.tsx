"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  FileText,
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  Download,
  ChevronRight,
  Wallet,
  Percent,
  TrendingUp,
  Clock,
  CheckCircle2,
  Calendar,
  User,
  Car,
  Banknote,
  FileSpreadsheet,
  Receipt,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatNumber, formatDate, daysBetween } from "@/lib/format";
import { PAYMENT_STATUS, PAYMENT_METHOD } from "@/lib/constants";
import { toast } from "@/lib/sonner-util";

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
  issued: { label: "Émise", color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  paid: { label: "Payée", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  cancelled: { label: "Annulée", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300" },
} as const;

const DEPOSIT_STATUS = {
  pending: { label: "En attente", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  returned: { label: "Restituée", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  withheld: { label: "Conservée", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300" },
} as const;

export function InvoicesView() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [showForm, setShowForm] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (paymentFilter !== "all") params.set("paymentStatus", paymentFilter);

    try {
      const res = await fetch(`/api/invoices?${params.toString()}`);
      if (res.ok) {
        let data: Invoice[] = await res.json();
        if (search) {
          const s = search.toLowerCase();
          data = data.filter(i =>
            i.number.toLowerCase().includes(s) ||
            i.clientName.toLowerCase().includes(s) ||
            i.clientCompany?.toLowerCase().includes(s) ||
            i.clientCin?.toLowerCase().includes(s) ||
            i.vehicleLabel?.toLowerCase().includes(s)
          );
        }
        setInvoices(data);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, paymentFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleCancel = async (inv: Invoice) => {
    if (!confirm(`Annuler la facture ${inv.number} ?`)) return;
    const res = await fetch(`/api/invoices/${inv.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Facture annulée");
      setSelected(null);
      loadData();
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
      toast.success("Facture marquée comme payée");
      const updated = await res.json();
      setSelected(updated);
      loadData();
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

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Factures</h1>
          <p className="text-sm text-muted-foreground">
            {invoices.length} facture(s) · Numérotation séquentielle FACT-2026-XXXX · TVA 20% Maroc
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExport} className="gap-2">
            <FileSpreadsheet className="h-4 w-4" /> Export CSV
          </Button>
          <Button onClick={() => setShowForm(true)} className="gap-2 bg-gradient-primary shadow-md shadow-primary/25">
            <Plus className="h-4 w-4" /> Nouvelle facture
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        <StatCard label="Total HT" value={formatMAD(stats.totalHT)} icon={Wallet} color="text-slate-700 dark:text-slate-300" bg="bg-slate-100 dark:bg-slate-800/50" />
        <StatCard label="TVA collectée" value={formatMAD(stats.totalTVA)} icon={Percent} color="text-amber-600 dark:text-amber-400" bg="bg-amber-100 dark:bg-amber-950/50" />
        <StatCard label="Total TTC" value={formatMAD(stats.totalTTC)} icon={Banknote} color="text-emerald-600 dark:text-emerald-400" bg="bg-emerald-100 dark:bg-emerald-950/50" />
        <StatCard label="Impayées" value={String(stats.unpaid)} icon={Clock} color="text-red-600 dark:text-red-400" bg="bg-red-100 dark:bg-red-950/50" />
      </div>

      {/* Filtres */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher (numéro, client, véhicule)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous statuts</SelectItem>
              {Object.entries(INVOICE_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Paiement" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous paiements</SelectItem>
              {Object.entries(PAYMENT_STATUS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Liste */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <Card className="p-12 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium">Aucune facture</p>
          <p className="mt-1 text-xs text-muted-foreground">Créez une nouvelle facture pour commencer</p>
        </Card>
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
          onMarkPaid={() => handleMarkPaid(selected)}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color, bg }: { label: string; value: string; icon: typeof Wallet; color: string; bg: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 truncate text-lg font-bold">{value}</p>
        </div>
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", bg)}>
          <Icon className={cn("h-4 w-4", color)} />
        </div>
      </div>
    </Card>
  );
}

function InvoiceRow({ invoice: i, onClick }: { invoice: Invoice; onClick: () => void }) {
  const status = INVOICE_STATUS[i.status as keyof typeof INVOICE_STATUS];
  const payStatus = PAYMENT_STATUS[i.paymentStatus as keyof typeof PAYMENT_STATUS];
  return (
    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="cursor-pointer transition-all hover:shadow-md hover:shadow-primary/5 hover:border-primary/30" onClick={onClick}>
        <CardContent className="flex items-center gap-4 p-4">
          {/* Icon */}
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gradient-primary-soft dark:bg-accent/40">
            <FileText className="h-5 w-5 text-primary" />
          </div>

          {/* Infos */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-semibold">{i.number}</span>
              {status && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", status.color)}>{status.label}</span>}
              {payStatus && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", payStatus.color)}>{payStatus.label}</span>}
            </div>
            <p className="mt-0.5 truncate text-sm">
              <span className="font-medium">{i.clientCompany || i.clientName}</span>
              {i.vehicleLabel && <span className="text-muted-foreground"> · {i.vehicleLabel}</span>}
            </p>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
              <Calendar className="h-3 w-3" />
              {formatDate(i.issueDate)}
              {i.dueDate && (<><span>·</span><span>Échéance {formatDate(i.dueDate)}</span></>)}
            </p>
          </div>

          {/* Montant */}
          <div className="hidden shrink-0 text-right sm:block">
            <p className="text-lg font-bold text-primary">{formatMAD(i.totalTTC)}</p>
            <p className="text-[11px] text-muted-foreground">HT {formatMAD(i.subtotalHT)} + TVA {formatMAD(i.tvaAmount)}</p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </CardContent>
      </Card>
    </motion.div>
  );
}

function InvoiceDetailDialog({
  invoice: i,
  onClose,
  onCancel,
  onMarkPaid,
}: {
  invoice: Invoice;
  onClose: () => void;
  onCancel: () => void;
  onMarkPaid: () => void;
}) {
  const lines = JSON.parse(i.lines) as Array<{ designation: string; quantity: number; unitPriceHT: number; totalHT: number }>;
  const status = INVOICE_STATUS[i.status as keyof typeof INVOICE_STATUS];
  const payStatus = PAYMENT_STATUS[i.paymentStatus as keyof typeof PAYMENT_STATUS];
  const depositStatus = DEPOSIT_STATUS[i.depositStatus as keyof typeof DEPOSIT_STATUS];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex items-start justify-between">
            <div>
              <DialogTitle className="font-mono text-xl">{i.number}</DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-2 mt-1">
                {status && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", status.color)}>{status.label}</span>}
                {payStatus && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", payStatus.color)}> Paiement {payStatus.label}</span>}
                <span>· Émise le {formatDate(i.issueDate)}</span>
                {i.dueDate && <span>· Échéance {formatDate(i.dueDate)}</span>}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Client */}
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <User className="h-3.5 w-3.5" /> Client facturé
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div>
              <p className="text-sm font-medium">{i.clientName}</p>
              {i.clientCompany && <p className="text-xs text-muted-foreground">{i.clientCompany}</p>}
              {i.clientCin && <p className="text-xs text-muted-foreground">CIN : {i.clientCin}</p>}
            </div>
            <div className="text-right">
              {i.clientPhone && <p className="text-xs">{i.clientPhone}</p>}
              {i.clientEmail && <p className="text-xs text-muted-foreground">{i.clientEmail}</p>}
              {(i.clientAddress || i.clientCity) && (
                <p className="text-xs text-muted-foreground">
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
              <Card className="p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Car className="h-3.5 w-3.5" /> Véhicule
                </div>
                <p className="mt-2 text-sm font-medium">{i.vehicleLabel}</p>
              </Card>
            )}
            {i.startDate && (
              <Card className="p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" /> Période
                </div>
                <p className="mt-2 text-sm font-medium">
                  {formatDate(i.startDate)} → {formatDate(i.endDate)}
                </p>
                {i.days && <p className="text-xs text-muted-foreground">{i.days} jour(s)</p>}
              </Card>
            )}
          </div>
        )}

        {/* Lignes */}
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-12 gap-2 bg-muted/50 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <div className="col-span-6">Désignation</div>
            <div className="col-span-1 text-center">Qté</div>
            <div className="col-span-2 text-right">P.U. HT</div>
            <div className="col-span-3 text-right">Total HT</div>
          </div>
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 border-t border-border/60 px-4 py-2.5 text-xs">
              <div className="col-span-6 text-sm">{l.designation}</div>
              <div className="col-span-1 text-center text-muted-foreground">{l.quantity}</div>
              <div className="col-span-2 text-right">{formatMAD(l.unitPriceHT)}</div>
              <div className="col-span-3 text-right font-medium">{formatMAD(l.totalHT)}</div>
            </div>
          ))}
        </Card>

        {/* Totaux */}
        <Card className="bg-gradient-primary-soft dark:bg-accent/30">
          <CardContent className="space-y-2 p-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Sous-total HT</span>
              <span className="font-medium">{formatMAD(i.subtotalHT)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="flex items-center gap-1 text-muted-foreground">
                <Percent className="h-3 w-3" /> TVA ({(i.tvaRate * 100).toFixed(0)}%)
              </span>
              <span className="font-medium">{formatMAD(i.tvaAmount)}</span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between">
              <span className="font-semibold">Total TTC</span>
              <span className="text-xl font-bold text-primary">{formatMAD(i.totalTTC)}</span>
            </div>
            {i.depositAmount > 0 && (
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Caution ({depositStatus?.label})</span>
                <span>{formatMAD(i.depositAmount)}</span>
              </div>
            )}
            {i.paidAmount > 0 && i.paymentStatus !== "paid" && (
              <div className="flex justify-between text-xs text-amber-600 dark:text-amber-400">
                <span>Reste à payer</span>
                <span className="font-medium">{formatMAD(i.totalTTC - i.paidAmount)}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className="gap-1.5 bg-gradient-primary"
            onClick={() => window.open(`/api/invoices/${i.id}/pdf`, "_blank")}
          >
            <Download className="h-3.5 w-3.5" /> Facture PDF
          </Button>
          {i.paidAmount > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400"
              onClick={() => window.open(`/api/invoices/${i.id}/receipt`, "_blank")}
            >
              <Receipt className="h-3.5 w-3.5" /> Quittance
            </Button>
          )}
          {i.paymentStatus !== "paid" && i.status !== "cancelled" && (
            <Button size="sm" className="gap-1.5 bg-emerald-600 hover:bg-emerald-700" onClick={onMarkPaid}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Marquer payée
            </Button>
          )}
          {i.status !== "cancelled" && (
            <Button size="sm" variant="outline" className="gap-1.5 text-red-600 hover:bg-red-50" onClick={onCancel}>
              <X className="h-3.5 w-3.5" /> Annuler facture
            </Button>
          )}
        </div>

        <DialogFooter>
          <Button size="sm" onClick={onClose}>Fermer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceFormDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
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
      toast.error("Veuillez saisir le nom du client");
      return;
    }
    if (lines.length === 0 || lines.every(l => !l.designation.trim())) {
      toast.error("Veuillez ajouter au moins une ligne");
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
        toast.success("Facture créée");
        onSaved();
      } else {
        const err = await res.json();
        toast.error(err.error || "Erreur");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" /> Nouvelle facture
          </DialogTitle>
          <DialogDescription>
            Numérotation automatique FACT-2026-XXXX · TVA 20% appliquée automatiquement
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Client */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="clientName">Client / Raison sociale *</Label>
              <Input id="clientName" required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Sophie Dubois ou TechMaroc SARL" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clientCin">CIN / Passeport</Label>
              <Input id="clientCin" value={clientCin} onChange={(e) => setClientCin(e.target.value)} placeholder="EE123456" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clientPhone">Téléphone</Label>
              <Input id="clientPhone" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="+212 6XX-XXXXXX" />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label htmlFor="vehicleLabel">Véhicule (optionnel)</Label>
              <Input id="vehicleLabel" value={vehicleLabel} onChange={(e) => setVehicleLabel(e.target.value)} placeholder="Mercedes Classe C · 24680-L-8" />
            </div>
          </div>

          {/* Lignes */}
          <div className="rounded-lg border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Lignes de facturation</h3>
              <Button type="button" size="sm" variant="outline" className="gap-1.5 text-xs" onClick={addLine}>
                <Plus className="h-3.5 w-3.5" /> Ajouter ligne
              </Button>
            </div>
            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-5 space-y-1">
                    <Label className="text-[10px] uppercase">Désignation</Label>
                    <Input
                      value={l.designation}
                      onChange={(e) => updateLine(idx, "designation", e.target.value)}
                      placeholder="Location Mercedes 7 jours..."
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-[10px] uppercase">Qté</Label>
                    <Input
                      type="number"
                      value={l.quantity}
                      onChange={(e) => updateLine(idx, "quantity", parseInt(e.target.value) || 0)}
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-[10px] uppercase">P.U. HT</Label>
                    <Input
                      type="number"
                      value={l.unitPriceHT}
                      onChange={(e) => updateLine(idx, "unitPriceHT", parseInt(e.target.value) || 0)}
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-[10px] uppercase">Total HT</Label>
                    <div className="flex h-9 items-center justify-end rounded-md border border-input bg-muted/30 px-2 text-sm font-medium">
                      {formatMAD(l.totalHT)}
                    </div>
                  </div>
                  <div className="col-span-1 flex justify-center">
                    {lines.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-red-600" onClick={() => removeLine(idx)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Aperçu totaux */}
          <Card className="bg-gradient-primary-soft dark:bg-accent/30">
            <CardContent className="p-4 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sous-total HT</span>
                <span className="font-medium">{formatMAD(subtotalHT)}</span>
              </div>
              <div className="flex justify-between">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Percent className="h-3 w-3" /> TVA 20%
                </span>
                <span className="font-medium">{formatMAD(tvaAmount)}</span>
              </div>
              <div className="border-t border-border pt-1.5 flex justify-between">
                <span className="font-semibold">Total TTC</span>
                <span className="text-lg font-bold text-primary">{formatMAD(totalTTC)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Paiement */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="paymentStatus">Statut paiement</Label>
              <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_STATUS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paymentMethod">Méthode</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PAYMENT_METHOD).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Notes internes..." />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={saving} className="gap-1.5 bg-gradient-primary">
              {saving ? "Création..." : "Créer la facture"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
