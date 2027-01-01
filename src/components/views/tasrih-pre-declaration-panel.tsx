"use client";

import { DeleteDraftButton } from "@/components/shared/delete-draft-button";


/** Prépare la saisie manuelle sur le portail et le PDF justificatif.
 * Les modifications des champs de préparation restent locales au navigateur ;
 * le suivi de statut demeure une action explicite et non synchronisée.
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDate, toUpperNoAccents } from "@/lib/format";
import { toMoroccanNationalPhone } from "@/lib/phone";
import { toast } from "@/lib/sonner-util";
import { localizeApiError, useI18n } from "@/lib/i18n";
import { needsDepartureReminder } from "@/lib/tasrih/reservation-workflow";
import { TasrihDocumentsSection } from "@/components/views/tasrih-documents-section";
import { TasrihPortalFields } from "@/components/views/tasrih-portal-fields";
import { AppIcon } from "@/components/shared/app-icon";
import { StatusBadge } from "@/components/shared/badges";
import { Skeleton } from "@/components/ui/skeleton";
import type { StatusTone } from "@/components/shared/icon-tile";
import {
  PERIOD_UPDATE_NOTICE,
  PERIOD_UPDATE_NOTICE_AR,
  PRE_DECLARATION_STATUS_LABELS,
  PRE_DECLARATION_STATUS_LABELS_AR,
  PRE_DECLARATION_TRANSITIONS,
  TASRIH_PORTAL_URL,
  TASRIH_UNSYNCED_NOTICE,
  TASRIH_UNSYNCED_NOTICE_AR,
  type PreDeclarationStatus,
} from "@/lib/tasrih/pre-declaration";

interface Props {
  reservationId: string;
  onReadiness?: (id: string, value: "incomplete" | "ready" | undefined) => void;
  onDepartureReminder?: (reminder: boolean | null) => void;
}

interface Declaration {
  id: string;
  createdAt: string;
  status: PreDeclarationStatus;
  externalRef: string | null;
  rejectionReason: string | null;
  periodStart: string;
  periodEnd: string;
  periodNeedsUpdate?: boolean;
  history?: { id: string; fromStatus: string | null; toStatus: string; note: string | null; userName: string | null; createdAt: string }[];
}

interface PrefillData {
  reservation: any;
  prefill: Record<string, any>;
  declarations: Declaration[];
  settings: { portalUrl: string; contactEmail: string; attentionWindowHours: number; preDeclarationDocNote?: string | null };
  canCreate: boolean;
  canDeleteDraft?: boolean;
  canEdit: boolean;
  canChangeStatus: boolean;
  hasSignedContract?: boolean;
}

export function TasrihPreDeclarationPanel({ reservationId, onDepartureReminder, onReadiness }: Props) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [data, setData] = useState<PrefillData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refInput, setRefInput] = useState("");
  const [documentsComplete, setDocumentsComplete] = useState<boolean>();
  const validPhone = Boolean(toMoroccanNationalPhone(String(data?.prefill.gsm ?? "")));
  const readiness = documentsComplete === undefined || !data ? undefined : documentsComplete && validPhone ? "ready" : "incomplete";
  useEffect(() => { onReadiness?.(reservationId, readiness); }, [onReadiness, reservationId, readiness]);

  const [pendingStatus, setPendingStatus] = useState<{ declarationId: string; to: PreDeclarationStatus } | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [bundleOpen, setBundleOpen] = useState(false);
  const [generatedDocId, setGeneratedDocId] = useState<string | null>(null);
  const [documentRevision, setDocumentRevision] = useState(0);
  const [canCompress, setCanCompress] = useState(false);
  const [oversizedWarning, setOversizedWarning] = useState(false);
  const [bundleWarning, setBundleWarning] = useState<string | null>(null);
  const [bundleBusy, setBundleBusy] = useState(false);

  const label = (s: PreDeclarationStatus) =>
    ar ? PRE_DECLARATION_STATUS_LABELS_AR[s] : PRE_DECLARATION_STATUS_LABELS[s];

  /** Statut de déclaration → ton du StatusBadge unique (affichage pur). */
  const preDeclarationTone = (s: PreDeclarationStatus): StatusTone =>
    s === "ACTIVE" ? "success" : s === "REJETEE" ? "danger" : s === "A_DECLARER" ? "info" : s === "EN_ATTENTE_TRANSMISSION" ? "warning" : "neutral";

  const fetchPrefill = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch(`/api/tasrih/prefill?reservationId=${reservationId}`, { credentials: "include" });
      if (signal?.cancelled) return;
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (signal?.cancelled) return;
      setData(json);
      onDepartureReminder?.(needsDepartureReminder(json.reservation.status, json.declarations));
      setRefInput(json.declarations?.[0]?.externalRef || "");
    } catch {
      if (!signal?.cancelled) { setData(null); onDepartureReminder?.(null); }
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, [reservationId, onDepartureReminder]);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchPrefill();
  }, [fetchPrefill]);

  useEffect(() => {
    const signal = { cancelled: false };
    void (async () => {
      await Promise.resolve();
      if (signal.cancelled) return;
      setLoading(true);
      await fetchPrefill(signal);
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [fetchPrefill]);

  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل التصريح" : "Chargement de la déclaration"}>
        <Skeleton className="h-16 rounded-xl" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rounded-xl p-4 text-sm text-muted-foreground bg-surface-card">
        {ar ? "التصريح المسبق غير متاح." : "Déclaration préalable indisponible."}
        <Button type="button" variant="outline" className="ms-2" onClick={load}>{ar ? "إعادة المحاولة" : "Réessayer"}</Button>
      </div>
    );
  }

  const p = data.prefill;
  const declaration = data.declarations[0] || null;
  const portalUrl = data.settings?.portalUrl || TASRIH_PORTAL_URL;
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const clientId: string | undefined = data.reservation?.clientId || data.reservation?.client?.id;
  const client = data.reservation?.client || {};
  const portalInitial = {
    periodStart: p.periodStart ? formatDate(p.periodStart) : "",
    periodEnd: p.periodEnd ? formatDate(p.periodEnd) : "",
    plate: String(p.platePortal || p.plate || ""), declaredType: p.declaredType,
    firstName: toUpperNoAccents(String(p.firstName || "")), lastName: toUpperNoAccents(String(p.lastName || "")),
    companyName: p.companyName || "", idType: p.idType || "", idNumber: String(p.idNumber || "").toUpperCase().replace(/\s+/g, ""),
    licenseNumber: client.licenseNumber || "", licenseCountry: client.licenseCountry || "",
    firstNameAr: p.firstNameAr, lastNameAr: p.lastNameAr, addressAr: p.addressAr, cityAr: p.cityAr,
    locality: p.locality, postalCode: p.postalCode, foreignAddress: p.foreignAddress,
    addressFr: p.addressFr || "", city: p.city || "", email: p.email || "",
    gsm: toMoroccanNationalPhone(p.gsm) || p.gsm || "",
  };

  async function create() {
    setBusy(true);
    try {
      const res = await fetch("/api/tasrih/pre-declarations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reservationId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      toast(ar ? "تم إنشاء التصريح المسبق" : "Déclaration préalable créée");
      await load();
    } catch (e: any) {
      toast(localizeApiError(e?.message, lang) || (ar ? "حدث خطأ" : "Erreur"));
    } finally {
      setBusy(false);
    }
  }

  async function saveRef() {
    if (!declaration) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasrih/pre-declarations/${declaration.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ externalRef: refInput }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      toast(ar ? "تم حفظ مرجع البوابة" : "Référence du portail enregistrée");
      await load();
    } catch (e: any) {
      toast(localizeApiError(e?.message, lang) || (ar ? "حدث خطأ" : "Erreur"));
    } finally {
      setBusy(false);
    }
  }

  async function syncPeriod() {
    if (!declaration) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasrih/pre-declarations/${declaration.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ syncPeriodFromReservation: true, refreshSnapshot: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      toast(ar ? "تمت مطابقة الفترة مع الحجز (يجب تحديثها على البوابة)" : "Période alignée sur la réservation (à reporter sur le portail)");
      await load();
    } catch (e: any) {
      toast(localizeApiError(e?.message, lang) || (ar ? "حدث خطأ" : "Erreur"));
    } finally {
      setBusy(false);
    }
  }

  async function generatePreDeclarationBundle(compression: "standard" | "strong" = "standard", force = false) {
    if (!declaration) return;
    setBundleBusy(true); setBundleWarning(null); setCanCompress(false); setOversizedWarning(false);
    try {
      const res = await fetch(`/api/tasrih/pre-declarations/${declaration.id}/bundle`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ contents: { contract: true, identity: true, license: true }, compression, force, cover: false, portalPreparation: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || (json.oversized && !json.document)) {
        setBundleWarning(localizeApiError(json?.error, lang) || (ar ? "تعذر إنشاء الملف." : "Génération impossible."));
        setCanCompress(Boolean(res.ok && json.oversized && compression === "standard"));
        setOversizedWarning(Boolean(res.ok && json.oversized));
        return;
      }
      if (!json.document?.id) throw new Error("Document manquant");
      setGeneratedDocId(json.document.id);
      setDocumentRevision(n => n + 1);
      setBundleOpen(false);
      toast(ar ? "تم إنشاء ملف PDF" : "PDF pour le portail prêt.");
    } catch { setBundleWarning(ar ? "خطأ في الاتصال بالشبكة." : "Erreur réseau."); } finally { setBundleBusy(false); }
  }

  async function openGeneratedPdf() {
    if (!generatedDocId) return;
    try {
      const res = await fetch(`/api/tasrih/documents/${generatedDocId}/view`, { method: "POST", credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error();
      window.open(json.url, "_blank", "noopener,noreferrer");
    } catch { toast(ar ? "تعذر فتح الملف" : "Impossible d’ouvrir le PDF."); }
  }

  async function confirmStatus() {
    if (!pendingStatus) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasrih/pre-declarations/${pendingStatus.declarationId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ to: pendingStatus.to, reason, note }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      toast(`${ar ? "الحالة" : "Statut"} : ${label(pendingStatus.to)}`);
      setPendingStatus(null);
      setReason("");
      setNote("");
      await load();
    } catch (e: any) {
      toast(localizeApiError(e?.message, lang) || (ar ? "حدث خطأ" : "Erreur"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pt-1" dir={ar ? "rtl" : "ltr"}>
      {/* En-tête : titre en casse normale (jamais tronqué par la poignée
          de la feuille mobile, qui reste au-dessus). */}
      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold normal-case leading-snug tracking-normal text-foreground">
          <AppIcon name="attention" tone="info" size="sm" className="shrink-0" />
          {ar ? "التصريح المسبق (Tasrih-Saeq)" : "Déclaration préalable (Tasrih-Saeq)"}
        </h3>
        <StatusBadge tone={declaration ? preDeclarationTone(declaration.status) : "warning"} label={declaration ? label(declaration.status) : tx("À déclarer", "في انتظار التصريح")} className="w-fit" />
      </div>

      <p className="text-sm text-muted-foreground">{ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}. {tx("La saisie et le dépôt du PDF se font sur le portail.", "يتم إدخال البيانات وإيداع ملف PDF على البوابة.")}</p>

      {declaration?.periodNeedsUpdate && (
        <div className="flex flex-col gap-2 rounded-lg bg-warning-bg dark:bg-warning/15 p-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
          <span className="font-medium">{ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE}</span>
          {data.canEdit && (
            <Button size="sm" variant="outline" onClick={syncPeriod} disabled={busy}>
              <AppIcon name="refresh" size="sm" className="me-1.5" />
              {ar ? "تحديث البيانات" : "Mettre à jour les données"}
            </Button>
          )}
        </div>
      )}

      <TasrihPortalFields key={reservationId} mode="preliminary" initial={portalInitial} />

      <section className="space-y-3 border-t border-border pt-4">
        <h3 className="text-base font-semibold">{tx("PDF justificatif pour le portail", "ملف PDF الإثباتي للبوابة")}</h3>
        <p className="text-sm text-muted-foreground">{tx("Un seul PDF : contrat de location signé, pièce d’identité et permis du conducteur. Pour une pièce recto verso, regroupez les deux faces dans son fichier.", "ملف PDF واحد: عقد الكراء الموقع ووثيقة الهوية ورخصة السياقة. اجمع وجهي كل وثيقة في ملفها عند الحاجة.")}</p>
        {!declaration && data.canCreate && <Button type="button" onClick={create} disabled={busy}>{tx("Créer le dossier de préparation", "إنشاء ملف التحضير")}</Button>}
        <TasrihDocumentsSection key={`${reservationId}:${documentRevision}`} scope={{ reservationId, clientId, preDeclarationId: declaration?.id }}
          checklistMode="driverDeclaration" hasContract={Boolean(data.hasSignedContract)} portalPreparation onChecklist={setDocumentsComplete} />
        <div className="flex flex-wrap gap-2">
          {declaration && data.canEdit && <Button type="button" disabled={!documentsComplete} onClick={() => setBundleOpen(true)}>{tx("Générer le PDF", "إنشاء ملف PDF")}</Button>}
          {generatedDocId && <Button type="button" variant="outline" onClick={openGeneratedPdf}>{tx("Télécharger / voir le PDF", "تنزيل / عرض PDF")}</Button>}
          <Button asChild variant="outline"><a href={portalUrl} target="_blank" rel="noopener noreferrer">{tx("Ouvrir le portail", "فتح البوابة")}</a></Button>
        </div>
      </section>

      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer font-semibold">{tx("Suivi local de la déclaration", "المتابعة المحلية للتصريح")}</summary>
      {!declaration && <p className="text-sm">{tx("Créez le suivi local ci-dessus pour enregistrer la confirmation.", "أنشئ المتابعة المحلية أعلاه لتسجيل التأكيد.")}</p>}
      {declaration && (
        <div className="space-y-3 rounded-xl p-3 bg-surface-card">
          {data.canDeleteDraft && declaration.status === "A_DECLARER" && !declaration.externalRef && <DeleteDraftButton
            endpoint={`/api/tasrih/pre-declarations/${declaration.id}`} onDeleted={() => { setGeneratedDocId(null); void load(); }} />}
          {data.canChangeStatus && PRE_DECLARATION_TRANSITIONS[declaration.status].includes("ACTIVE") && (
            <Button type="button" disabled={busy} onClick={() => setPendingStatus({ declarationId: declaration.id, to: "ACTIVE" })}>
              {tx("Confirmer Active après vérification sur NARSA", "تأكيد الحالة النشطة بعد التحقق في البوابة")}
            </Button>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-ref">{ar ? "مرجع البوابة" : "Référence du portail"}</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="tasrih-ref"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
                placeholder={ar ? "المرجع المعروض على البوابة" : "Référence affichée par le portail"}
                disabled={!data.canEdit}
              />
              <Button onClick={saveRef} disabled={busy || !data.canEdit} className="sm:w-auto">
                {ar ? "حفظ" : "Enregistrer"}
              </Button>
            </div>
          </div>

          {data.canChangeStatus && PRE_DECLARATION_TRANSITIONS[declaration.status].length > 0 && (
            <div className="space-y-1.5">
              <Label>{ar ? "تغيير الحالة (يدويًا)" : "Changer le statut (manuel)"}</Label>
              <Select
                value=""
                onValueChange={(v) => setPendingStatus({ declarationId: declaration.id, to: v as PreDeclarationStatus })}
              >
                <SelectTrigger aria-label={ar ? "تغيير الحالة (يدويًا)" : "Changer le statut (manuel)"}>
                  <SelectValue placeholder={ar ? "اختر الحالة" : "Choisir un statut"} />
                </SelectTrigger>
                <SelectContent>
                  {PRE_DECLARATION_TRANSITIONS[declaration.status].map((s) => (
                    <SelectItem key={s} value={s}>{label(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {declaration.rejectionReason && (
            <p className="rounded-lg bg-destructive/10 p-2 text-xs text-destructive">
              {ar ? "سبب الرفض" : "Motif de rejet"} : {declaration.rejectionReason}
            </p>
          )}

          {declaration.history && declaration.history.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{ar ? "سجل الحالات" : "Historique des statuts"}</p>
              <ul className="space-y-1">
                {declaration.history.slice(0, 5).map((h) => (
                  <li key={h.id} className="text-xs text-muted-foreground">
                    {formatDate(h.createdAt)} · {h.fromStatus ? (<><span>{label(h.fromStatus as PreDeclarationStatus)}</span>{" "}<AppIcon name="arrow-right" size="sm" className="inline-block align-[-2px]" />{" "}</>) : ""}
                    {label(h.toStatus as PreDeclarationStatus)}
                    {h.userName ? ` · ${h.userName}` : ""}
                    {h.note ? ` — ${h.note}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      </details>

      <Dialog open={bundleOpen} onOpenChange={setBundleOpen}>
        <DialogContent className="max-w-md w-[95vw]">
          <DialogHeader><DialogTitle>{tx("Générer le PDF pour le portail", "إنشاء ملف PDF للبوابة")}</DialogTitle><DialogDescription>{tx("Les trois pièces sont réunies dans cet ordre : contrat signé, identité, permis.", "تُجمع الوثائق بهذا الترتيب: العقد الموقع، الهوية، رخصة السياقة.")}</DialogDescription></DialogHeader>
          <div className="space-y-3">
            {bundleWarning && <p role="alert" className="rounded-lg bg-warning-bg dark:bg-warning/15 p-3 text-sm text-warning">{bundleWarning}</p>}
            <Button onClick={() => generatePreDeclarationBundle(canCompress ? "strong" : "standard")} disabled={bundleBusy}>{canCompress ? tx("Essayer une compression renforcée", "تجربة ضغط أقوى") : tx("Générer le PDF", "إنشاء PDF")}</Button>
            {oversizedWarning && <Button variant="outline" disabled={bundleBusy} onClick={() => generatePreDeclarationBundle(canCompress ? "standard" : "strong", true)}>{tx("Conserver malgré la taille", "الاحتفاظ رغم الحجم")}</Button>}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingStatus} onOpenChange={(o) => { if (!o) { setPendingStatus(null); setReason(""); setNote(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ar ? "تأكيد تغيير الحالة" : "Confirmer le changement de statut"}
            </AlertDialogTitle>
            {/* Le rappel « non synchronisé » n'est plus répété ici. */}
            <AlertDialogDescription>
              {pendingStatus?.to === "ACTIVE" ? tx("Vérifiez que le portail affiche Active avant de confirmer. La date enregistrée est celle de votre confirmation dans l’application.", "تحقق من ظهور الحالة النشطة على البوابة. التاريخ المسجل هو تاريخ التأكيد في التطبيق.") : pendingStatus ? label(pendingStatus.to) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3">
            {pendingStatus?.to === "REJETEE" && (
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-reason">{ar ? "سبب الرفض (إجباري)" : "Motif de rejet (obligatoire)"}</Label>
                <Textarea id="tasrih-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="tasrih-note">{ar ? "ملاحظة" : "Note"}</Label>
              <Textarea id="tasrih-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{ar ? "إلغاء" : "Annuler"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmStatus(); }}
              disabled={busy || (pendingStatus?.to === "REJETEE" && !reason.trim())}
            >
              {ar ? "تأكيد" : "Confirmer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
