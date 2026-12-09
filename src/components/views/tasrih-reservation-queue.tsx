"use client";

import { useEffect, useState } from "react";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { reservationWorkflow, needsDepartureReminder, type DeclarationState, type WorkflowState } from "@/lib/tasrih/reservation-workflow";
import { ATTENTION_IGNORED_RESERVATION_STATUSES, PRE_DECLARATION_STATUS_LABELS, PRE_DECLARATION_STATUS_LABELS_AR, isPreDeclarationStatus } from "@/lib/tasrih/pre-declaration";

type Reservation = {
  id: string; reference: string; status: string; startDate: string; endDate: string;
  client: { firstName: string; lastName: string; companyName?: string | null };
  vehicle: { plate: string };
};
type Declaration = DeclarationState & { reservation?: { id: string } };

export function TasrihReservationQueue({ ar, windowHours, revision, onOpen, readiness }: {
  ar: boolean; windowHours: number; revision: number; onOpen: (id: string) => void;
  readiness: Record<string, "incomplete" | "ready" | undefined>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ revision: number; attempt: number; rows?: Reservation[]; declarations?: Map<string, DeclarationState[]> }>();
  useEffect(() => {
    const controller = new AbortController();
    const get = async (url: string) => {
      const res = await fetch(url, { credentials: "include", signal: controller.signal });
      if (!res.ok) throw new Error();
      return res.json();
    };
    void (async () => {
      try {
        const [rows, first] = await Promise.all([get("/api/reservations?sort=start_asc"), get("/api/tasrih/pre-declarations?pageSize=50")]);
        const declarations = new Map<string, DeclarationState[]>();
        const add = (items: Declaration[]) => {
          for (const d of items) {
            if (!d.reservation?.id) continue;
            const id = d.reservation.id;
            const states = declarations.get(id) ?? [];
            states.push({ status: d.status, createdAt: d.createdAt, periodNeedsUpdate: d.periodNeedsUpdate });
            declarations.set(id, states);
          }
        };
        add(first.items);
        for (let page = 2; (page - 1) * first.pageSize < first.total; page++) {
          add((await get(`/api/tasrih/pre-declarations?pageSize=50&page=${page}`)).items);
        }
        if (!controller.signal.aborted) setResult({ revision, attempt, rows, declarations });
      } catch {
        if (!controller.signal.aborted) setResult({ revision, attempt });
      }
    })();
    return () => controller.abort();
  }, [revision, attempt]);

  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const loading = result?.revision !== revision || result?.attempt !== attempt;
  const now = Date.now();
  const groups: Record<WorkflowState | "incomplete" | "ready", string> = {
    todo: tx("À préparer", "للإعداد"),
    incomplete: tx("Dossiers à compléter", "ملفات تحتاج إلى إكمال"),
    ready: tx("Téléphone et justificatif vérifiés", "تم التحقق من الهاتف والوثيقة الإثباتية"),
    review: tx("À vérifier sur NARSA", "للتحقق على البوابة"),
    declared: tx("Déclarées · Active", "تصاريح نشطة"),
    closed: tx("Terminées ou sans suite", "منتهية أو دون متابعة"),
  };
  const rows = loading ? [] : (result.rows ?? []).filter(r => Date.parse(r.endDate) >= now);
  return (
    <section className="tasrih-queue space-y-3 rounded-xl border border-border bg-surface-card p-3 sm:p-4" aria-labelledby="tasrih-queue-title">
      <h3 id="tasrih-queue-title" className="flex items-center gap-2 font-semibold"><AppIcon name="attention" size="sm" />{tx("À déclarer · suivi des réservations", "التصريح · متابعة الحجوزات")}</h3>
      <p className="text-sm text-muted-foreground">{tx("Départs à venir et locations en cours. La complétude se vérifie dans chaque fiche.", "المغادرات القادمة والإيجارات الجارية. تحقق من اكتمال الملف في بطاقة كل حجز.")}</p>
      {loading ? <p role="status">{tx("Chargement des réservations…", "جارٍ تحميل الحجوزات…")}</p> : !result.rows ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">{tx("Suivi indisponible.", "المتابعة غير متاحة.")}<Button variant="outline" onClick={() => setAttempt(n => n + 1)}>{tx("Réessayer", "إعادة المحاولة")}</Button></div>
      ) : !rows.length ? <p>{tx("Aucun départ à venir ni location en cours.", "لا توجد مغادرات قادمة أو إيجارات جارية.")}</p> :
        Object.entries(groups).map(([key, label]) => {
          const group = rows.filter(r => {
            const state = reservationWorkflow(r.status, result.declarations?.get(r.id) ?? []);
            return (state === "todo" ? readiness[r.id] ?? state : state) === key;
          })
            .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate));
          if (!group.length) return null;
          return <section key={key} className="tasrih-queue-group space-y-2" data-group={key}>
            <h4 className="font-semibold">{label} <span className="text-muted-foreground">({group.length})</span></h4>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {group.map(r => {
                const states = result.declarations?.get(r.id) ?? [];
                const candidates = key === "declared" ? states.filter(d => d.status === "ACTIVE" && !d.periodNeedsUpdate) : states;
                const latest = candidates.reduce<DeclarationState | undefined>((value, d) => !value || d.createdAt > value.createdAt ? d : value, undefined);
                const urgency = needsDepartureReminder(r.status, states) && Date.parse(r.startDate) <= now + windowHours * 3600000;
                const closed = (ATTENTION_IGNORED_RESERVATION_STATUSES as readonly string[]).includes(r.status);
                return <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="break-words font-semibold">{r.client.companyName || `${r.client.firstName} ${r.client.lastName}`}</p>
                    <p><bdi>{r.reference}</bdi> · <bdi>{r.vehicle.plate}</bdi> · <bdi>{formatDateTime(r.startDate)}</bdi></p>
                    {latest && isPreDeclarationStatus(latest.status) && <p>{(ar ? PRE_DECLARATION_STATUS_LABELS_AR : PRE_DECLARATION_STATUS_LABELS)[latest.status]}{latest.periodNeedsUpdate ? tx(" · Période modifiée", " · تغيرت الفترة") : ""}</p>}
                    {closed && <p>{r.status === "cancelled" ? tx("Réservation annulée", "الحجز ملغى") : r.status === "no_show" ? tx("Client absent", "العميل لم يحضر") : tx("Réservation terminée", "الحجز منتهٍ")}</p>}
                    {urgency && <p className="inline-flex items-center gap-1 font-semibold"><AppIcon name="warning" tone="warning" size="sm" />{Date.parse(r.startDate) <= now ? tx("Départ passé · à vérifier", "مر وقت المغادرة · تحقق") : tx("Départ proche · à vérifier", "المغادرة قريبة · تحقق")}</p>}
                  </div>
                  <Button variant="outline" className="min-h-11" aria-label={`${tx("Ouvrir le dossier", "فتح الملف")} ${r.reference}`} onClick={() => onOpen(r.id)}>{tx("Ouvrir le dossier", "فتح الملف")}</Button>
                </li>;
              })}
            </ul>
          </section>;
        })}
    </section>
  );
}
