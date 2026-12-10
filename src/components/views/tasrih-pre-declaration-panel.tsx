"use client";

import { DetailOverview } from "@/components/shared/detail-overview";

/**
 * Panneau « Déclaration préalable » (Tasrih-Saeq / NARSA) affiché dans le
 * détail d'une réservation.
 *
 * Le portail est 100% MANUEL : ce panneau ne fait que PRÉPARER la saisie.
 * Chaque champ dispose d'un bouton « Copier » (plus un « Tout copier » qui
 * reprend l'ordre du formulaire du portail), un bouton ouvre le portail
 * officiel dans un nouvel onglet, et l'utilisateur recopie ensuite la
 * référence du portail et confirme lui-même le statut.
 * Aucun identifiant de portail, aucun code de validation (envoyé par email
 * par le portail) n'est demandé ni stocké ici.
 *
 * Mises en forme imposées par le portail, appliquées à la COPIE :
 *   - nom et prénom  → MAJUSCULES sans accents ;
 *   - numéro de pièce → MAJUSCULES ;
 *   - GSM            → format national marocain 10 chiffres (06/07…),
 *                      à l'affichage comme à la copie.
 * La base n'est jamais modifiée : un numéro inexploitable est signalé et
 * doit être corrigé dans la fiche client.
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
import { cn } from "@/lib/utils";
import { formatDate, toUpperNoAccents } from "@/lib/format";
import { toMoroccanNationalPhone } from "@/lib/phone";
import { toast } from "@/lib/sonner-util";
import { localizeApiError, useI18n } from "@/lib/i18n";
import { needsDepartureReminder } from "@/lib/tasrih/reservation-workflow";
import { TasrihDocumentsSection } from "@/components/views/tasrih-documents-section";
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
  TASRIH_CONTACT_EMAIL,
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
  canEdit: boolean;
  canChangeStatus: boolean;
}

/**
 * Champ du formulaire du portail.
 * `value` est ce qui s'affiche, `copyValue` ce qui part dans le
 * presse-papiers (mise en forme exigée par le portail).
 */
interface PortalField {
  key: string;
  label: string;
  value: string;
  copyValue: string;
  /** Valeur inexploitable : à corriger dans la fiche client. */
  error?: string;
  /** Lien de correction (fiche client). */
  fixHref?: string;
  fixLabel?: string;
}

function CopyField({
  field,
  copyLabel,
}: {
  field: PortalField;
  copyLabel: string;
}) {
  const { lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const invalid = Boolean(field.error);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(field.copyValue);
      setCopied(true);
      toast(lang === "ar" ? "تم النسخ" : "Copié");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast(lang === "ar" ? "تعذر النسخ" : "Copie impossible");
    }
  };
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg bg-surface-card px-3 py-2",
        invalid ? "bg-destructive/5 dark:bg-destructive/15" : ""
      )}
    >
      <div className="min-w-0 flex-1">
        {/* Libellé en minuscules — plus lisible que des capitales espacées. */}
        <p className="text-ck-meta normal-case tracking-normal text-muted-foreground">{field.label}</p>
        <p
          className={cn(
            "truncate text-sm font-medium text-ink",
            invalid && "text-destructive"
          )}
        >
          {field.value || "—"}
        </p>
        {invalid && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-ck-meta text-destructive">
            <AppIcon name="alert" size="sm" className="shrink-0" />
            <span>{field.error}</span>
            {field.fixHref && (
              <a
                href={field.fixHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2"
              >
                {field.fixLabel}
              </a>
            )}
          </p>
        )}
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="shrink-0"
        onClick={copy}
        disabled={!field.copyValue}
        aria-label={`${copyLabel} — ${field.label}`}
        title={copyLabel}
      >
        {copied ? <AppIcon name="check" tone="success" size="sm" /> : <AppIcon name="copy" size="sm" />}
      </Button>
    </div>
  );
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

  const [rawCopy, setRawCopy] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<{ declarationId: string; to: PreDeclarationStatus } | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [bundleOpen, setBundleOpen] = useState(false);
  const [bundleSelection, setBundleSelection] = useState({ contract: true, identity: false, license: false });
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
  const copyLabel = ar ? "نسخ" : "Copier";
  const active = data.declarations.find(d => d.status === "ACTIVE" && !d.periodNeedsUpdate);
  const confirmedAt = active?.history?.find(h => h.toStatus === "ACTIVE")?.createdAt;
  const tx = (fr: string, arText: string) => ar ? arText : fr;
  const steps = [tx("Réservation", "الحجز"), tx("Dossier client", "ملف العميل"), tx("Saisie sur NARSA", "الإدخال في البوابة"), tx("Confirmation", "التأكيد")];

  // Fiche du client de la réservation (lien de correction des données).
  const clientId: string | undefined = data.reservation?.clientId || data.reservation?.client?.id;
  const clientHref = clientId ? `/?tab=clients&client=${clientId}` : undefined;
  const clientFixLabel = ar ? "فتح بطاقة العميل" : "Ouvrir la fiche client";

  // GSM : format national marocain (06/07…, 10 chiffres) à l'affichage ET à
  // la copie ; « 212… » et « 6… » sont convertis. Aucun écrit en base.
  const gsmNational = toMoroccanNationalPhone(p.gsm);
  const gsmInvalid = !gsmNational;

  // Prénom / nom : la fiche client stocke firstName = prénom, lastName = nom
  // (formulaire Clients). On garde strictement cette correspondance, sans
  // inversion, et on copie en MAJUSCULES sans accents.
  const firstName = String(p.firstName || "");
  const lastName = String(p.lastName || "");

  // Phase 2 — plaque au FORMAT DU PORTAIL « numéro - lettre arabe -
  // préfecture » (plateNumber / plateLetterAr / plateWilaya du véhicule).
  // Repli sur la plaque d'origine si l'un des champs manque (platePortal
  // est calculé par buildSnapshot avec la même règle de repli).
  const platePortal = String(p.platePortal || p.plate || "");

  const plain = (value: unknown) => String(value ?? "");

  // Ordre du formulaire du portail — utilisé par les cartes ET « Tout copier ».
  const fields: PortalField[] = [
    {
      key: "periodStart",
      label: ar ? "بداية الفترة" : "Début de période",
      value: formatDate(p.periodStart),
      copyValue: formatDate(p.periodStart),
    },
    {
      key: "periodEnd",
      label: ar ? "نهاية الفترة" : "Fin de période",
      value: formatDate(p.periodEnd),
      copyValue: formatDate(p.periodEnd),
    },
    {
      key: "plate",
      label: ar ? "رقم اللوحة (تنسيق البوابة)" : "Plaque (format portail)",
      value: platePortal,
      copyValue: platePortal,
    },
    {
      key: "firstName",
      label: ar ? "الاسم" : "Prénom (FR)",
      value: firstName,
      copyValue: toUpperNoAccents(firstName),
    },
    {
      key: "lastName",
      label: ar ? "النسب" : "Nom (FR)",
      value: lastName,
      copyValue: toUpperNoAccents(lastName),
    },
    {
      key: "idType",
      label: ar ? "نوع الوثيقة" : "Type de pièce d'identité",
      value: p.idType === "cin" ? "CNIE" : p.idType === "passport" ? (ar ? "جواز السفر" : "Passeport") : "",
      copyValue: p.idType === "cin" ? "CNIE" : p.idType === "passport" ? "Passeport" : "",
    },
    {
      key: "idNumber",
      label: ar ? "رقم الوثيقة" : "Numéro de pièce",
      value: plain(p.idNumber),
      copyValue: plain(p.idNumber).toUpperCase().replace(/\s+/g, ""),
    },
    { key: "email", label: ar ? "البريد الإلكتروني" : "Email", value: plain(p.email), copyValue: plain(p.email).trim() },
    {
      key: "gsm",
      label: ar ? "الهاتف المحمول" : "GSM",
      value: gsmNational || plain(p.gsm),
      copyValue: gsmNational || "",
      error: gsmInvalid
        ? ar
          ? "رقم غير صالح: يجب تصحيحه في بطاقة العميل"
          : "Numéro invalide : à corriger dans la fiche client"
        : undefined,
      fixHref: gsmInvalid ? clientHref : undefined,
      fixLabel: clientFixLabel,
    },
  ];
  if (p.declaredType === "company") {
    fields.push(
      {
        key: "companyName",
        label: ar ? "الاسم التجاري" : "Raison sociale",
        value: plain(p.companyName),
        copyValue: toUpperNoAccents(plain(p.companyName)),
      },
      { key: "ice", label: "ICE", value: plain(p.ice), copyValue: plain(p.ice).trim() },
      {
        key: "addressFr",
        label: ar ? "العنوان (بالفرنسية)" : "Adresse (FR)",
        value: plain(p.addressFr),
        copyValue: plain(p.addressFr).trim(),
      },
      {
        key: "addressAr",
        label: ar ? "العنوان (بالعربية)" : "Adresse (AR)",
        value: plain(p.addressAr),
        copyValue: plain(p.addressAr).trim(),
      },
      {
        key: "city",
        label: ar ? "المدينة" : "Ville",
        value: plain(p.city),
        copyValue: toUpperNoAccents(plain(p.city)),
      },
      {
        key: "legalRepresentative",
        label: ar ? "الممثل القانوني" : "Représentant légal",
        value: plain(p.legalRepresentative),
        copyValue: toUpperNoAccents(plain(p.legalRepresentative)),
      }
    );
  }

  const visibleFields = rawCopy ? fields.map(field => {
    const key = field.key;
    const value = key === "idType" ? "" : plain(key === "plate" ? p.plate : p[key]);
    return { ...field, value: key === "idType" ? field.value : value, copyValue: value };
  }) : fields;
  const missing = fields.filter(field => !field.value || field.error);

  /** « Tout copier » : une ligne par champ, dans l'ordre du formulaire. */
  async function copyAll() {
    const text = visibleFields
      .filter(f => !rawCopy || f.copyValue)
      .map((f) => `${f.label} : ${f.copyValue || "—"}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      toast(ar ? "تم نسخ كل الحقول" : "Tous les champs copiés");
      setTimeout(() => setCopiedAll(false), 1500);
    } catch {
      toast(ar ? "تعذر النسخ" : "Copie impossible");
    }
  }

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

  async function generatePreDeclarationBundle(force = false, compression: "standard" | "strong" = "standard") {
    if (!declaration) return;
    setBundleBusy(true); setBundleWarning(null);
    try {
      const res = await fetch(`/api/tasrih/pre-declarations/${declaration.id}/bundle`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ contents: bundleSelection, force, compression }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setBundleWarning(localizeApiError(json?.error, lang) || (ar ? "تعذر إنشاء الملف." : "Génération impossible.")); return; }
      if (json.oversized) { setBundleWarning(localizeApiError(json.error, lang) || json.error); return; }
      setBundleOpen(false); toast(ar ? "تم إنشاء ملف البوابة؛ افتحه من الوثائق." : "PDF pour le portail généré — ouvrez-le depuis les documents.");
    } catch { setBundleWarning(ar ? "خطأ في الاتصال بالشبكة." : "Erreur réseau."); } finally { setBundleBusy(false); }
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

      <DetailOverview items={[
        { label: tx("Réservation", "الحجز"), value: p.reservationReference },
        { label: tx("Véhicule", "المركبة"), value: p.vehicleLabel },
        { label: tx("Début", "البداية"), value: formatDate(p.periodStart) },
        { label: tx("Fin", "النهاية"), value: formatDate(p.periodEnd) },
      ]} />
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={tx("Parcours de déclaration", "مراحل التصريح")}>
        {steps.map((step, index) => (
          <li key={step} aria-current={index === (active ? 3 : readiness === "ready" ? 2 : 1) ? "step" : undefined} className="rounded-lg border border-border bg-surface-card p-2 text-sm font-medium aria-[current=step]:border-ink aria-[current=step]:font-bold">
            <span className="me-2 tabular-nums" aria-hidden>{index + 1}.</span>{step}
          </li>
        ))}
      </ol>
      <section className="rounded-xl border border-border p-3">
        <h4 className="font-semibold">1. {steps[0]}</h4>
        <p className="break-words">{p.reservationReference} · {p.vehicleLabel}</p>
        <p><bdi>{formatDate(p.periodStart)} – {formatDate(p.periodEnd)}</bdi></p>
        <p>{p.companyName || [p.firstName, p.lastName].filter(Boolean).join(" ")}</p>
        {active && <p className="mt-2 text-sm">{tx("Active, confirmée dans l’application", "نشط، تأكد داخل التطبيق")}{confirmedAt ? ` · ${formatDate(confirmedAt)}` : ""}</p>}
      </section>
      {/* Unique emplacement du rappel « non synchronisé » : l'encadré gris. */}
      <p className="flex items-start gap-2 rounded-lg bg-surface-card-hover p-3 text-xs text-muted-foreground">
        <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
        <span>
          {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}. {ar ? "المساطر تتم يدويًا على البوابة الرسمية." : "La saisie se fait manuellement sur le portail officiel."}{" "}
          <a className="underline" href={`mailto:${data.settings?.contactEmail || TASRIH_CONTACT_EMAIL}`}>
            {data.settings?.contactEmail || TASRIH_CONTACT_EMAIL}
          </a>
        </span>
      </p>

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

      <section className="space-y-2 rounded-xl border border-border p-3">
        <h4 className="font-semibold">2. {steps[1]}</h4>
        <p className="text-sm">{missing.length
          ? tx("Champs à vérifier, y compris les champs facultatifs :", "حقول للتحقق، بما فيها الحقول الاختيارية:")
          : tx("Les champs du récapitulatif sont renseignés.", "حقول الملخص معبأة.")}</p>
        {missing.length > 0 && <ul className="list-disc ps-6 text-sm">{missing.map(field =>
          <li key={field.key}>{field.label} — {field.error || tx("non renseigné", "غير معبأ")}</li>
        )}</ul>}
        {missing.length > 0 && clientHref && <a className="inline-flex min-h-11 items-center underline" href={clientHref}>{clientFixLabel}</a>}
      {/* ===== Pièce justificative (phase 3 — stockage privé, URL signées) =====
          Le portail demande une pièce justificative à téléverser. Le type
          n'est PAS précisé dans le guide : contrat de location par défaut,
          point marqué « à vérifier avec NARSA » (voir la checklist). */}
      <div className="rounded-xl p-3 bg-surface-card">
        <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold normal-case tracking-normal text-foreground">
          <AppIcon name="attention" tone="info" size="sm" className="shrink-0" />
          {ar ? "الوثيقة الإثباتية (للرفع على البوابة)" : "Pièce justificative (à téléverser sur le portail)"}
        </h4>
        {declaration && (
          <Button type="button" className="mb-3 gap-1.5" onClick={() => setBundleOpen(true)}>
            <AppIcon name="document-signed" size="sm" /> {ar ? "إنشاء ملف PDF للبوابة" : "Générer le PDF pour le portail"}
          </Button>
        )}
        <TasrihDocumentsSection
          scope={{
            reservationId,
            clientId,
            preDeclarationId: declaration?.id,
          }}
          checklistMode="preDeclaration"
          onChecklist={setDocumentsComplete}
          allowContractAttach
        />
      </div>

      </section>

      <h4 className="font-semibold">3. {steps[2]}</h4>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={rawCopy} onChange={e => setRawCopy(e.target.checked)} />
        {tx("Afficher et copier les valeurs source", "عرض ونسخ القيم الأصلية")}
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {ar
            ? "الحقول بترتيب استمارة البوابة."
            : "Champs dans l'ordre du formulaire du portail."}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={copyAll} className="gap-1.5">
          {copiedAll ? <AppIcon name="check" tone="success" size="sm" /> : <AppIcon name="copy-done" size="sm" />}
          {ar ? "نسخ الكل" : "Tout copier"}
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {visibleFields.map((f) => (
          <CopyField key={f.key} field={f} copyLabel={copyLabel} />
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={portalUrl} target="_blank" rel="noopener noreferrer">
            <AppIcon name="external-link" size="sm" className="me-1.5" />
            {ar ? "فتح البوابة" : "Ouvrir le portail"}
          </a>
        </Button>
        {!declaration && data.canCreate && (
          <Button onClick={create} disabled={busy} className="w-full sm:w-auto">
            {ar ? "إنشاء التصريح المسبق" : "Créer la déclaration préalable"}
          </Button>
        )}
      </div>

      <h4 className="font-semibold">4. {steps[3]}</h4>
      {!declaration && <p className="text-sm">{tx("Créez le suivi local ci-dessus pour enregistrer la confirmation.", "أنشئ المتابعة المحلية أعلاه لتسجيل التأكيد.")}</p>}
      {declaration && (
        <div className="space-y-3 rounded-xl p-3 bg-surface-card">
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

      <Dialog open={bundleOpen} onOpenChange={setBundleOpen}>
        <DialogContent className="max-w-md w-[95vw]">
          <DialogHeader><DialogTitle>{ar ? "إنشاء ملف PDF للبوابة" : "Générer le PDF pour le portail"}</DialogTitle><DialogDescription>{ar ? "ينطبق الاختيار على هذا الملف فقط. يُراجع الملخص قبل التنزيل." : "Le choix s'applique à cette génération uniquement. Un récapitulatif est contrôlé avant téléchargement."}</DialogDescription></DialogHeader>
          <div className="space-y-3">
            {([["contract", "Contrat de location signé (coché par défaut)", "عقد الإيجار الموقّع (محدد افتراضياً)"], ["identity", "Pièce d'identité du conducteur", "وثيقة هوية السائق"], ["license", "Permis du conducteur", "رخصة سياقة السائق"]] as const).map(([key, text, textAr]) => (
              <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bundleSelection[key]} onChange={(e) => setBundleSelection((s) => ({ ...s, [key]: e.target.checked }))} />{ar ? textAr : text}</label>
            ))}
            <p className="rounded-lg bg-surface-card-hover p-3 text-xs text-muted-foreground">{ar ? "صفحة الغلاف: لوحة التسجيل والفترة واسم المصرّح به والوثائق المختارة مع أرقام الصفحات. لا تُطبع أرقام الهوية أو رخصة السياقة." : "Page de garde : plaque, période, nom du déclaré et pièces sélectionnées avec numéro de page. Aucun numéro de pièce ni de permis n'est imprimé."}</p>
            {bundleWarning && <p className="rounded-lg bg-warning-bg dark:bg-warning/15 p-3 text-sm text-warning">{bundleWarning}</p>}
            <Button onClick={() => generatePreDeclarationBundle()} disabled={bundleBusy}>{ar ? "مراجعة الملخص والإنشاء" : "Récapituler et générer"}</Button>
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
