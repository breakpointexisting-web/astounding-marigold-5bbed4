"use client";

/**
 * Section « Documents sécurisés » du module Tasrih-Saeq (Phase 3).
 *
 * Réutilisable dans deux contextes :
 *  - dossier d'infraction (checklist « déclaration du conducteur » :
 *    justificatif d'affectation, pièce d'identité, permis + bouton
 *    « Générer le PDF unique pour le portail ») ;
 *  - déclaration préalable (l’ancien mode reste disponible, et le parcours
 *    portail réunit contrat, pièce d’identité et permis).
 *
 * Sécurité côté interface :
 *  - AUCUNE Data URL, AUCUNE URL de stockage dans le HTML ou l'état client :
 *    la liste n'expose que les métadonnées (type, nom, taille, version,
 *    date) et le clic sur « Voir » ouvre une URL signée de 60 s obtenue à
 *    la volée (jamais conservée) ;
 *  - téléversement DIRECT au bucket privé (URL signée courte durée) : le
 *    fichier ne transite jamais par l'API (limite 4,5 Mo des fonctions
 *    Vercel) ;
 *  - remplacement = NOUVELLE version (l'ancienne reste consultable,
 *    jamais écrasée) ; suppression logique réservée à l'admin ;
 *  - FR/AR (RTL), mobile d'abord : cartes empilées sur mobile, grille sur
 *    écran large — mêmes composants et couleurs que l'application.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatBytes, formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { toast } from "@/lib/sonner-util";
import { AppIcon } from "@/components/shared/app-icon";
import { StatusBadge } from "@/components/shared/badges";
import { Skeleton } from "@/components/ui/skeleton";
import type { StatusTone } from "@/components/shared/icon-tile";
import {
  canTasrihDocument,
  computeDriverDeclarationChecklist,
  computePreDeclarationChecklist,
  detectRealFileType,
  groupDocumentVersions,
  TASRIH_DOCUMENT_ACCEPT,
  TASRIH_DOCUMENT_KIND_LABELS,
  TASRIH_DOCUMENT_KIND_LABELS_AR,
  TASRIH_IDENTITY_TYPE_LABELS,
  TASRIH_IDENTITY_TYPE_LABELS_AR,
  TASRIH_PRE_DECLARATION_DOC_NOTICE,
  TASRIH_PRE_DECLARATION_DOC_NOTICE_AR,
  type TasrihDocumentKind,
  type TasrihIdentityType,
} from "@/lib/tasrih/documents";

// ------------------------------- Types locales --------------------------------

export interface TasrihDocumentScope {
  infractionId?: string;
  preDeclarationId?: string;
  reservationId?: string;
  clientId?: string;
}

interface SafeDoc {
  id: string;
  kind: TasrihDocumentKind;
  identityType: TasrihIdentityType | null;
  originalName: string;
  sizeBytes: number;
  version: number;
  createdAt: string;
  replacesId: string | null;
  deletedAt: string | null;
}

interface ListResponse {
  items: SafeDoc[];
  canUpload: boolean;
  canDelete: boolean;
  settings: { maxFileMb: number; maxBundleMb: number };
}

interface BundleWarning {
  sizeBytes: number;
  maxBundleMb: number;
  strong: boolean;
  error?: string;
}

const UPLOADABLE_KINDS: TasrihDocumentKind[] = [
  "JUSTIFICATIF_AFFECTATION",
  "PIECE_IDENTITE",
  "PERMIS",
  "PREUVE_TASRIH",
  "AUTRE",
];

// =============================== Composant ====================================

export function TasrihDocumentsSection({
  scope,
  checklistMode,
  hasContract = false,
  allowBundle = false,
  allowContractAttach = false,
  role,
  onChecklist,
  portalPreparation = false,
}: {
  scope: TasrihDocumentScope;
  /** « driverDeclaration » (3 pièces, guide NARSA) ou « preDeclaration ». */
  checklistMode: "driverDeclaration" | "preDeclaration";
  /** Contrat signé rattaché (réservation) : couvre le justificatif. */
  hasContract?: boolean;
  /** Dossier d'infraction : bouton « Générer le PDF unique ». */
  allowBundle?: boolean;
  /** Déclaration préalable : bouton « Joindre le contrat signé ». */
  allowContractAttach?: boolean;
  /** Rôle de l'utilisateur connecté (simple repli d'affichage : la source
   *  de vérité est la réponse du serveur — canUpload / canDelete). */
  role?: string;
  onChecklist?: (complete: boolean | undefined) => void;
  /** Only the documents needed to prepare the portal PDF. */
  portalPreparation?: boolean;
}) {
  const { lang } = useI18n();
  const ar = lang === "ar";

  const [data, setData] = useState<ListResponse | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Téléversement
  const [showUpload, setShowUpload] = useState(false);
  const [uploadKind, setUploadKind] = useState<TasrihDocumentKind>("PIECE_IDENTITE");
  const [uploadIdentityType, setUploadIdentityType] = useState<TasrihIdentityType>("CNIE");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<SafeDoc | null>(null);

  // Historique déplié par lignée de versions
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Dossier PDF unique (infraction)
  const [bundleWarning, setBundleWarning] = useState<BundleWarning | null>(null);

  const canUpload = data?.canUpload ?? canTasrihDocument(role || "", "upload");
  const canDelete = data?.canDelete ?? canTasrihDocument(role || "", "delete");
  const maxFileMb = data?.settings.maxFileMb ?? 10;

  const scopeQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (scope.infractionId) params.set("infractionId", scope.infractionId);
    if (scope.preDeclarationId) params.set("preDeclarationId", scope.preDeclarationId);
    if (scope.reservationId) params.set("reservationId", scope.reservationId);
    if (scope.clientId) params.set("clientId", scope.clientId);
    if (portalPreparation) params.set("portalPreparation", "1");
    return params.toString();
  }, [scope, portalPreparation]);

  const fetchDocuments = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch(`/api/tasrih/documents?${scopeQuery}`, { credentials: "include" });
      if (signal?.cancelled) return;
      if (res.status === 403) {
        setForbidden(true);
        setData(null);
        return;
      }
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (signal?.cancelled) return;
      setForbidden(false);
      setData(json);
    } catch {
      if (!signal?.cancelled) setData(null);
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, [scopeQuery]);

  const load = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    await fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    const signal = { cancelled: false };
    void (async () => {
      await Promise.resolve();
      if (signal.cancelled) return;
      setLoading(true);
      setForbidden(false);
      await fetchDocuments(signal);
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [fetchDocuments]);

  const items = useMemo(() => (data?.items ?? []).filter(doc => !portalPreparation || (["JUSTIFICATIF_AFFECTATION", "PIECE_IDENTITE", "PERMIS", "DOSSIER_UNIQUE"].includes(doc.kind) && (doc.kind !== "JUSTIFICATIF_AFFECTATION" || Boolean(scope.infractionId)))), [data?.items, portalPreparation, scope.infractionId]);
  const checklist =
    checklistMode === "driverDeclaration"
      ? computeDriverDeclarationChecklist(items, hasContract)
      : computePreDeclarationChecklist(items);

  const documentComplete = !loading && data && !forbidden ? checklist.complete : undefined;
  useEffect(() => { onChecklist?.(documentComplete); }, [onChecklist, documentComplete]);

  const lineages = useMemo(() => groupDocumentVersions(items), [items]);

  // ---------------------- Consultation (URL signée 60 s) ----------------------

  const viewDoc = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/tasrih/documents/${id}/view`, {
          method: "POST",
          credentials: "include",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast(json?.error || (ar ? "العرض غير ممكن" : "Consultation impossible"));
          return;
        }
        // L'URL signée n'est JAMAIS conservée dans l'état client : elle est
        // ouverte immédiatement et expire dans 60 secondes.
        window.open(json.url, "_blank", "noopener,noreferrer");
      } catch {
        toast(ar ? "خطأ في الشبكة" : "Erreur réseau");
      }
    },
    [ar]
  );

  // ------------------------------ Téléversement -------------------------------

  const startUpload = (doc?: SafeDoc) => {
    if (doc) {
      setReplaceTarget(doc);
      setUploadKind(doc.kind);
      setUploadIdentityType(doc.identityType || "CNIE");
    } else {
      setReplaceTarget(null);
      setUploadKind(checklistMode === "preDeclaration" ? "JUSTIFICATIF_AFFECTATION" : "PIECE_IDENTITE");
      setUploadIdentityType("CNIE");
    }
    setUploadFile(null);
    setShowUpload(true);
  };

  const submitUpload = async () => {
    if (!uploadFile) return;
    setBusy(true);
    try {
      // Contrôle de taille AVANT d'initier (le serveur revérifiera sur
      // l'objet réel, jamais sur la taille déclarée).
      if (uploadFile.size > maxFileMb * 1024 * 1024) {
        toast.error(ar ? `الملف كبير جداً (الحد ${maxFileMb} ميغابايت)` : `Fichier trop volumineux (${maxFileMb} Mo maximum).`);
        return;
      }
      // Type réel vérifié côté client par confort (le serveur revérifie par
      // magic bytes — jamais le type déclaré).
      const head = new Uint8Array(await uploadFile.slice(0, 12).arrayBuffer());
      if (!detectRealFileType(head)) {
        toast.error(
          ar
            ? "الملف غير مقبول: PDF أو JPEG أو PNG أو WebP فقط"
            : "Fichier refusé : PDF, JPEG, PNG ou WebP uniquement (détection par le contenu réel)."
        );
        return;
      }

      // 1) URL de téléversement signée (session + permission vérifiées).
      const initiateRes = await fetch("/api/tasrih/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          kind: uploadKind,
          identityType: uploadKind === "PIECE_IDENTITE" ? uploadIdentityType : null,
          ...scope,
          replacesId: replaceTarget?.id || null,
          sizeBytes: uploadFile.size,
          mimeType: uploadFile.type || null,
          originalName: uploadFile.name,
        }),
      });
      const initiate = await initiateRes.json().catch(() => ({}));
      if (!initiateRes.ok) {
        toast.error(initiate?.error || (ar ? "لا يمكن بدء الرفع" : "Impossible d'initier le téléversement."));
        return;
      }

      // 2) Envoi DIRECT au bucket privé (aucune clé, jeton dans l'URL).
      const put = await fetch(initiate.upload.url, {
        method: "PUT",
        headers: { "Content-Type": uploadFile.type || "application/octet-stream" },
        body: uploadFile,
      });
      if (!put.ok) {
        toast.error(ar ? "فشل إرسال الملف إلى التخزين" : "Échec de l'envoi du fichier vers le stockage privé.");
        return;
      }

      // 3) Confirmation : le serveur télécharge l'objet, vérifie le type
      //    réel, la taille et le sha256, puis enregistre (ou supprime l'objet).
      const confirmRes = await fetch("/api/tasrih/documents/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          token: initiate.token,
          path: initiate.upload.path,
          kind: uploadKind,
          identityType: uploadKind === "PIECE_IDENTITE" ? uploadIdentityType : null,
          ...scope,
          replacesId: replaceTarget?.id || null,
          originalName: uploadFile.name,
        }),
      });
      const confirmed = await confirmRes.json().catch(() => ({}));
      if (!confirmRes.ok) {
        toast.error(confirmed?.error || (ar ? "تم رفض الملف" : "Fichier refusé par le serveur."));
        return;
      }
      toast.success(
        replaceTarget
          ? ar ? `تم استبدال الوثيقة (نسخة ${confirmed.document.version})` : `Document remplacé (version ${confirmed.document.version})`
          : ar ? "تمت إضافة الوثيقة" : "Document ajouté"
      );
      setShowUpload(false);
      await load();
    } catch {
      toast.error(ar ? "خطأ في الشبكة" : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  };

  const deleteDoc = async (doc: SafeDoc) => {
    if (
      !confirm(
        ar
          ? `حذف الوثيقة (نسخة ${doc.version})؟ الحذف منطقي، يمكن للمسؤول الاطلاع عليها لاحقاً.`
          : `Supprimer cette pièce (version ${doc.version}) ? Suppression logique — l'historique reste consultable par l'administrateur.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tasrih/documents/${doc.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.error || (ar ? "الحذف غير ممكن" : "Suppression impossible."));
        return;
      }
      toast.success(ar ? "تم حذف الوثيقة (حذف منطقي)" : "Document supprimé (suppression logique)");
      await load();
    } catch {
      toast.error(ar ? "خطأ في الشبكة" : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  };

  // ----------------------- Contrat signé (pré-déclaration) --------------------

  const attachContract = async () => {
    if (!scope.reservationId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/tasrih/documents/attach-contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          reservationId: scope.reservationId,
          preDeclarationId: scope.preDeclarationId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.error || (ar ? "العملية غير ممكنة" : "Opération impossible."));
        return;
      }
      toast.success(
        ar
          ? "تم إرفاق عقد الإيجار الموقع كوثيقة إثبات"
          : "Contrat signé joint comme pièce justificative (type à vérifier avec NARSA)"
      );
      await load();
    } catch {
      toast.error(ar ? "خطأ في الشبكة" : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  };

  // ------------------------- Dossier PDF unique (infraction) ------------------

  const generateBundle = async (compression: "standard" | "strong", force = false) => {
    if (!scope.infractionId) return;
    setBusy(true);
    setBundleWarning(null);
    try {
      const res = await fetch(`/api/infractions/${scope.infractionId}/bundle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ compression, force, ...(portalPreparation ? { cover: false, portalPreparation: true } : {}) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.error || (ar ? "الإنشاء غير ممكن" : "Génération impossible."));
        return;
      }
      if (json.oversized && !json.document) {
        setBundleWarning(json);
        return;
      }
      toast.success(ar ? "تم إنشاء الملف الموحد" : "Dossier PDF unique généré");
      await load();
    } catch {
      toast.error(ar ? "خطأ في الشبكة" : "Erreur réseau");
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------ Rendu ---------------------------------------

  const kindLabel = (k: TasrihDocumentKind) =>
    portalPreparation && k === "JUSTIFICATIF_AFFECTATION"
      ? (ar ? "عقد الكراء" : "Contrat de location")
      : ar ? TASRIH_DOCUMENT_KIND_LABELS_AR[k] : TASRIH_DOCUMENT_KIND_LABELS[k];

  /** Type de document → ton du StatusBadge unique (affichage pur).
   *  PIECE_IDENTITE reste violette (violet « document », à valider :
   *  collision de sens avec le violet Réservée, non tranchée ici). */
  const kindTone = (k: TasrihDocumentKind): StatusTone =>
    k === "JUSTIFICATIF_AFFECTATION" ? "info" : k === "PIECE_IDENTITE" ? "violet" : k === "PERMIS" ? "success" : k === "DOSSIER_UNIQUE" ? "warning" : "neutral";

  const identityLabel = (t: TasrihIdentityType | null) =>
    t ? (ar ? TASRIH_IDENTITY_TYPE_LABELS_AR[t] : TASRIH_IDENTITY_TYPE_LABELS[t]) : null;

  return (
    <div className="space-y-3" dir={ar ? "rtl" : "ltr"}>
      {/* ===== Pièces obligatoires (checklist) ===== */}
      {/* Piège 3 : `[data-slot="card"]` écrase tout `bg-*` passé à Card —
          la teinte ambre ne rendrait jamais. Div au rendu Card identique. */}
      <div className={cn("flex flex-col gap-3 rounded-card border border-border p-4 shadow-hairline dark:border-line dark:shadow-none", checklist.complete ? "bg-surface-card" : "bg-warning-bg dark:bg-warning/15")}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="h-eyebrow flex items-center gap-1.5">
            <AppIcon name="document-signed" size="sm" />
          {ar ? "الوثائق المطلوبة" : portalPreparation ? "Pièces du PDF" : "Pièces obligatoires"}
          </p>
          {checklist.complete ? (
            <StatusBadge tone="success" icon="success" label={ar ? "مكتمل" : "Complet"} />
          ) : (
            <StatusBadge tone="warning" icon="warning" label={ar ? `${checklist.missing.length} وثيقة ناقصة` : `${checklist.missing.length} pièce(s) manquante(s)`} />
          )}
        </div>
        <ul className="space-y-1.5">
          {(checklistMode === "driverDeclaration"
            ? (["JUSTIFICATIF_AFFECTATION", "PIECE_IDENTITE", "PERMIS"] as TasrihDocumentKind[])
            : (["JUSTIFICATIF_AFFECTATION"] as TasrihDocumentKind[])
          ).map((kind) => {
            const satisfied =
              checklist.present.includes(kind) || (kind === "JUSTIFICATIF_AFFECTATION" && hasContract && checklistMode === "driverDeclaration");
            const contractCover =
              kind === "JUSTIFICATIF_AFFECTATION" &&
              hasContract &&
              checklistMode === "driverDeclaration" &&
              !checklist.present.includes(kind);
            return (
              <li key={kind} className="flex items-start gap-2">
                {satisfied ? (
                  <AppIcon name="success" tone="success" size="sm" className="mt-0.5 shrink-0" />
                ) : (
                  <AppIcon name="error" tone="warning" size="sm" className="mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="h-data-2">{kindLabel(kind)}</p>
                  {contractCover && (
                    <p className="h-meta text-muted-foreground">
                      {ar ? "مغطى بعقد الإيجار الموقع للعقد المرتبط" : "Couvert par le contrat signé de la réservation rattachée."}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {checklistMode === "preDeclaration" && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-card-hover p-2.5 text-ck-meta leading-relaxed text-muted-foreground">
            <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
            <span>{ar ? TASRIH_PRE_DECLARATION_DOC_NOTICE_AR : TASRIH_PRE_DECLARATION_DOC_NOTICE}</span>
          </p>
        )}
      </div>

      {/* ===== Accès refusé (permission dédiée requise) ===== */}
      {forbidden && (
        <Card className="p-4">
          <p className="h-meta flex items-start gap-2 text-muted-foreground">
            <AppIcon name="attention" size="sm" className="mt-0.5 shrink-0" />
            {ar
              ? "الوثائق الحساسة (بطاقة الهوية، جواز السفر، رخصة السياقة، إثبات التكليف) تتطلب إذناً خاصاً — استشر المسؤول."
              : "Pièces sensibles (CNIE, passeport, permis, justificatif d'affectation) : permission de consultation requise — contactez un administrateur."}
          </p>
        </Card>
      )}

      {/* ===== Liste + actions ===== */}
      {!forbidden && (
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="h-eyebrow flex items-center gap-1.5">
              <AppIcon name="document" size="sm" />
              {ar ? `الوثائق (${items.length})` : `Documents (${items.length})`}
            </p>
            {loading ? (
              <AppIcon name="loading" tone="neutral" size="sm" className="animate-spin" />
            ) : (
              canUpload && (
                <div className="flex flex-wrap gap-2">
                  {allowContractAttach && scope.reservationId && (
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={attachContract} disabled={busy}>
                      <AppIcon name="document-signed" size="sm" />
                      {ar ? "إرفاق عقد الإيجار الموقع" : "Joindre le contrat signé"}
                    </Button>
                  )}
                  <Button size="sm" className="gap-1.5" onClick={() => startUpload()}>
                    <AppIcon name="upload" size="sm" />
                    {ar ? "إضافة" : "Ajouter"}
                  </Button>
                </div>
              )
            )}
          </div>

          {loading && items.length === 0 ? (
            <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل الوثائق" : "Chargement des documents"}>
              <Skeleton className="h-10" />
            </div>
          ) : items.length === 0 ? (
            <p className="h-meta text-muted-foreground">
              {ar
                ? "لا توجد وثائق بعد — تُحفظ الملفات في تخزين خاص ولا تُعرض إلا عبر رابط موقّع."
                : "Aucun document — les fichiers sont conservés dans un stockage privé et consultés via des liens signés."}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {lineages.map((lineage) => {
                const latest = lineage.latest;
                const hasHistory = lineage.versions.length > 1;
                const isOpen = expanded.has(lineage.rootId);
                return (
                  <div key={lineage.rootId} className="rounded-lg p-3 bg-surface-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <StatusBadge tone={kindTone(latest.kind)} dot={false} label={kindLabel(latest.kind)} className="mb-1.5" />
                        {latest.identityType && (
                          <p className="h-meta text-muted-foreground">{identityLabel(latest.identityType)}</p>
                        )}
                        <p className="h-meta truncate text-muted-foreground" title={latest.originalName}>
                          {latest.originalName}
                        </p>
                        <p className="h-meta text-muted-foreground">
                          {formatBytes(latest.sizeBytes)} · v{latest.version} · {formatDate(latest.createdAt)}
                        </p>
                      </div>
                      <StatusBadge tone="neutral" dot={false} label={`v${latest.version}`} className="shrink-0" />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Button size="sm" variant="outline" className="gap-1 px-2 text-xs" onClick={() => viewDoc(latest.id)}>
                        <AppIcon name="view" size="sm" />
                        {ar ? "عرض" : "Voir"}
                      </Button>
                      {canUpload && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="gap-1 px-2 text-xs text-muted-foreground"
                          onClick={() => startUpload(latest)}
                          title={ar ? "استبدال بنسخة جديدة" : "Remplacer par une nouvelle version"}
                        >
                          <AppIcon name="document-add" size="sm" />
                          {ar ? "استبدال" : "Remplacer"}
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="gap-1 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => deleteDoc(latest)}
                          disabled={busy}
                        >
                          <AppIcon name="delete" size="sm" />
                          {ar ? "حذف" : "Supprimer"}
                        </Button>
                      )}
                      {hasHistory && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ms-auto gap-1 px-2 text-xs text-muted-foreground"
                          onClick={() =>
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              if (next.has(lineage.rootId)) next.delete(lineage.rootId);
                              else next.add(lineage.rootId);
                              return next;
                            })
                          }
                        >
                          <AppIcon name="history" size="sm" />
                          {isOpen ? <AppIcon name="chevron-up" size="sm" /> : <AppIcon name="chevron-down" size="sm" />}
                          {ar ? `${lineage.versions.length} نسخ` : `${lineage.versions.length} versions`}
                        </Button>
                      )}
                    </div>

                    {hasHistory && isOpen && (
                      <div className="mt-2 space-y-1 pt-2">
                        {lineage.versions.map((v) => (
                          <div key={v.id} className="flex items-center justify-between gap-2 text-xs">
                            <span className={cn("text-muted-foreground", v.id === latest.id && "font-medium text-foreground")}>
                              v{v.version} · {formatDate(v.createdAt)}
                              {v.deletedAt && (
                                <span className="text-destructive"> · {ar ? "محذوف" : "supprimé"}</span>
                              )}
                            </span>
                            <button
                              type="button"
                              className="inline-flex min-h-11 items-center gap-1 text-info underline-offset-2 hover:underline"
                              onClick={() => viewDoc(v.id)}
                            >
                              <AppIcon name="view" size="sm" />
                              {ar ? "عرض" : "Voir"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 h-meta text-muted-foreground">
            {ar
              ? "الاستعراض عبر رابط موقّع صالح 60 ثانية، ويُسجَّل في سجل التدقيق."
              : "Consultation par lien signé valable 60 secondes — chaque accès est journalisé."}
          </p>
        </Card>
      )}

      {/* ===== Dossier PDF unique (infraction, guide NARSA) ===== */}
      {allowBundle && !forbidden && scope.infractionId && (
        <Card className="p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="h-eyebrow flex items-center gap-1.5">
              <AppIcon name="document-signed" size="sm" />
              {portalPreparation ? (ar ? "ملف PDF للبوابة" : "PDF pour le portail") : (ar ? "الملف الموحد للبوابة (PDF واحد ≤ 2 ميغابايت)" : "Dossier PDF unique pour le portail (1 fichier ≤ 2 Mo)")}
            </p>
          </div>
          <p className="h-meta mb-3 leading-relaxed text-muted-foreground">
            {ar
              ? "يدمج العقد الموقع + وثيقة الهوية + رخصة السياقة في ملف PDF واحد، ثم ترفعه بنفسك على البوابة (العملية يدوية 100%)."
              : "Fusionne le contrat signé, la pièce d'identité et le permis en un seul PDF — vous le téléversez ensuite vous-même sur le portail (opération 100% manuelle)."}
          </p>

          {bundleWarning ? (
            <div className="mb-3 rounded-lg bg-warning-bg dark:bg-warning/15 p-3">
              <p className="h-data-2 flex items-start gap-2 text-warning">
                <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
                {ar
                  ? `حجم الملف ${formatBytes(bundleWarning.sizeBytes)} يتجاوز الحد ${bundleWarning.maxBundleMb} ميغابايت.`
                  : `Taille générée : ${formatBytes(bundleWarning.sizeBytes)} — au-delà de la limite de ${bundleWarning.maxBundleMb} Mo.`}
              </p>
              <p className="mt-1 h-meta text-muted-foreground">{bundleWarning.error}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {!bundleWarning.strong && (
                  <Button size="sm" className="gap-1.5" disabled={busy} onClick={() => generateBundle("strong")}>
                    <AppIcon name="refresh" size="sm" />
                    {ar ? "ضغط أقوى" : "Compression renforcée"}
                  </Button>
                )}
                <Button size="sm" variant="outline" disabled={busy} onClick={() => generateBundle(bundleWarning.strong ? "strong" : "standard", true)}>
                  {ar ? "الاحتفاظ بهذه النسخة" : "Conserver cette version"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="sm"
              className="gap-1.5 bg-info-solid text-on-info hover:bg-info-solid"
              disabled={busy || !checklist.complete}
              onClick={() => generateBundle("standard")}
              title={
                checklist.complete
                  ? undefined
                  : ar
                    ? "أكمل الوثائق المطلوبة أولاً"
                    : "Complétez d'abord les pièces obligatoires."
              }
            >
              {busy ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="document-signed" size="sm" />}
              {ar ? "إنشاء الملف الموحد" : "Générer le PDF unique"}
            </Button>
          )}

          {/* Derniers dossiers générés (DOSSIER_UNIQUE) */}
          {lineages
            .filter((l) => l.latest.kind === "DOSSIER_UNIQUE")
            .slice(0, 1)
            .map((l) => (
              <div key={l.rootId} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg p-2.5 bg-surface-card">
                <span className="h-data-2">{ar ? "آخر ملف موحد" : "Dernier dossier généré"}</span>
                <span className="h-meta text-muted-foreground">
                  {formatBytes(l.latest.sizeBytes)} · v{l.latest.version} · {formatDate(l.latest.createdAt)}
                </span>
                <Button size="sm" variant="outline" className="ms-auto gap-1 px-2 text-xs" onClick={() => viewDoc(l.latest.id)}>
                  <AppIcon name="view" size="sm" />
                  {ar ? "تنزيل / عرض" : "Télécharger / voir"}
                </Button>
              </div>
            ))}
        </Card>
      )}

      {/* ===== Dialogue d'ajout / remplacement ===== */}
      {showUpload && (
        <Dialog open onOpenChange={(o) => !o && setShowUpload(false)}>
          <DialogContent className="max-w-md w-[95vw] sm:w-auto">
            <DialogHeader>
              <DialogTitle>
                {replaceTarget
                  ? ar
                    ? `استبدال الوثيقة (نسخة جديدة من ${kindLabel(replaceTarget.kind)})`
                    : `Remplacer le document (nouvelle version de ${kindLabel(replaceTarget.kind)})`
                  : ar
                    ? "إضافة وثيقة"
                    : "Ajouter un document"}
              </DialogTitle>
              <DialogDescription>
                {ar
                  ? `PDF أو JPEG أو PNG أو WebP — ${maxFileMb} ميغابايت كحد أقصى. يُرسل الملف مباشرة إلى التخزين الخاص.`
                  : `PDF, JPEG, PNG ou WebP — ${maxFileMb} Mo maximum. Le fichier est envoyé directement au stockage privé.`}
                {replaceTarget &&
                  (ar
                    ? " تبقى النسخة القديمة متاحة للمسؤول."
                    : " L'ancienne version reste consultable (jamais écrasée).")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-doc-kind">{ar ? "نوع الوثيقة" : "Type de document"}</Label>
                <Select
                  value={uploadKind}
                  onValueChange={(v) => setUploadKind(v as TasrihDocumentKind)}
                  disabled={!!replaceTarget}
                >
                  <SelectTrigger id="tasrih-doc-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UPLOADABLE_KINDS.filter(k => !portalPreparation || k === "PIECE_IDENTITE" || k === "PERMIS" || (checklistMode === "driverDeclaration" && !scope.preDeclarationId && k === "JUSTIFICATIF_AFFECTATION")).map((k) => (
                      <SelectItem key={k} value={k}>
                        {kindLabel(k)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {uploadKind === "PIECE_IDENTITE" && (
                <div className="space-y-1.5">
                  <Label htmlFor="tasrih-doc-identity-type">{ar ? "نوع وثيقة الهوية" : "Type de pièce d'identité"}</Label>
                  <Select value={uploadIdentityType} onValueChange={(v) => setUploadIdentityType(v as TasrihIdentityType)}>
                    <SelectTrigger id="tasrih-doc-identity-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(TASRIH_IDENTITY_TYPE_LABELS) as TasrihIdentityType[]).map((t) => (
                        <SelectItem key={t} value={t}>
                          {identityLabel(t)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-doc-file">{ar ? "الملف" : "Fichier"}</Label>
                <Input
                  id="tasrih-doc-file"
                  type="file"
                  accept={TASRIH_DOCUMENT_ACCEPT}
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                />
                {uploadFile && (
                  <p className="h-meta text-muted-foreground">
                    {uploadFile.name} · {formatBytes(uploadFile.size)}
                  </p>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowUpload(false)}>
                {ar ? "إلغاء" : "Annuler"}
              </Button>
              <Button onClick={submitUpload} disabled={busy || !uploadFile}>
                {busy ? (
                  <>
                    <AppIcon name="loading" size="sm" className="me-1.5 animate-spin" />
                    {ar ? "جاري الإرسال…" : "Envoi…"}
                  </>
                ) : (
                  <>
                    <AppIcon name="upload" size="sm" className="me-1.5" />
                    {replaceTarget ? (ar ? "تأكيد الاستبدال" : "Remplacer") : ar ? "إضافة" : "Ajouter"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
