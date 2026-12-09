"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMAD } from "@/lib/format";
import { dateDuJourMaroc } from "@/lib/date-maroc";

type Reservation = { id: string; reference: string; startDate: string; endDate: string; status: string; totalTTC: number; paidAmount: number; client: { firstName: string; lastName: string; companyName: string | null } };
type Expense = { id: string; title: string; amountTTC: number; expenseDate: string };
type Maintenance = { id: string; title: string; status: string; costHT: number | null; scheduledDate: string; completedDate: string | null };
type RentalPayment = { id: string; reference: string; amount: number; occurredAt: string | null };
type CreditPayment = { id: string; amount: number; paidDate: string | null };
type Finance = {
  reservations: Reservation[]; expenses: Expense[]; maintenanceRecords: Maintenance[]; rentalPayments: RentalPayment[];
  credit: { totalAmount: number; monthlyAmount: number; firstDueDate: string; payments: CreditPayment[] } | null;
  creditPosition: { paid: number; remaining: number; due: number; dueDate: string | null } | null;
};
const monthOfDate = (value: string) => value.slice(0, 7);
const monthOfInstant = (value: string) => dateDuJourMaroc(new Date(value)).slice(0, 7);
const displayInstant = (value: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
const displayCivilDate = (value: string) => value.slice(0, 10).split("-").reverse().join("/");

export function VehicleFinance({ vehicleId }: { vehicleId: string }) {
  const [data, setData] = useState<Finance | null>(null);
  const [error, setError] = useState("");
  const [month, setMonth] = useState("");
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState("");
  const [monthly, setMonthly] = useState("");
  const [firstDue, setFirstDue] = useState("");
  const [payment, setPayment] = useState("");
  const [paidDate, setPaidDate] = useState(() => dateDuJourMaroc());
  const [undated, setUndated] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/finance`, { cache: "no-store" });
      if (!res.ok) throw new Error("Impossible de charger le suivi financier.");
      const next: Finance = await res.json();
      setData(next);
      setTotal(next.credit ? String(next.credit.totalAmount) : "");
      setMonthly(next.credit ? String(next.credit.monthlyAmount) : "");
      setFirstDue(next.credit ? next.credit.firstDueDate.slice(0, 10) : "");
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Chargement impossible."); }
  }, [vehicleId]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function mutate(method: string, body?: object, suffix = "") {
    setBusy(true);
    try {
      const response = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/finance${suffix}`, {
        method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Enregistrement impossible.");
      toast.success("Enregistré");
      setPayment("");
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Enregistrement impossible."); }
    finally { setBusy(false); }
  }

  if (error) return <div role="alert" className="space-y-2 text-sm"><p>{error}</p><Button variant="outline" onClick={() => void load()}>Réessayer</Button></div>;
  if (!data) return <p className="text-sm text-ck-muted">Chargement du suivi financier…</p>;

  const reservations = data.reservations.filter(r => !month || monthOfInstant(r.startDate) === month);
  const expenses = data.expenses.filter(e => !month || monthOfDate(e.expenseDate) === month);
  const maintenance = data.maintenanceRecords.filter(m => !month || monthOfInstant(m.completedDate ?? m.scheduledDate) === month);
  const receipts = data.rentalPayments.filter(p => !month || (p.occurredAt && monthOfInstant(p.occurredAt) === month));
  const creditPayments = data.credit?.payments.filter(p => !month || (p.paidDate && monthOfDate(p.paidDate) === month)) ?? [];
  const reserved = reservations.filter(r => !["cancelled", "no_show"].includes(r.status)).reduce((s, r) => s + r.totalTTC, 0);
  const received = receipts.reduce((s, p) => s + p.amount, 0);
  const spent = expenses.reduce((s, e) => s + e.amountTTC, 0);
  const maintenanceCost = maintenance.filter(m => m.status === "completed").reduce((s, m) => s + (m.costHT ?? 0), 0);
  const paidCredit = creditPayments.reduce((s, p) => s + p.amount, 0);
  const unknownReceipts = data.rentalPayments.filter(p => !p.occurredAt).reduce((s, p) => s + p.amount, 0);
  const fields = "space-y-1 text-sm font-medium";
  const box = "rounded-card border border-line p-3.5";

  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-3">
      <label className={fields}>Mois <Input type="month" value={month} onChange={e => setMonth(e.target.value)} /></label>
      {month && <Button type="button" variant="outline" onClick={() => setMonth("")}>Tout l’historique</Button>}
      <p className="text-xs text-ck-muted">{month ? "Données du mois sélectionné" : "Total depuis l’enregistrement"}</p>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[["Réservations TTC", reserved], ["Encaissé", received], ["Dépenses TTC", spent], ["Maintenances terminées HT", maintenanceCost], ["Crédit payé", paidCredit]].map(([label, amount]) => <div className={box} key={label}><p className="text-xs text-ck-muted">{label}</p><p className="mt-1 font-semibold tabular-nums">{formatMAD(amount as number)}</p></div>)}
    </div>
    <p className="text-xs text-ck-muted">Réservations classées par date de départ, dépenses par date, maintenances par date de fin ou prévue. Les coûts de maintenance sont séparés des dépenses pour éviter les doublons.</p>
    {unknownReceipts !== 0 && <p className="rounded-card bg-ck-sunken p-3 text-xs">Encaissements existants sans date : {formatMAD(unknownReceipts)}. Inclus dans le total, sans attribution à un mois.</p>}
    <section className={box}>
      <h3 className="font-semibold">Crédit bancaire</h3>
      {data.creditPosition && <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <p>Payé : <strong>{formatMAD(data.creditPosition.paid)}</strong></p><p>Reste : <strong>{formatMAD(data.creditPosition.remaining)}</strong></p><p>À payer : <strong>{formatMAD(data.creditPosition.due)}</strong></p>
      </div>}
      <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void mutate("PUT", { totalAmount: Number(total), monthlyAmount: Number(monthly), firstDueDate: firstDue }); }}>
        <label className={fields}>Total à rembourser (MAD)<Input type="number" min="1" step="1" required value={total} onChange={e => setTotal(e.target.value)} /></label>
        <label className={fields}>Mensualité (MAD)<Input type="number" min="1" step="1" required value={monthly} onChange={e => setMonthly(e.target.value)} /></label>
        <label className={fields}>Première échéance<Input type="date" required value={firstDue} onChange={e => setFirstDue(e.target.value)} /></label>
        <div className="sm:col-span-3"><Button disabled={busy} type="submit">Enregistrer le crédit</Button></div>
      </form>
      {data.credit && <>
        <form className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void mutate("POST", { amount: Number(payment), paidDate: undated ? null : paidDate }); }}>
          <label className={fields}>Paiement du crédit (MAD)<Input type="number" min="1" step="1" required value={payment} onChange={e => setPayment(e.target.value)} /></label>
          <label className={fields}>Date du paiement<Input type="date" required={!undated} disabled={undated} max={dateDuJourMaroc()} value={paidDate} onChange={e => setPaidDate(e.target.value)} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={undated} onChange={e => setUndated(e.target.checked)} /> Report ancien sans date</label>
          <div className="sm:col-span-3"><Button disabled={busy} type="submit" variant="outline">Ajouter le paiement</Button></div>
        </form>
        <h4 className="mt-4 text-sm font-semibold">Paiements du crédit ({creditPayments.length})</h4>
        <ul className="mt-2 divide-y divide-line text-sm">{creditPayments.map(p => <li className="flex items-center justify-between gap-2 py-2" key={p.id}><span>{p.paidDate ? displayCivilDate(p.paidDate) : "Sans date"} · {formatMAD(p.amount)}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm("Supprimer ce paiement du crédit ?")) void mutate("DELETE", undefined, `?paymentId=${encodeURIComponent(p.id)}`); }}>Supprimer</Button></li>)}</ul>
      </>}
    </section>
    <section className={box}><h3 className="font-semibold">Réservations ({reservations.length})</h3><ul className="mt-2 divide-y divide-line text-sm">{reservations.map(r => <li key={r.id} className="py-2"><strong>{r.reference}</strong> · {r.client.companyName || `${r.client.firstName} ${r.client.lastName}`} · {displayInstant(r.startDate)} – {displayInstant(r.endDate)} · {r.status} · {formatMAD(r.totalTTC)} · encaissé {formatMAD(r.paidAmount)}</li>)}</ul>{!reservations.length && <p className="mt-2 text-sm text-ck-muted">Aucune réservation pour cette période.</p>}</section>
    <section className={box}><h3 className="font-semibold">Encaissements ({receipts.length})</h3><ul className="mt-2 divide-y divide-line text-sm">{receipts.map(p => <li className="py-2" key={p.id}>{p.occurredAt ? displayInstant(p.occurredAt) : "Sans date"} · {p.reference} · {formatMAD(p.amount)}</li>)}</ul>{!receipts.length && <p className="mt-2 text-sm text-ck-muted">Aucun encaissement pour cette période.</p>}</section>
    <section className={box}><h3 className="font-semibold">Dépenses ({expenses.length})</h3><ul className="mt-2 divide-y divide-line text-sm">{expenses.map(e => <li className="py-2" key={e.id}>{displayCivilDate(e.expenseDate)} · {e.title} · {formatMAD(e.amountTTC)} TTC</li>)}</ul>{!expenses.length && <p className="mt-2 text-sm text-ck-muted">Aucune dépense pour cette période.</p>}</section>
    <section className={box}><h3 className="font-semibold">Maintenances ({maintenance.length})</h3><ul className="mt-2 divide-y divide-line text-sm">{maintenance.map(m => <li className="py-2" key={m.id}>{displayInstant(m.completedDate ?? m.scheduledDate)} · {m.title} · {m.status} · {m.costHT == null ? "Coût non renseigné" : `${formatMAD(m.costHT)} HT`}</li>)}</ul>{!maintenance.length && <p className="mt-2 text-sm text-ck-muted">Aucune maintenance pour cette période.</p>}</section>
  </div>;
}
