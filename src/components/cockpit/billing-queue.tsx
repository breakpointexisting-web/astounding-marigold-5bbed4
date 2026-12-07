"use client";

import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { demoBillingQueue } from "@/lib/cockpit/demo-billing";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { CockpitSignature } from "./operations-instruments";

type Row = { id: string; reference: string; balance: number };
type Reservation = { id: string; reference: string; totalTTC: number; paidAmount: number; status: string; paymentStatus: string };

export function BillingQueue({ lang, demo, onClose, onOpen }: { lang: Locale; demo: boolean; onClose: (restoreFocus?: boolean) => void; onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<Row[] | null | undefined>(demo ? demoBillingQueue : undefined);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    async function read<T>(url: string): Promise<T> {
      const response = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error();
      return response.json();
    }
    Promise.all([read<Reservation[]>("/api/reservations"), read<{ reservationId?: string; status: string }[]>("/api/invoices")])
      .then(([reservations, invoices]) => {
        const issued = new Set(invoices.filter(invoice => invoice.status !== "cancelled").map(invoice => invoice.reservationId));
        setRows(reservations.filter(reservation => !issued.has(reservation.id) && reservation.status !== "cancelled" && reservation.paymentStatus !== "paid" && reservation.totalTTC > reservation.paidAmount)
          .map(reservation => ({ id: reservation.id, reference: reservation.reference, balance: reservation.totalTTC - reservation.paidAmount })));
      }).catch(() => { if (!controller.signal.aborted) setRows(null); });
    return () => controller.abort();
  }, [demo]);
  const fr = lang === "fr";
  return <Sheet open onOpenChange={open => { if (!open) onClose(); }}>
    <SheetContent side={fr ? "right" : "left"} dir={fr ? "ltr" : "rtl"} className="billing-queue" closeLabel={fr ? "Fermer" : "إغلاق"}>
      <SheetHeader>
        <CockpitSignature />
        <SheetTitle>{fr ? "Dossiers à facturer" : "ملفات للفوترة"}</SheetTitle>
        <SheetDescription>{demo
          ? (fr ? "Aperçu des dossiers non facturés." : "معاينة الملفات غير المفوترة.")
          : (fr ? "Ouvrez une réservation pour préparer sa facturation." : "افتح حجزًا لإعداد فاتورته.")}</SheetDescription>
      </SheetHeader>
      {rows === undefined ? <div className="billing-loading" role="status">
        <span className="sr-only">{fr ? "Chargement des dossiers" : "جار تحميل الملفات"}</span>
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-14 w-full" />)}
      </div> : rows === null ? <p className="billing-empty" role="status">{fr ? "Dossiers indisponibles." : "الملفات غير متاحة."}</p>
        : rows.length === 0 ? <p className="billing-empty" role="status">{fr ? "Aucun dossier à facturer." : "لا توجد ملفات للفوترة."}</p>
          : <><p className="billing-total"><span>{fr ? `${rows.length} dossiers` : `${rows.length} ملفات`}</span><bdi>{formatMAD(rows.reduce((sum, row) => sum + row.balance, 0))}</bdi></p>
            <ul className="billing-list">{rows.map(row => <li key={row.id}>
              {demo ? <bdi>{row.reference}</bdi> : <button type="button" onClick={() => { onClose(false); onOpen(row.id); }}>
                <bdi>{row.reference}</bdi><span>{fr ? "Ouvrir" : "فتح"}</span>
              </button>}
              <bdi className="billing-amount">{formatMAD(row.balance)}</bdi>
            </li>)}</ul></>}
    </SheetContent>
  </Sheet>;
}
