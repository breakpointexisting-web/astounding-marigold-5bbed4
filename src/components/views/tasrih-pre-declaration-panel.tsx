"use client";

/**
 * Panneau « Déclaration préalable » (Tasrih-Saeq / NARSA) affiché dans le
 * détail d'une réservation.
 *
 * Le portail est 100% MANUEL : ce panneau ne fait que PRÉPARER la saisie.
 * Chaque champ dispose d'un bouton « Copier », un bouton ouvre le portail
 * officiel dans un nouvel onglet, et l'utilisateur recopie ensuite la
 * référence du portail et confirme lui-même le statut.
 * Aucun identifiant de portail, aucun code de validation (envoyé par email
 * par le portail) n'est demandé ni stocké ici.
 */

import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/sonner-util";
import { useI18n } from "@/lib/i18n";
import {
  PERIOD_UPDATE_NOTICE,
  PERIOD_UPDATE_NOTICE_AR,
  PRE_DECLARATION_STATUS_COLORS,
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
}

interface Declaration {
  id: string;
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
  settings: { portalUrl: string; contactEmail: string; attentionWindowHours: number };
  canCreate: boolean;
  canEdit: boolean;
  canChangeStatus: boolean;
}

function CopyField({
  label,
  value,
  copyLabel,
}: {
  label: string;
  value: string;
  copyLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("Copié");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast("Copie impossible");
    }
  };
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value || "—"}</p>
      </div>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-8 w-8 shrink-0"
        onClick={copy}
        disabled={!value}
        aria-label={`${copyLabel} — ${label}`}
        title={copyLabel}
      >
        {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
      </Button>
    </div>
  );
}

export function TasrihPreDeclarationPanel({ reservationId }: Props) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [data, setData] = useState<PrefillData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refInput, setRefInput] = useState("");
  const [pendingStatus, setPendingStatus] = useState<{ declarationId: string; to: PreDeclarationStatus } | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const label = (s: PreDeclarationStatus) =>
    ar ? PRE_DECLARATION_STATUS_LABELS_AR[s] : PRE_DECLARATION_STATUS_LABELS[s];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/tasrih/prefill?reservationId=${reservationId}`, { credentials: "include" });
      if (!res.ok) throw new Error();
      const json = await res.json();
      setData(json);
      setRefInput(json.declarations?.[0]?.externalRef || "");
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [reservationId]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
        Déclaration préalable indisponible.
      </div>
    );
  }

  const p = data.prefill;
  const declaration = data.declarations[0] || null;
  const portalUrl = data.settings?.portalUrl || TASRIH_PORTAL_URL;
  const copyLabel = ar ? "نسخ" : "Copier";

  const fields: { label: string; value: string }[] = [
    { label: ar ? "بداية الفترة" : "Début de période", value: formatDate(p.periodStart) },
    { label: ar ? "نهاية الفترة" : "Fin de période", value: formatDate(p.periodEnd) },
    { label: ar ? "رقم اللوحة" : "Plaque", value: p.plate },
    { label: ar ? "الاسم" : "Prénom (FR)", value: p.firstName },
    { label: ar ? "النسب" : "Nom (FR)", value: p.lastName },
    {
      label: ar ? "نوع الوثيقة" : "Type de pièce d'identité",
      value: p.idType === "cin" ? "CNIE" : p.idType === "passport" ? "Passeport" : "",
    },
    { label: ar ? "رقم الوثيقة" : "Numéro de pièce", value: p.idNumber },
    { label: "Email", value: p.email },
    { label: "GSM", value: p.gsm },
  ];
  if (p.declaredType === "company") {
    fields.push(
      { label: ar ? "الاسم التجاري" : "Raison sociale", value: p.companyName || "" },
      { label: "ICE", value: p.ice || "" },
      { label: ar ? "العنوان (بالفرنسية)" : "Adresse (FR)", value: p.addressFr || "" },
      { label: ar ? "العنوان (بالعربية)" : "Adresse (AR)", value: p.addressAr || "" },
      { label: ar ? "المدينة" : "Ville", value: p.city || "" },
      { label: ar ? "الممثل القانوني" : "Représentant légal", value: p.legalRepresentative || "" }
    );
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
      toast("Déclaration préalable créée");
      await load();
    } catch (e: any) {
      toast(e?.message || "Erreur");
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
      toast("Référence du portail enregistrée");
      await load();
    } catch (e: any) {
      toast(e?.message || "Erreur");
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
      toast("Période alignée sur la réservation (à reporter sur le portail)");
      await load();
    } catch (e: any) {
      toast(e?.message || "Erreur");
    } finally {
      setBusy(false);
    }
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
      toast(`Statut : ${label(pendingStatus.to)}`);
      setPendingStatus(null);
      setReason("");
      setNote("");
      await load();
    } catch (e: any) {
      toast(e?.message || "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4" dir={ar ? "rtl" : "ltr"}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert className="h-4 w-4 text-info" />
          {ar ? "التصريح المسبق (Tasrih-Saeq)" : "Déclaration préalable (Tasrih-Saeq)"}
        </h4>
        {declaration && (
          <span className={cn("inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-medium", PRE_DECLARATION_STATUS_COLORS[declaration.status])}>
            {label(declaration.status)}
          </span>
        )}
      </div>

      <p className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}. {ar ? "المساطر تتم يدويًا على البوابة الرسمية." : "La saisie se fait manuellement sur le portail officiel."}{" "}
          <a className="underline" href={`mailto:${data.settings?.contactEmail || TASRIH_CONTACT_EMAIL}`}>
            {data.settings?.contactEmail || TASRIH_CONTACT_EMAIL}
          </a>
        </span>
      </p>

      {declaration?.periodNeedsUpdate && (
        <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
          <span className="font-medium">{ar ? PERIOD_UPDATE_NOTICE_AR : PERIOD_UPDATE_NOTICE}</span>
          {data.canEdit && (
            <Button size="sm" variant="outline" onClick={syncPeriod} disabled={busy}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              {ar ? "تحديث البيانات" : "Mettre à jour les données"}
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map((f) => (
          <CopyField key={f.label} label={f.label} value={f.value} copyLabel={copyLabel} />
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" className="w-full sm:w-auto">
          <a href={portalUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-4 w-4" />
            {ar ? "فتح البوابة" : "Ouvrir le portail"}
          </a>
        </Button>
        {!declaration && data.canCreate && (
          <Button onClick={create} disabled={busy} className="w-full sm:w-auto">
            {ar ? "إنشاء التصريح المسبق" : "Créer la déclaration préalable"}
          </Button>
        )}
      </div>

      {declaration && (
        <div className="space-y-3 rounded-xl border border-border p-3">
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
                <SelectTrigger>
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
                    {formatDate(h.createdAt)} · {h.fromStatus ? `${label(h.fromStatus as PreDeclarationStatus)} → ` : ""}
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

      <AlertDialog open={!!pendingStatus} onOpenChange={(o) => { if (!o) { setPendingStatus(null); setReason(""); setNote(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ar ? "تأكيد تغيير الحالة" : "Confirmer le changement de statut"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingStatus ? label(pendingStatus.to) : ""} — {ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE}.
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
