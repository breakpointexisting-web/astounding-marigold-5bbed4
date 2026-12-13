"use client";

import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import { demoBillingQueue } from "@/lib/cockpit/demo-billing";
import type { Locale } from "@/lib/cockpit/dashboard-types";
import { CockpitSignature } from "./operations-instruments";

type Row = { id: string; reference: string; balance: number };
type Page = { rows: Row[]; amount: number; count: number };

export function BillingQueue({ lang, demo, onClose, onOpen }: { lang: Locale; demo: boolean; onClose: (restoreFocus?: boolean) => void; onOpen: (id: string) => void }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<Page | null | undefined>(demo ? {
    rows: demoBillingQueue, count: demoBillingQueue.length,
    amount: demoBillingQueue.reduce((total,row) => total + row.balance, 0),
  } : undefined);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    fetch(`/api/dashboard/cockpit/billing?page=${page}`, { cache: "no-store", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<Page>;
      })
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setResult(null); });
    return () => controller.abort();
  }, [demo, page]);
  const changePage = (next: number) => { setResult(undefined); setPage(next); };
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
      {result === undefined ? <div className="billing-loading" role="status">
        <span className="sr-only">{fr ? "Chargement des dossiers" : "جار تحميل الملفات"}</span>
        {[0, 1, 2].map(i => <Skeleton key={i} className="h-14 w-full" />)}
      </div> : result === null ? <p className="billing-empty" role="status">{fr ? "Dossiers indisponibles." : "الملفات غير متاحة."}</p>
        : result.count === 0 ? <p className="billing-empty" role="status">{fr ? "Aucun dossier à facturer." : "لا توجد ملفات للفوترة."}</p>
          : <><p className="billing-total"><span>{fr ? `${result.count} dossiers` : `${result.count} ملفات`}</span><bdi>{formatMAD(result.amount)}</bdi></p>
            <ul className="billing-list">{result.rows.map(row => <li key={row.id}>
              {demo ? <bdi>{row.reference}</bdi> : <button type="button" onClick={() => { onClose(false); onOpen(row.id); }}>
                <bdi>{row.reference}</bdi><span>{fr ? "Ouvrir" : "فتح"}</span>
              </button>}
              <bdi className="billing-amount">{formatMAD(row.balance)}</bdi>
            </li>)}</ul>
            {!demo && result.count > 25 && <nav className="mt-3 flex justify-between px-4" aria-label={fr ? "Pages des dossiers" : "صفحات الملفات"}>
              <button type="button" disabled={page === 0} onClick={() => changePage(page - 1)}>{fr ? "Précédent" : "السابق"}</button>
              <button type="button" disabled={(page + 1) * 25 >= result.count} onClick={() => changePage(page + 1)}>{fr ? "Suivant" : "التالي"}</button>
            </nav>}</>}
    </SheetContent>
  </Sheet>;
}
