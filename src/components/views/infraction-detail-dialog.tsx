"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatMAD, formatDate, formatDateTime, daysUntil, urgencyClass, urgencyLabel } from "@/lib/format";
import {
  INFRACTION_STATUS_LABELS,
  INFRACTION_TRANSITIONS,
  INFRACTION_TYPES,
  INFRACTION_TYPE_LABELS,
  TASRIH_STATUS_LABELS,
  type InfractionStatus,
  type InfractionType,
  type TasrihStatus,
  clientDisplayName,
} from "@/lib/infractions";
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
        toast.error("Dossier introuvable");
        onClose();
      }
    } catch {
      if (!signal?.cancelled) toast.error("Erreur de chargement");
    }
  }, [initial.id, onClose]);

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
      toast.error(d.error || "Action impossible");
      return null;
    } catch {
      toast.error("Erreur réseau");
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
          <div className="space-y-3 py-6" role="status" aria-busy="true" aria-label="Chargement du dossier">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const status = INFRACTION_STATUS_LABELS[data.status as InfractionStatus] || data.status;
  const typeLabel = INFRACTION_TYPE_LABELS[data.type as InfractionType] || data.type;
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
            Dossier d'infraction — véhicule, conducteur, contrat, Tasrih Saeq, documents et paiement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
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
                  <p className="h-data-1">Correspondance à confirmer</p>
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
                          if (r) toast.success("Contrat rattaché");
                        }}
                      >
                        <AppIcon name="document-signed" size="sm" className="me-1.5" /> Confirmer le contrat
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
                <AppIcon name="mileage" size="sm" /> Informations générales
              </p>
              {can("edit") && (
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => setShowEdit(true)}>
                  <AppIcon name="edit" size="sm" /> Modifier
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="h-eyebrow">Date / heure</p>
                <p className="h-data-2 mt-1 tabular-nums">{formatDateTime(data.offenseDate)}</p>
              </div>
              <div>
                <p className="h-eyebrow">Lieu</p>
                <p className="h-data-2 mt-1">{data.offenseLocation || "—"}</p>
              </div>
              <div>
                <p className="h-eyebrow">Échéance</p>
                <p className="h-data-2 mt-1 flex items-center gap-2">
                  <span className="tabular-nums">{data.dueDate ? formatDate(data.dueDate) : "—"}</span>
                  {data.dueDate && open && days !== null && (
                    <StatusBadge tone={urgencyClass(days).replace("tone-", "") as StatusTone} label={urgencyLabel(days)} />
                  )}
                </p>
              </div>
            </div>
            {data.description && (
              <div className="mt-3">
                <p className="h-eyebrow">Description</p>
                <p className="h-data-2 mt-1 font-normal leading-relaxed text-ink-mute">{data.description}</p>
              </div>
            )}
            {data.notes && (
              <div className="mt-3">
                <p className="h-eyebrow">Notes internes</p>
                <p className="h-data-2 mt-1 font-normal leading-relaxed text-ink-mute">{data.notes}</p>
              </div>
            )}
          </Card>

          {/* ===== Véhicule ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="vehicle" size="sm" /> Véhicule
              </p>
              <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onNavigate?.("vehicles")}>
                <AppIcon name="external-link" size="sm" /> Ouvrir la flotte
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
                <AppIcon name="client" size="sm" /> Conducteur
              </p>
              {data.driverClient && (
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onNavigate?.("clients")}>
                  <AppIcon name="external-link" size="sm" /> Ouvrir la fiche
                </Button>
              )}
            </div>
            {data.driverClient ? (
              <div className="space-y-1">
                <p className="h-data-1">{clientDisplayName(data.driverClient)}</p>
                <p className="h-meta flex flex-wrap items-center gap-x-2 text-muted-foreground">
                  {data.driverClient.cin && <span>CIN : {data.driverClient.cin}</span>}
                  {data.driverClient.licenseNumber && (
                    <span>
                      Permis : {data.driverClient.licenseNumber}
                      {data.driverClient.licenseExpiryDate && ` (exp. ${formatDate(data.driverClient.licenseExpiryDate)})`}
                    </span>
                  )}
                  {data.driverClient.phone && <span>{data.driverClient.phone}</span>}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="infraction-driver-select">Conducteur à identifier</Label>
                  <Select value={driverId} onValueChange={setDriverId} disabled={!can("edit") || !open}>
                    <SelectTrigger id="infraction-driver-select"><SelectValue placeholder="Sélectionner le client conducteur..." /></SelectTrigger>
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
                    Identifier
                  </Button>
                )}
              </div>
            )}
          </Card>

          {/* ===== Contrat ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="document" size="sm" /> Contrat (réservation)
              </p>
              {data.reservation && (
                <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => onNavigate?.("reservations")}>
                  <AppIcon name="external-link" size="sm" /> Ouvrir le contrat
                </Button>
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
                    Détacher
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
                <AppIcon name="document-signed" size="sm" /> Déclaration Tasrih Saeq
              </p>
              {tasrih && (
                <StatusBadge tone={TASRIH_STATUS_TONE[tasrih.status] ?? "neutral"} label={TASRIH_STATUS_LABELS[tasrih.status as TasrihStatus] || tasrih.status} />
              )}
            </div>

            <p className="h-meta text-muted-foreground">
              Workflow semi-manuel : les données sont préparées, la déclaration est effectuée
              sur le portail officiel par l'utilisateur, puis confirmée ici.
            </p>

            {/* Données préparées */}
            {preparedData && (
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-surface-card p-3 sm:grid-cols-3">
                <PreparedField label="Véhicule" value={preparedData.vehicle} />
                <PreparedField label="Plaque" value={preparedData.plate} />
                <PreparedField label="Conducteur" value={preparedData.driverFullName} />
                <PreparedField label="CIN" value={preparedData.driverCin || "—"} />
                <PreparedField label="Permis" value={preparedData.licenseNumber || "—"} />
                <PreparedField label="Infraction du" value={formatDate(preparedData.offenseDate)} />
              </div>
            )}

            {/* Déclaration effectuée */}
            {tasrih?.status === "DECLARED" && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-success/5 p-3 dark:bg-success/15">
                <AppIcon name="success" tone="success" size="sm" />
                <span className="h-data-2">Déclarée le {tasrih.declaredAt ? formatDate(tasrih.declaredAt) : "—"}</span>
                {tasrih.reference && <span className="h-ref">{tasrih.reference}</span>}
                <span className="h-meta text-muted-foreground">
                  Preuve de déclaration : section Documents (type « Preuve de déclaration »).
                </span>
              </div>
            )}

            {/* Actions */}
            <div className="mt-3 flex flex-wrap gap-2">
              {tasrih?.status === "PENDING" && can("prepareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-info-solid text-on-info hover:bg-info-solid/85" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "prepare" }, "Données de déclaration préparées")}>
                  <AppIcon name="checklist" size="sm" /> Préparer la déclaration
                </Button>
              )}
              {tasrih?.status === "PREPARED" && can("declareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-success-solid text-on-success hover:bg-success-solid/90" onClick={() => setShowDeclare(true)}>
                  <AppIcon name="success" size="sm" /> Marquer comme déclaré
                </Button>
              )}
              {(!tasrih || tasrih.status === "PENDING") && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "exempt" }, "Marquée comme non requise")}>
                  <AppIcon name="error" size="sm" /> Non requise
                </Button>
              )}
              {tasrih && tasrih.status !== "DECLARED" && tasrih.status !== "CANCELLED" && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5 text-muted-foreground" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "cancel" }, "Déclaration annulée")}>
                  <AppIcon name="error" size="sm" /> Annuler
                </Button>
              )}
              <a
                href="https://www.narsa.ma"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-surface-card px-3 py-2 text-xs font-medium transition-colors hover:bg-surface-card-hover"
              >
                <AppIcon name="external-link" size="sm" /> Ouvrir Tasrih Saeq (portail officiel)
              </a>
            </div>
          </Card>

          {/* ===== Documents (phase 3 — stockage privé, URL signées) ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <AppIcon name="document" size="sm" /> Documents et pièces (dossier + fiche conducteur)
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
                <AppIcon name="bank" size="sm" /> Paiement
              </p>
              {can("recordPayment") && open && (
                <Button size="sm" className="gap-1.5" onClick={() => setShowPayment(true)}>
                  <AppIcon name="bank" size="sm" /> Enregistrer un paiement
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="h-eyebrow">Montant</p>
                <p className="h-amount-md mt-1.5">{formatMAD(data.amount)}</p>
              </div>
              <div>
                <p className="h-eyebrow">Payé</p>
                <p className="h-amount-md mt-1.5 text-success">{formatMAD(data.amountPaid)}</p>
              </div>
              <div>
                <p className="h-eyebrow">Reste</p>
                <p className={cn("h-amount-md mt-1.5", remaining > 0 ? "text-warning" : "text-success")}>{formatMAD(Math.max(0, remaining))}</p>
              </div>
              <div>
                <p className="h-eyebrow">Dernier paiement</p>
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
              <AppIcon name="history" size="sm" /> Historique du dossier
            </p>
            {history.length === 0 ? (
              <p className="h-meta text-muted-foreground">Aucune action enregistrée.</p>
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
                <span className="h-meta text-muted-foreground">Passer à :</span>
                {transitions.map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    variant={t === "PAID" ? "brand" : "outline"}
                    className={cn(t === "PAID" && "bg-success-solid text-on-success hover:bg-success-solid/90")}
                    onClick={() => act("PATCH", `/api/infractions/${data.id}/status`, { status: t }, "Statut mis à jour")}
                  >
                    {INFRACTION_STATUS_LABELS[t]}
                  </Button>
                ))}
              </div>
            )}
            <Button variant="ghost" size="sm" className="ms-auto" onClick={onClose}>
              Fermer
            </Button>
          </div>
        )}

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
        toast.success("Déclaration Tasrih confirmée");
        onDone(true);
      } else {
        const err = await res.json();
        toast.error(err.error || "Échec de la confirmation");
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent className="max-w-md w-[95vw] sm:w-auto">
        <DialogHeader>
          <DialogTitle>Marquer comme déclaré</DialogTitle>
          <DialogDescription>
            Confirmez la déclaration effectuée sur le portail Tasrih Saeq (NARSA).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-reference">Référence de la déclaration</Label>
            <Input id="tasrih-declare-reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° reçu du portail (facultatif)" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-date">Date de la déclaration</Label>
            <Input type="date" id="tasrih-declare-date" value={declaredAt} onChange={(e) => setDeclaredAt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-declare-notes">Notes</Label>
            <Textarea id="tasrih-declare-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Observations..." />
          </div>
          <p className="h-meta text-muted-foreground">
            Preuve de déclaration : téléversez-la ensuite dans la section « Documents et pièces »
            (type « Preuve de déclaration ») — stockage privé, consultable par lien signé.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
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
        toast.error(err.error || "Paiement impossible");
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent className="max-w-md w-[95vw] sm:w-auto">
        <DialogHeader>
          <DialogTitle>Enregistrer un paiement</DialogTitle>
          <DialogDescription>
            Reste à encaisser : {formatMAD(remaining)}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payment-amount">Montant (MAD)</Label>
              <Input type="number" inputMode="decimal" min="1" max={remaining} id="payment-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payment-method">Méthode</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger id="payment-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Espèces</SelectItem>
                  <SelectItem value="card">Carte</SelectItem>
                  <SelectItem value="cheque">Chèque</SelectItem>
                  <SelectItem value="bank_transfer">Virement</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment-reference">Référence / preuve</Label>
            <Input id="payment-reference" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de recu, référence de paiement..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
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
        toast.success("Dossier modifié");
        onDone(true);
      } else {
        const err = await res.json();
        toast.error(err.error || "Modification impossible");
        onDone(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent className="max-w-lg max-h-[90vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>Modifier le dossier</DialogTitle>
          <DialogDescription>{i.reference}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-type">Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="infraction-edit-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INFRACTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{INFRACTION_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-amount">Montant (MAD)</Label>
              <Input type="number" inputMode="decimal" min="0" id="infraction-edit-amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-offenseDate">Date / heure</Label>
              <Input type="datetime-local" id="infraction-edit-offenseDate" value={offenseDate} onChange={(e) => setOffenseDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="infraction-edit-dueDate">Échéance</Label>
              <Input type="date" id="infraction-edit-dueDate" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="infraction-edit-location">Lieu</Label>
            <Input id="infraction-edit-location" value={offenseLocation} onChange={(e) => setOffenseLocation(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="infraction-edit-description">Description</Label>
            <Textarea id="infraction-edit-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="infraction-edit-notes">Notes internes</Label>
            <Textarea id="infraction-edit-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
          <Button onClick={submit} disabled={saving} aria-busy={saving}>
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
