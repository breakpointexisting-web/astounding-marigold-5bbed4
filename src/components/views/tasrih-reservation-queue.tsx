"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";

type Reservation = {
  id: string; reference: string; startDate: string; endDate: string;
  client: { firstName: string; lastName: string; companyName?: string | null };
  vehicle: { plate: string; brand?: string; model?: string };
};

/** Select an existing reservation to prepare its declaration; no portal submission. */
export function TasrihReservationQueue({ ar, revision, onOpen }: {
  ar: boolean; windowHours: number; revision: number; onOpen: (id: string) => void;
  readiness: Record<string, "incomplete" | "ready" | undefined>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [rows, setRows] = useState<Reservation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(8);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/reservations?sort=start_desc", { credentials: "include", signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error(); return res.json(); })
      .then(data => { if (!controller.signal.aborted) { setRows(data); setFailed(false); } })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision, attempt]);
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const filtered = rows?.filter(r => [r.reference, r.client?.companyName, r.client?.firstName, r.client?.lastName, r.vehicle?.plate, r.vehicle?.brand, r.vehicle?.model].some(s => s?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))) || [];
  return <section className="space-y-3 rounded-xl border border-border bg-surface-card p-4" aria-labelledby="tasrih-queue-title">
    <div><h3 id="tasrih-queue-title" className="font-semibold">{tx("Choisir une réservation", "اختر حجزًا")}</h3>
      <p className="text-sm text-muted-foreground">{tx("Préparez les informations et le PDF à partir du dossier existant.", "حضّر المعلومات وملف PDF انطلاقًا من الحجز.")}</p></div>
    <Input type="search" value={search} onChange={e => { setSearch(e.target.value); setVisible(8); }} aria-label={tx("Rechercher une réservation", "البحث عن حجز")} placeholder={tx("Référence, client, véhicule ou plaque", "المرجع أو العميل أو المركبة أو اللوحة")} />
    {failed ? <div role="alert">{tx("Impossible de charger les réservations.", "تعذر تحميل الحجوزات.")} <Button variant="outline" onClick={() => setAttempt(n => n + 1)}>{tx("Réessayer", "إعادة المحاولة")}</Button></div> : !rows ? <p role="status">{tx("Chargement…", "جارٍ التحميل…")}</p> : filtered.length === 0 ? <p className="text-sm text-muted-foreground">{tx("Aucune réservation trouvée.", "لم يتم العثور على حجز.")}</p> : <>
      <ul className="divide-y divide-border">{filtered.slice(0, visible).map(r => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div className="min-w-0 text-sm"><p className="font-semibold">{r.client?.companyName || [r.client?.firstName, r.client?.lastName].filter(Boolean).join(" ") || "—"}</p><p className="text-muted-foreground"><bdi>{r.reference}</bdi> · <bdi>{r.vehicle?.plate || "—"}</bdi> · <bdi>{formatDate(r.startDate)} – {formatDate(r.endDate)}</bdi></p></div>
        <Button variant="outline" className="min-h-11" aria-label={`${tx("Préparer", "تحضير")} ${r.reference}`} onClick={() => onOpen(r.id)}>{tx("Préparer", "تحضير")}</Button>
      </li>)}</ul>
      {visible < filtered.length && <Button variant="ghost" onClick={() => setVisible(n => n + 8)}>{tx("Afficher plus", "عرض المزيد")}</Button>}
    </>}
  </section>;
}
