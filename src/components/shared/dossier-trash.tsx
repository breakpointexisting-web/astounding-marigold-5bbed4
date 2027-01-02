"use client";

import { useEffect, useState } from "react";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { TrashModule, TrashedDossier } from "@/lib/dossier-trash";
import { localizeApiError, useI18n } from "@/lib/i18n";
import { emitCountersRefresh } from "@/lib/refresh-bus";
import { toast } from "@/lib/sonner-util";

const confirmation = {
  invoices: {
    fr: "La facture sera déplacée dans la corbeille. Son numéro, ses paiements et sa trace dans la comptabilité sont conservés.",
    ar: "ستنقل الفاتورة إلى سلة المحذوفات. سيبقى رقمها ومدفوعاتها وسجلها المحاسبي محفوظًا.",
  },
  infractions: {
    fr: "L’infraction sera déplacée dans la corbeille. Ses pièces, paiements et déclarations restent enregistrés.",
    ar: "ستنقل المخالفة إلى سلة المحذوفات. ستبقى مرفقاتها ومدفوعاتها وتصاريحها محفوظة.",
  },
  sinistres: {
    fr: "Le sinistre sera déplacé dans la corbeille. Les pièces et l’historique restent disponibles. Une immobilisation du véhicule en cours reste active.",
    ar: "سينقل ملف الحادث إلى سلة المحذوفات. ستبقى المرفقات والسجل محفوظين. ولن ينتهي توقيف المركبة الجاري.",
  },
};

async function moveDossier(module: TrashModule, id: string, action: "trash" | "restore", lang: "fr" | "ar") {
  const response = await fetch(`/api/record-trash/${module}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(localizeApiError(body?.error, lang) || (lang === "ar" ? "تعذّر تنفيذ الإجراء." : "Impossible de terminer l’action."));
  }
}

export function TrashDossierButton({ module, id, onMoved }: {
  module: TrashModule; id: string; onMoved: () => void;
}) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await moveDossier(module, id, "trash", lang);
      toast.success(lang === "ar" ? "نُقل الملف إلى سلة المحذوفات." : "Dossier déplacé dans la corbeille.");
      setOpen(false);
      onMoved();
      emitCountersRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("message.erreur_lors_de_la_suppression"));
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
    <AlertDialogTrigger asChild>
      <Button type="button" size="sm" variant="destructive-outline"><AppIcon name="delete" size="sm" /> {t("common.delete")}</Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{lang === "ar" ? "حذف هذا الملف؟" : "Supprimer ce dossier ?"}</AlertDialogTitle>
        <AlertDialogDescription>{confirmation[module][lang]}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
        <Button type="button" variant="destructive" onClick={remove} disabled={busy}>
          {lang === "ar" ? "نقل إلى سلة المحذوفات" : "Mettre à la corbeille"}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

export function DossierTrash({ module, onRestored }: { module: TrashModule; onRestored: () => void }) {
  const { lang, t } = useI18n();
  const fr = lang === "fr";
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ items: TrashedDossier[]; hasMore: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);

  function showPage(next: number) {
    setResult(null);
    setError(false);
    setPage(next);
    setRevision(value => value + 1);
  }

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`/api/record-trash/${module}?page=${page}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setResult(data);
      }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [open, module, page, revision]);

  async function restore(id: string) {
    setRestoring(id);
    try {
      await moveDossier(module, id, "restore", lang);
      toast.success(fr ? "Dossier restauré." : "تمت استعادة الملف.");
      showPage(result?.items.length === 1 && page > 1 ? page - 1 : page);
      onRestored();
      emitCountersRefresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : (fr ? "Restauration impossible." : "تعذّرت الاستعادة."));
    } finally {
      setRestoring(null);
    }
  }

  const title = fr ? "Corbeille" : "سلة المحذوفات";
  return <Dialog open={open} onOpenChange={value => {
    if (restoring) return;
    if (value) showPage(1);
    setOpen(value);
  }}>
    <DialogTrigger asChild><Button type="button" variant="outline"><AppIcon name="delete" size="sm" /> {title}</Button></DialogTrigger>
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{fr ? "Restaurez un dossier pour le remettre dans le registre." : "استعد ملفًا لإعادته إلى السجل."}</DialogDescription>
      </DialogHeader>
      {error ? <div role="alert" className="flex flex-wrap items-center gap-2">
        <p>{fr ? "La corbeille est indisponible." : "سلة المحذوفات غير متاحة."}</p>
        <Button type="button" variant="outline" onClick={() => showPage(page)}>{fr ? "Réessayer" : "إعادة المحاولة"}</Button>
      </div> : result ? <>
        {result.items.length ? <ul className="max-h-[45dvh] divide-y overflow-y-auto">
          {result.items.map(item => <li className="flex items-center justify-between gap-3 py-2" key={item.id}>
            <div className="min-w-0 break-words">
              <bdi className="font-medium">{item.reference}</bdi>
              <p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { dateStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date(item.deletedAt))}</p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={restoring !== null} onClick={() => restore(item.id)}>
              {fr ? "Restaurer" : "استعادة"}
            </Button>
          </li>)}
        </ul> : <p>{fr ? "Aucun dossier dans la corbeille." : "لا ملفات في سلة المحذوفات."}</p>}
        {(page > 1 || result.hasMore) && <div className="flex justify-between gap-2">
          <Button variant="outline" type="button" disabled={page === 1 || restoring !== null} onClick={() => showPage(page - 1)}>{fr ? "Précédent" : "السابق"}</Button>
          <Button variant="outline" type="button" disabled={!result.hasMore || restoring !== null} onClick={() => showPage(page + 1)}>{fr ? "Suivant" : "التالي"}</Button>
        </div>}
      </> : <p role="status">{fr ? "Chargement…" : "جارٍ التحميل…"}</p>}
    </DialogContent>
  </Dialog>;
}
