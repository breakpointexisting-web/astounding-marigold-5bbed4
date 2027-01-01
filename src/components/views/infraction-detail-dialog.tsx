"use client";

import { TrashDossierButton } from "@/components/shared/dossier-trash";

import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormSection } from "@/components/ui/form-section";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate, formatDateTime, daysUntil, urgencyClass } from "@/lib/format";
import {
  INFRACTION_TRANSITIONS,
  INFRACTION_TYPES,
  TASRIH_STATUS_LABELS,
  type InfractionStatus,
  type TasrihStatus,
  clientDisplayName,
} from "@/lib/infractions";
import { infractionDueLabel, infractionStatusLabel, infractionTypeLabel } from "@/lib/infraction-labels";
import "./infractions-redesign.css";
import { TasrihDocumentsSection } from "@/components/views/tasrih-documents-section";
import { toast } from "@/lib/sonner-util";

import { AppIcon } from "@/components/shared/app-icon";
import { StatusBadge } from "@/components/shared/badges";
import type { StatusTone } from "@/components/shared/icon-tile";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { Skeleton } from "@/components/ui/skeleton";

type Tab =
  | "dashboard"
  | "vehicles"
  | "reservations"
  | "calendar"
  | "maintenance"
  | "clients"
  | "invoices"
  | "blacklist"
  | "settings"
  | "audit"
  | "infractions";

/**
 * Phase 3 — les pièces du dossier ne transitent PLUS par ce dialogue :
 * aucune Data URL, aucune URL de stockage. La section sécurisée
 * (TasrihDocumentsSection) liste les métadonnées et ouvre des URL signées
 * de 60 s au clic sur « Voir ».
 */
interface InfractionDetail {
  id: string;
  reference: string;
  status: string;
  deletedAt?: string | null;
  type: string;
  description?: string | null;
  offenseDate: string;
  offenseLocation?: string | null;
  amount: number;
  amountPaid: number;
  paymentMethod?: string | null;
  paidAt?: string | null;
  paymentReference?: string | null;
  dueDate?: string | null;
  notes?: string | null;
  vehicleId: string;
  driverClientId?: string | null;
  reservationId?: string | null;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    plate: string;
    year: number;
    color?: string | null;
    vin?: string | null;
    mileage?: number | null;
    category?: { id: string; name: string } | null;
  };
  driverClient?: {
    id: string;
    type: string;
    firstName: string;
    lastName: string;
    companyName?: string | null;
    cin?: string | null;
    phone?: string | null;
    email?: string | null;
    licenseNumber?: string | null;
    licenseExpiryDate?: string | null;
  } | null;
  reservation?: {
    id: string;
    reference: string;
    startDate: string;
    endDate: string;
    status: string;
    totalTTC: number;
    client?: { id: string; type: string; firstName: string; lastName: string; companyName?: string | null } | null;
  } | null;
  tasrihDeclaration?: {
    id: string;
    status: string;
    preparedAt?: string | null;
    preparedData?: string | null;
    declaredAt?: string | null;
    reference?: string | null;
    notes?: string | null;
    proofDocumentId?: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

interface HistoryEntry {
  id: string;
  action: string;
  details?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  createdAt: string;
}

/* Statuts → tons du `StatusBadge` unique (phase 4, étape 10).
   Dérivés des mappings `*_STATUS_COLORS` (`lib/infractions.ts`,
   intouchable) : warning → warning, info → info, destructive → danger,
   success → success, muted → neutral. Valeurs affichées identiques. */
const INFRACTION_STATUS_TONE: Record<string, StatusTone> = {
  NEW: "warning",
  DRIVER_IDENTIFICATION: "warning",
  TASRIH_PENDING: "info",
  TASRIH_DECLARED: "info",
  IN_REVIEW: "info",
  CONTESTED: "danger",
  PAYMENT_PENDING: "warning",
  PAID: "success",
  CLOSED: "neutral",
  CANCELLED: "neutral",
};
const TASRIH_STATUS_TONE: Record<string, StatusTone> = {
  NOT_REQUIRED: "neutral",
  PENDING: "warning",
  PREPARED: "info",
  DECLARED: "success",
  FAILED: "danger",
  CANCELLED: "neutral",
};

export function InfractionDetailDialog({
  initial,
  role,
  onClose,
  onChanged,
  onNavigate,
}: {
  initial: { id: string; driverClientId?: string | null };
  role: string;
  onClose: () => void;
  onChanged: () => void;
  onNavigate?: (tab: Tab) => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [data, setData] = useState<InfractionDetail | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [clients, setClients] = useState<any[]>([]);

  // Sous-dialogues / états
  const [showDeclare, setShowDeclare] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [driverId, setDriverId] = useState<string>(initial.driverClientId ?? "");
  const [contractState, setContractState] = useState<{
    loading: boolean;
    candidates: any[];
    chosen: string;
  } | null>(null);

  const can = useCallback(
    (action: string) => {
      if (role === "admin") return true;
      if (role === "agent")
        return ["edit", "changeStatus", "confirmContract", "prepareTasrih", "declareTasrih", "uploadDocument"].includes(action);
      if (role === "comptable") return action === "recordPayment";
      return false;
    },
    [role]
  );

  const load = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch(`/api/infractions/${initial.id}`);
      if (signal?.cancelled) return;
      if (res.ok) {
        const d = await res.json();
        if (signal?.cancelled) return;
        setData(d.infraction);
        setHistory(d.history || []);
      } else {
        toast.error(trUi("message.dossier_introuvable"));
        onClose();
      }
    } catch {
      if (!signal?.cancelled) toast.error(trUi("message.erreur_de_chargement"));
    }
  }, [initial.id, onClose, trUi]);

  useEffect(() => {
    const signal = { cancelled: false };
    void (async () => {
      await load(signal);
      try {
        const res = await fetch("/api/clients");
        if (!signal.cancelled && res.ok) setClients(await res.json());
      } catch {}
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [load]);

  // Chargement des candidats contrat quand le dossier n'en a pas
  // (« Correspondance à confirmer » — jamais d'auto-attribution si > 1).
  const dataId = data?.id;
  const dataReservationId = data?.reservationId;
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (dataId && !dataReservationId) {
        try {
          const res = await fetch(`/api/infractions/${dataId}/contract`);
          if (!cancelled && res.ok) {
            const d = await res.json();
            setContractState({ loading: false, candidates: d.candidates || [], chosen: "" });
          }
        } catch {}
      } else if (dataId) {
        await Promise.resolve();
        if (!cancelled) setContractState(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dataId, dataReservationId]);

  const act = async (method: string, path: string, body?: any, okMsg?: string) => {
    try {
      const res = await fetch(path, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        if (okMsg) toast.success(okMsg);
        await load();
        onChanged();
        return d;
      }
      toast.error(localizeApiError(d.error, lang) || trUi("message.action_impossible"));
      return null;
    } catch {
      toast.error(trUi("message.erreur_reseau"));
      return null;
    }
  };

  if (!data) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-3xl w-[95vw] sm:w-auto">
          {/* Titre masqué : le titre visible (la référence du dossier) n'est
              connu qu'une fois les données chargées ; ce titre sr-only donne
              son nom accessible au dialogue pendant le chargement. */}
          <DialogTitle className="sr-only">Dossier d&apos;infraction</DialogTitle>
          <div className="space-y-3 py-6" role="status" aria-busy="true" aria-label={trUi("ui.chargement_du_dossier")}>
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const status = infractionStatusLabel(data.status, lang);
  const typeLabel = infractionTypeLabel(data.type, lang);
  const tasrih = data.tasrihDeclaration;
  const remaining = data.amount - data.amountPaid;
  const open = !["CLOSED", "CANCELLED", "PAID"].includes(data.status);
  const days = data.dueDate ? daysUntil(data.dueDate) : null;
  const transitions = (INFRACTION_TRANSITIONS[data.status as InfractionStatus] || []).filter(
    (t) =>
      (t !== "CLOSED" || can("close")) &&
      (t !== "CANCELLED" || can("cancel")) &&
      (t !== "PAID" || data.amountPaid >= data.amount)
  );
  const preparedData = tasrih?.preparedData ? JSON.parse(tasrih.preparedData) : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-xl">{data.reference}</DialogTitle>
            <StatusBadge tone={INFRACTION_STATUS_TONE[data.status] ?? "neutral"} label={status} />
            <StatusBadge tone="neutral" dot={false} label={typeLabel} />
          </div>
          <DialogDescription>
            {trUi("ui.dossier_d_infraction_vehicule_conducteur_contrat_tasrih_saeq")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <section className="infraction-detail-summary" aria-labelledby="infraction-detail-summary-title">
            <h3 id="infraction-detail-summary-title">{lang === "ar" ? "ملخص الملف" : "Résumé du dossier"}</h3>
            <div><p>{trUi("ui.montant")} <strong>{formatMAD(data.amount)}</strong></p><p>{trUi("ui.paye")} <strong>{formatMAD(data.amountPaid)}</strong></p><p>{trUi("ui.reste")} <strong>{formatMAD(Math.max(0, remaining))}</strong></p></div>
            <p>{lang === "ar" ? "النقاط والعقوبات الإضافية والمرجع القانوني غير متاحة كبيانات منظمة." : "Points, sanctions complémentaires et référence légale indisponibles sous forme structurée."}</p>
          </section>
          {/* ===== Correspondance à confirmer ===== */}
          {!data.reservationId && contractState && (
            /* Piege 3 (coordinateur) : la regle globale non layeree
               data-slot card background-color ecrase tout bg passe a Card :
               le bandeau rendait blanc. Div au rendu Card identique (filet,
               ombre, rayon) + teinte warning appliquee ; globals.css intouche. */
            <div className="rounded-card border border-border bg-warning-bg p-4 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:bg-warning/15 dark:shadow-none">
              <div className="flex items-start gap-2">
                <AppIcon name="warning" tone="warning" size="sm" className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="h-data-1">{trUi("ui.correspondance_a_confirmer")}</p>
                  <p className="h-meta mt-1 text-muted-foreground">
                    {contractState.candidates.length === 0
                      ? "Aucun contrat ne recouvre la date de l'infraction pour ce véhicule."
                      : `${contractState.candidates.length} contrats recouvrent la date de l'infraction — choisissez le contrat exact (aucune attribution automatique).`}
                  </p>
                  {contractState.candidates.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {contractState.candidates.map((c: any) => (
                        <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-lg p-3 has-[:checked]:bg-surface-hover">
                          <input
                            type="radio"
                            name="contract-choice"
                            checked={contractState.chosen === c.id}
                            onChange={() => setContractState((s) => s && { ...s, chosen: c.id })}
                            className="accent-current"
                          />
                          <span className="h-ref">{c.reference}</span>
                          <span className="h-meta flex items-center gap-1 text-muted-foreground">
                            {formatDate(c.startDate)} <AppIcon name="arrow-right" tone="neutral" size="sm" /> {formatDate(c.endDate)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  {contractState.candidates.length > 0 && can("confirmContract") && (
                    <div className="mt-3">
                      <Button
                        size="sm"
                        disabled={!contractState.chosen}
                        onClick={async () => {
                          const r = await act("POST", `/api/infractions/${data.id}/contract`, {
                            reservationId: contractState.chosen,
                          });
                          if (r) toast.success(trUi("message.contrat_rattache"));
                        }}
                      >
                        <AppIcon name="document-signed" size="sm" className="me-1.5" /> {trUi("ui.confirmer_le_contrat")}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===== Infos générales ===== */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="mileage" size="sm" /> {trUi("ui.informations_generales")}
              </p>
              {can("edit") && (
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setShowEdit(true)}>
                  <AppIcon name="edit" size="sm" /> {trUi("common.edit")}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="h-eyebrow">{trUi("ui.date_heure")}</p>
                <p className="h-data-2 mt-1 tabular-nums">{formatDateTime(data.offenseDate)}</p>
              </div>
              <div>
                <p className="h-eyebrow">{trUi("ui.lieu")}</p>
                <p className="h-data-2 mt-1">{data.offenseLocation || "—"}</p>
              </div>
              <div>
                <p className="h-eyebrow">{trUi("ui.echeance")}</p>
                <p className="h-data-2 mt-1 flex items-center gap-2">
                  <span className="tabular-nums">{data.dueDate ? formatDate(data.dueDate) : "—"}</span>
                  {data.dueDate && open && days !== null && (
                    <StatusBadge tone={urgencyClass(days).replace("tone-", "") as StatusTone} label={infractionDueLabel(days, lang)} />
                  )}
                </p>
              </div>
            </div>
            {data.description && (
              <div className="mt-3">
                <p className="h-eyebrow">{trUi("ui.description")}</p>
                <p className="h-data-2 mt-1 font-normal leading-relaxed text-ink-mute">{data.description}</p>
              </div>
            )}
            {data.notes && (
              <div className="mt-3">
                <p className="h-eyebrow">{trUi("ui.notes_internes")}</p>
                <p className="h-data-2 mt-1 font-normal leading-relaxed text-ink-mute">{data.notes}</p>
              </div>
            )}
          </Card>

          {/* ===== Véhicule ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="vehicle" size="sm" /> {trUi("ui.vehicule")}
              </p>
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onNavigate?.("vehicles")}>
                <AppIcon name="external-link" size="sm" /> {trUi("ui.ouvrir_la_flotte")}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="h-data-1">{data.vehicle.brand} {data.vehicle.model}</span>
              <PlateBadge plate={data.vehicle.plate} compact />
              <span className="h-meta text-muted-foreground">
                {data.vehicle.year}{data.vehicle.color ? ` · ${data.vehicle.color}` : ""}
                {data.vehicle.category ? ` · ${data.vehicle.category.name}` : ""}
              </span>
            </div>
          </Card>

          {/* ===== Conducteur ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="client" size="sm" /> {trUi("ui.conducteur")}
              </p>
              {data.driverClient && (
                <Button asChild variant="ghost" size="sm" className="gap-1.5"><a href={`/?tab=clients&client=${encodeURIComponent(data.driverClient.id)}`}>
                  <AppIcon name="external-link" size="sm" /> {trUi("ui.ouvrir_la_fiche")}
                </a></Button>
              )}
            </div>
            {data.driverClient ? (
              <div className="space-y-1">
                <p className="h-data-1">{clientDisplayName(data.driverClient)}</p>
                <p className="h-meta flex flex-wrap items-center gap-x-2 text-muted-foreground">
                  {data.driverClient.cin && <span>{trUi("ui.cin")} {data.driverClient.cin}</span>}
                  {data.driverClient.licenseNumber && (
                    <span>
                      {trUi("ui.permis")} {data.driverClient.licenseNumber}
                      {data.driverClient.licenseExpiryDate && ` (exp. ${formatDate(data.driverClient.licenseExpiryDate)})`}
                    </span>
                  )}
                  {data.driverClient.phone && <span>{data.driverClient.phone}</span>}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="infraction-driver-select">{trUi("ui.conducteur_a_identifier")}</Label>
                  <Select value={driverId} onValueChange={setDriverId} disabled={!can("edit") || !open}>
                    <SelectTrigger id="infraction-driver-select"><SelectValue placeholder={trUi("ui.selectionner_le_client_conducteur")} /></SelectTrigger>
                    <SelectContent>
                      {clients.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{clientDisplayName(c)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {can("edit") && open && (
                  <Button
                    size="sm"
                    disabled={!driverId}
                    onClick={() => act("PATCH", `/api/infractions/${data.id}`, { driverClientId: driverId }, "Conducteur identifié")}
                  >
                    {trUi("ui.identifier")}
                  </Button>
                )}
              </div>
            )}
          </Card>

          {/* ===== Contrat ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="document" size="sm" /> {trUi("ui.contrat_reservation")}
              </p>
              {data.reservation && (
                <Button asChild variant="ghost" size="sm" className="gap-1.5"><a href={`/?tab=reservations&reservation=${encodeURIComponent(data.reservation.id)}`}>
                  <AppIcon name="external-link" size="sm" /> {trUi("ui.ouvrir_le_contrat")}
                </a></Button>
              )}
            </div>
            {data.reservation ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="h-ref">{data.reservation.reference}</span>
                <span className="h-meta flex items-center gap-1 text-muted-foreground">
                  {formatDate(data.reservation.startDate)} <AppIcon name="arrow-right" tone="neutral" size="sm" /> {formatDate(data.reservation.endDate)}
                </span>
                <span className="h-meta text-muted-foreground">· {formatMAD(data.reservation.totalTTC)}</span>
                {can("confirmContract") && open && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ms-auto"
                    onClick={() => act("POST", `/api/infractions/${data.id}/contract`, { reservationId: null }, "Contrat détaché")}
                  >
                    {trUi("ui.detacher")}
                  </Button>
                )}
              </div>
            ) : (
              <p className="h-meta text-muted-foreground">
                {contractState && contractState.candidates.length > 0
                  ? "En attente de confirmation (voir le bandeau « Correspondance à confirmer »)."
                  : "Aucun contrat détecté pour cette date — le contrat pourra être rattaché manuellement."}
              </p>
            )}
          </Card>

          {/* ===== Tasrih Saeq ===== */}
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="document-signed" size="sm" /> {trUi("ui.declaration_tasrih_saeq")}
              </p>
              {tasrih && (
                <StatusBadge tone={TASRIH_STATUS_TONE[tasrih.status] ?? "neutral"} label={TASRIH_STATUS_LABELS[tasrih.status as TasrihStatus] || tasrih.status} />
              )}
            </div>

            <p className="h-meta text-muted-foreground">
              {trUi("ui.workflow_semi_manuel_les_donnees_sont_preparees_la_declarati")}
            </p>

            {/* Données préparées */}
            {preparedData && (
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-surface-card p-3 sm:grid-cols-3">
                <PreparedField label={trUi("ui.vehicule")} value={preparedData.vehicle} />
                <PreparedField label={trUi("ui.plaque")} value={preparedData.plate} />
                <PreparedField label={trUi("ui.conducteur")} value={preparedData.driverFullName} />
                <PreparedField label="CIN" value={preparedData.driverCin || "—"} />
                <PreparedField label={trUi("reservation.second_driver.license")} value={preparedData.licenseNumber || "—"} />
                <PreparedField label={trUi("ui.infraction_du")} value={formatDate(preparedData.offenseDate)} />
              </div>
            )}

            {/* Déclaration effectuée */}
            {tasrih?.status === "DECLARED" && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-success/5 p-3 dark:bg-success/15">
                <AppIcon name="success" tone="success" size="sm" />
                <span className="h-data-2">{trUi("ui.declaree_le")} {tasrih.declaredAt ? formatDate(tasrih.declaredAt) : "—"}</span>
                {tasrih.reference && <span className="h-ref">{tasrih.reference}</span>}
                <span className="h-meta text-muted-foreground">
                  {trUi("ui.preuve_de_declaration_section_documents_type_preuve_de_decla")}
                </span>
              </div>
            )}

            {/* Actions */}
            <div className="mt-3 flex flex-wrap gap-2">
              {tasrih?.status === "PENDING" && can("prepareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-info-solid text-on-info hover:bg-info-solid/85" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "prepare" }, "Données de déclaration préparées")}>
                  <AppIcon name="checklist" size="sm" /> {trUi("ui.preparer_la_declaration")}
                </Button>
              )}
              {tasrih?.status === "PREPARED" && can("declareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-success-solid text-on-success hover:bg-success-solid/90" onClick={() => setShowDeclare(true)}>
                  <AppIcon name="success" size="sm" /> {trUi("ui.marquer_comme_declare")}
                </Button>
              )}
              {(!tasrih || tasrih.status === "PENDING") && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "exempt" }, "Marquée comme non requise")}>
                  <AppIcon name="error" size="sm" /> {trUi("ui.non_requise")}
                </Button>
              )}
              {tasrih && tasrih.status !== "DECLARED" && tasrih.status !== "CANCELLED" && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5 text-muted-foreground" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "cancel" }, "Déclaration annulée")}>
                  <AppIcon name="error" size="sm" /> {trUi("common.cancel")}
                </Button>
              )}
              <a
                href="https://www.narsa.ma"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-surface-card px-3 py-2 text-xs font-medium transition-colors hover:bg-surface-card-hover"
              >
                <AppIcon name="external-link" size="sm" /> {trUi("ui.ouvrir_tasrih_saeq_portail_officiel")}
              </a>
            </div>
          </Card>

          {/* ===== Documents (phase 3 — stockage privé, URL signées) ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="document" size="sm" /> {trUi("ui.documents_et_pieces_dossier_fiche_conducteur")}
              </p>
            </div>
            <TasrihDocumentsSection
              scope={{
                infractionId: data.id,
                clientId: data.driverClientId ?? undefined,
              }}
              checklistMode="driverDeclaration"
              hasContract={!!data.reservationId}
              allowBundle
              role={role}
            />
          </Card>

          {/* ===== Paiement ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="bank" size="sm" /> {trUi("ui.paiement")}
              </p>
              {can("recordPayment") && open && (
                <Button size="sm" className="gap-1.5" onClick={() => setShowPayment(true)}>
                  <AppIcon name="bank" size="sm" /> {trUi("ui.enregistrer_un_paiement")}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="h-eyebrow">{trUi("ui.montant")}</p>
                <p className="h-amount-md mt-1.5">{formatMAD(data.amount)}</p>
              </div>
              <div>
                <p className="h-eyebrow">{trUi("ui.paye")}</p>
                <p className="h-amount-md mt-1.5 text-success">{formatMAD(data.amountPaid)}</p>
              </div>
              <div>
                <p className="h-eyebrow">{trUi("ui.reste")}</p>
                <p className={cn("h-amount-md mt-1.5", remaining > 0 ? "text-warning" : "text-success")}>{formatMAD(Math.max(0, remaining))}</p>
              </div>
              <div>
                <p className="h-eyebrow">{trUi("ui.dernier_paiement")}</p>
                <p className="h-data-2 mt-1.5">
                  {data.paidAt ? formatDate(data.paidAt) : "—"}
                  {data.paymentReference && <span className="text-muted-foreground"> · {data.paymentReference}</span>}
                </p>
              </div>
            </div>
          </Card>

          {/* ===== Historique ===== */}
          <Card className="p-4">
            <p className="h-eyebrow mb-3 flex items-center gap-1.5">
              <AppIcon name="history" size="sm" /> {trUi("ui.historique_du_dossier")}
            </p>
            {history.length === 0 ? (
              <p className="h-meta text-muted-foreground">{trUi("ui.aucune_action_enregistree")}</p>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="flex items-start gap-3 pb-2 last:pb-0">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-subtle" />
                    <div className="min-w-0 flex-1">
                      <p className="h-data-2 font-medium">{h.details || h.action}</p>
                      <p className="h-meta text-muted-foreground">
                        {formatDateTime(h.createdAt)}
                        {h.userName ? ` · ${h.userName}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* ===== Actions de statut ===== */}
        {open && (
          <div className="flex flex-wrap items-center gap-2 pt-3">
            {can("changeStatus") && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-meta text-muted-foreground">{trUi("ui.passer_a")}</span>
                {transitions.map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    variant={t === "PAID" ? "brand" : "outline"}
                    className={cn(t === "PAID" && "bg-success-solid text-on-success hover:bg-success-solid/90")}
                    onClick={() => act("PATCH", `/api/infractions/${data.id}/status`, { status: t }, "Statut mis à jour")}
                  >
                    {infractionStatusLabel(t, lang)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
          {role === "admin" && !data.deletedAt && <TrashDossierButton module="infractions" id={data.id}
            onMoved={() => { onClose(); onChanged(); }} />}
          <Button variant="ghost" size="sm" className="ms-auto" onClick={onClose}>{trUi("common.close")}</Button>
        </div>

        {/* Sous-dialogues */}
        {showDeclare && (
          <TasrihDeclareDialog
            infraction={data}
            onDone={(ok) => {
              setShowDeclare(false);
              if (ok) {
                load();
                onChanged();
              }
            }}
          />
        )}
        {showPayment && (
          <PaymentDialog
            infraction={data}
            onDone={(ok) => {
              setShowPayment(false);
              if (ok) {
                load();
                onChanged();
              }
            }}
          />
        )}
        {showEdit && (
          <EditDialog
            infraction={data}
            onDone={(ok) => {
              setShowEdit(false);
              if (ok) {
                load();
                onChanged();
              }
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PreparedField({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <p className="h-eyebrow">{label}</p>
      <p className="h-data-2 mt-1 truncate">{value || "—"}</p>
    </div>
  );
}

function TasrihDeclareDialog({
  infraction,
  onDone,
}: {
  infraction: InfractionDetail;
  onDone: (ok: boolean) => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [reference, setReference] = useState("");
  const [declaredAt, setDeclaredAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/infractions/${infraction.id}/tasrih`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "declare",
          reference: reference || null,
          declaredAt: new Date(declaredAt).toISOString(),
          notes: notes || null,
        }),
      });
      if (res.ok) {
        toast.success(trUi("message.declaration_tasrih_confirmee"));
        onDone(true);
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.echec_de_la_confirmation"));
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent layout="sections" className="max-w-md w-[95vw] sm:w-auto">
        <DialogHeader>
          <DialogTitle>{trUi("ui.marquer_comme_declare")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.confirmez_la_declaration_effectuee_sur_le_portail_tasrih_sae")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormSection icon="tasrih" title={{ fr: "Déclaration", ar: "التصريح" }}>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-reference">{trUi("ui.reference_de_la_declaration")}</Label>
            <Input id="tasrih-declare-reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={trUi("ui.n_recu_du_portail_facultatif")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-date">{trUi("ui.date_de_la_declaration")}</Label>
            <Input type="date" id="tasrih-declare-date" value={declaredAt} onChange={(e) => setDeclaredAt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-notes">{trUi("ui.notes")}</Label>
            <Textarea id="tasrih-declare-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={trUi("ui.observations")} />
          </div>
          <p className="h-meta text-muted-foreground">
            {trUi("ui.preuve_de_declaration_televersez_la_ensuite_dans_la_section_")}
          </p>
          </FormSection>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>{trUi("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving} aria-busy={saving}>
            {saving ? "Confirmation..." : "Confirmer la déclaration"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  infraction,
  onDone,
}: {
  infraction: InfractionDetail;
  onDone: (ok: boolean) => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [amount, setAmount] = useState(String(infraction.amount - infraction.amountPaid));
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const remaining = infraction.amount - infraction.amountPaid;

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/infractions/${infraction.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), paymentMethod: method, reference: reference || null }),
      });
      if (res.ok) {
        const d = await res.json();
        toast.success(
          d.summary?.fullyPaid
            ? "Paiement enregistré — dossier soldé"
            : `Paiement enregistré — reste ${formatMAD(d.summary?.remaining ?? 0)}`
        );
        onDone(true);
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.paiement_impossible"));
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent layout="sections" className="max-w-md w-[95vw] sm:w-auto">
        <DialogHeader>
          <DialogTitle>{trUi("ui.enregistrer_un_paiement")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.reste_a_encaisser")} {formatMAD(remaining)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormSection icon="payment" title={{ fr: "Paiement", ar: "الدفع" }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payment-amount">{trUi("ui.montant_mad")}</Label>
              <Input type="number" inputMode="decimal" min="1" max={remaining} id="payment-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payment-method">{trUi("ui.methode")}</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger id="payment-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{trUi("ui.especes")}</SelectItem>
                  <SelectItem value="card">{trUi("ui.carte")}</SelectItem>
                  <SelectItem value="cheque">{trUi("ui.cheque")}</SelectItem>
                  <SelectItem value="bank_transfer">{trUi("ui.virement")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-reference">{trUi("ui.reference_preuve")}</Label>
            <Input id="payment-reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={trUi("ui.n_de_recu_reference_de_paiement")} />
          </div>
          </FormSection>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>{trUi("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving} aria-busy={saving}>
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({
  infraction: i,
  onDone,
}: {
  infraction: InfractionDetail;
  onDone: (ok: boolean) => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [type, setType] = useState(i.type);
  const [description, setDescription] = useState(i.description || "");
  const [offenseDate, setOffenseDate] = useState(i.offenseDate.slice(0, 16));
  const [offenseLocation, setOffenseLocation] = useState(i.offenseLocation || "");
  const [amount, setAmount] = useState(String(i.amount));
  const [dueDate, setDueDate] = useState(i.dueDate ? i.dueDate.slice(0, 10) : "");
  const [notes, setNotes] = useState(i.notes || "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/infractions/${i.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          description: description || null,
          offenseDate: new Date(offenseDate).toISOString(),
          offenseLocation: offenseLocation || null,
          amount: Number(amount),
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          notes: notes || null,
        }),
      });
      if (res.ok) {
        toast.success(trUi("message.dossier_modifie"));
        onDone(true);
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.modification_impossible"));
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent layout="sections" className="max-w-lg max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{trUi("ui.modifier_le_dossier")}</DialogTitle>
          <DialogDescription>{i.reference}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormSection icon="infraction" title={{ fr: "Infraction", ar: "المخالفة" }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="infraction-edit-type">{trUi("ui.type")}</Label>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger id="infraction-edit-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INFRACTION_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{infractionTypeLabel(t, lang)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="infraction-edit-offenseDate">{trUi("ui.date_heure")}</Label>
                <Input type="datetime-local" id="infraction-edit-offenseDate" value={offenseDate} onChange={(e) => setOffenseDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-location">{trUi("ui.lieu")}</Label>
              <Input id="infraction-edit-location" value={offenseLocation} onChange={(e) => setOffenseLocation(e.target.value)} />
            </div>
          </FormSection>
          <FormSection icon="wallet" title={{ fr: "Montant et échéance", ar: "المبلغ والأجل" }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="infraction-edit-amount">{trUi("ui.montant_mad")}</Label>
                <Input type="number" inputMode="decimal" min="0" id="infraction-edit-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="infraction-edit-dueDate">{trUi("ui.echeance")}</Label>
                <Input type="date" id="infraction-edit-dueDate" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
            </div>
          </FormSection>
          <FormSection icon="document" title={{ fr: "Notes", ar: "ملاحظات" }}>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-description">{trUi("ui.description")}</Label>
              <Textarea id="infraction-edit-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-notes">{trUi("ui.notes_internes")}</Label>
              <Textarea id="infraction-edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
            </div>
          </FormSection>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>{trUi("common.cancel")}</Button>
          <Button onClick={submit} disabled={saving} aria-busy={saving}>
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
