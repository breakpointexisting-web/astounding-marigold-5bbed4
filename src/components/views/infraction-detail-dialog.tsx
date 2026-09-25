"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Car,
  Calendar,
  MapPin,
  FileText,
  User,
  FileCheck2,
  ExternalLink,
  Upload,
  Trash2,
  Landmark,
  ClipboardList,
  CheckCircle2,
  XCircle,
  History as HistoryIcon,
  Gauge,
  AlertTriangle,
  Pencil,
} from "lucide-react";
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
  INFRACTION_STATUS_COLORS,
  INFRACTION_TRANSITIONS,
  INFRACTION_TYPES,
  INFRACTION_TYPE_LABELS,
  TASRIH_STATUS_LABELS,
  TASRIH_STATUS_COLORS,
  INFRACTION_DOC_TYPE_LABELS,
  type InfractionStatus,
  type InfractionType,
  type TasrihStatus,
  clientDisplayName,
} from "@/lib/infractions";
import { toast } from "@/lib/sonner-util";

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

interface TasrihDoc {
  id: string;
  name: string;
  url: string;
  type: string;
}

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
    proofDocument?: TasrihDoc | null;
  } | null;
  documents: TasrihDoc[];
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

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/infractions/${initial.id}`);
      if (res.ok) {
        const d = await res.json();
        setData(d.infraction);
        setHistory(d.history || []);
      } else {
        toast.error("Dossier introuvable");
        onClose();
      }
    } catch {
      toast.error("Erreur de chargement");
    }
  }, [initial.id, onClose]);

  useEffect(() => {
    load();
    (async () => {
      try {
        const res = await fetch("/api/clients");
        if (res.ok) setClients(await res.json());
      } catch {}
    })();
  }, [load]);

  // Chargement des candidats contrat quand le dossier n'en a pas
  // (« Correspondance à confirmer » — jamais d'auto-attribution si > 1).
  const dataId = data?.id;
  const dataReservationId = data?.reservationId;
  useEffect(() => {
    if (dataId && !dataReservationId) {
      (async () => {
        try {
          const res = await fetch(`/api/infractions/${dataId}/contract`);
          if (res.ok) {
            const d = await res.json();
            setContractState({ loading: false, candidates: d.candidates || [], chosen: "" });
          }
        } catch {}
      })();
    } else if (dataId) {
      setContractState(null);
    }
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
          <div className="space-y-3 py-6">
            <Card className="h-16 animate-pulse bg-muted/40" />
            <Card className="h-16 animate-pulse bg-muted/40" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  const status = INFRACTION_STATUS_LABELS[data.status as InfractionStatus] || data.status;
  const statusColor = INFRACTION_STATUS_COLORS[data.status as InfractionStatus] || "bg-muted text-muted-foreground";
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
            <span className={cn("status-chip h-badge", statusColor)}>
              <span className="status-dot" />
              {status}
            </span>
            <span className="status-chip h-badge bg-muted text-muted-foreground">{typeLabel}</span>
          </div>
          <DialogDescription>
            Dossier d'infraction — véhicule, conducteur, contrat, Tasrih Saeq, documents et paiement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {/* ===== Correspondance à confirmer ===== */}
          {!data.reservationId && contractState && (
            <Card className="border-warning/40 bg-warning/5 p-4">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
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
                        <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 has-[:checked]:border-warning has-[:checked]:bg-warning/10">
                          <input
                            type="radio"
                            name="contract-choice"
                            checked={contractState.chosen === c.id}
                            onChange={() => setContractState((s) => s && { ...s, chosen: c.id })}
                            className="accent-current"
                          />
                          <span className="h-ref">{c.reference}</span>
                          <span className="h-meta text-muted-foreground">
                            {formatDate(c.startDate)} → {formatDate(c.endDate)}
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
                        <FileCheck2 className="mr-1.5 h-3.5 w-3.5" /> Confirmer le contrat
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* ===== Infos générales ===== */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <Gauge className="h-3.5 w-3.5" /> Informations générales
              </p>
              {can("edit") && (
                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => setShowEdit(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Modifier
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                    <span className={cn("status-chip h-badge", urgencyClass(days))}>{urgencyLabel(days)}</span>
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
                <Car className="h-3.5 w-3.5" /> Véhicule
              </p>
              <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => onNavigate?.("vehicles")}>
                <ExternalLink className="h-3.5 w-3.5" /> Ouvrir la flotte
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="h-data-1">{data.vehicle.brand} {data.vehicle.model}</span>
              <span className="plate-chip">{data.vehicle.plate}</span>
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
                <User className="h-3.5 w-3.5" /> Conducteur
              </p>
              {data.driverClient && (
                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => onNavigate?.("clients")}>
                  <ExternalLink className="h-3.5 w-3.5" /> Ouvrir la fiche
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
                  <Label>Conducteur à identifier</Label>
                  <Select value={driverId} onValueChange={setDriverId} disabled={!can("edit") || !open}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner le client conducteur..." /></SelectTrigger>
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
                <FileText className="h-3.5 w-3.5" /> Contrat (réservation)
              </p>
              {data.reservation && (
                <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => onNavigate?.("reservations")}>
                  <ExternalLink className="h-3.5 w-3.5" /> Ouvrir le contrat
                </Button>
              )}
            </div>
            {data.reservation ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="h-ref">{data.reservation.reference}</span>
                <span className="h-meta text-muted-foreground">
                  {formatDate(data.reservation.startDate)} → {formatDate(data.reservation.endDate)}
                </span>
                <span className="h-meta text-muted-foreground">· {formatMAD(data.reservation.totalTTC)}</span>
                {can("confirmContract") && open && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto text-muted-foreground"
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
                <FileCheck2 className="h-3.5 w-3.5" /> Déclaration Tasrih Saeq
              </p>
              {tasrih && (
                <span className={cn("status-chip h-badge", TASRIH_STATUS_COLORS[tasrih.status as TasrihStatus] || "bg-muted text-muted-foreground")}>
                  <span className="status-dot" />
                  {TASRIH_STATUS_LABELS[tasrih.status as TasrihStatus] || tasrih.status}
                </span>
              )}
            </div>

            <p className="h-meta text-muted-foreground">
              Workflow semi-manuel : les données sont préparées, la déclaration est effectuée
              sur le portail officiel par l'utilisateur, puis confirmée ici.
            </p>

            {/* Données préparées */}
            {preparedData && (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-3">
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
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-success/30 bg-success/5 p-3">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <span className="h-data-2">Déclarée le {tasrih.declaredAt ? formatDate(tasrih.declaredAt) : "—"}</span>
                {tasrih.reference && <span className="h-ref">{tasrih.reference}</span>}
                {tasrih.proofDocument && (
                  <a href={tasrih.proofDocument.url} target="_blank" rel="noreferrer" className="h-meta text-info underline">
                    Preuve jointe
                  </a>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="mt-3 flex flex-wrap gap-2">
              {tasrih?.status === "PENDING" && can("prepareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-info hover:bg-info/85" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "prepare" }, "Données de déclaration préparées")}>
                  <ClipboardList className="h-3.5 w-3.5" /> Préparer la déclaration
                </Button>
              )}
              {tasrih?.status === "PREPARED" && can("declareTasrih") && open && (
                <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => setShowDeclare(true)}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Marquer comme déclaré
                </Button>
              )}
              {(!tasrih || tasrih.status === "PENDING") && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "exempt" }, "Marquée comme non requise")}>
                  <XCircle className="h-3.5 w-3.5" /> Non requise
                </Button>
              )}
              {tasrih && tasrih.status !== "DECLARED" && tasrih.status !== "CANCELLED" && can("prepareTasrih") && open && (
                <Button size="sm" variant="outline" className="gap-1.5 text-muted-foreground" onClick={() => act("POST", `/api/infractions/${data.id}/tasrih`, { action: "cancel" }, "Déclaration annulée")}>
                  <XCircle className="h-3.5 w-3.5" /> Annuler
                </Button>
              )}
              <a
                href="https://www.narsa.ma"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Ouvrir Tasrih Saeq (portail officiel)
              </a>
            </div>
          </Card>

          {/* ===== Documents ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" /> Documents ({data.documents.length})
              </p>
              {can("uploadDocument") && open && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" /> Ajouter
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      const fd = new FormData();
                      fd.append("file", file);
                      fd.append("type", "OTHER");
                      try {
                        const res = await fetch(`/api/infractions/${data.id}/documents`, { method: "POST", body: fd });
                        if (res.ok) {
                          toast.success("Document ajouté");
                          await load();
                          onChanged();
                        } else {
                          const err = await res.json();
                          toast.error(err.error || "Upload impossible");
                        }
                      } catch {
                        toast.error("Erreur réseau");
                      }
                    }}
                  />
                </label>
              )}
            </div>
            {data.documents.length === 0 ? (
              <p className="h-meta text-muted-foreground">
                Aucun document (avis de contravention, preuve Tasrih, preuve de paiement, contestation).
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {data.documents.map((doc) => (
                  <div key={doc.id} className="group relative overflow-hidden rounded-lg border border-border">
                    <a href={doc.url} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={doc.url} alt={doc.name} className="h-28 w-full object-cover" />
                    </a>
                    <div className="p-2">
                      <p className="h-meta truncate">{INFRACTION_DOC_TYPE_LABELS[doc.type as keyof typeof INFRACTION_DOC_TYPE_LABELS] || doc.type}</p>
                      <p className="h-meta truncate text-muted-foreground">{doc.name}</p>
                    </div>
                    {role === "admin" && (
                      <button
                        onClick={() => {
                          if (!confirm(`Supprimer « ${doc.name} » ?`)) return;
                          act("DELETE", `/api/infractions/${data.id}/documents`, { documentId: doc.id }, "Document supprimé");
                        }}
                        className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1.5 text-white opacity-0 transition-opacity hover:bg-destructive group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* ===== Paiement ===== */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="h-eyebrow flex items-center gap-1.5">
                <Landmark className="h-3.5 w-3.5" /> Paiement
              </p>
              {can("recordPayment") && open && (
                <Button size="sm" className="gap-1.5" onClick={() => setShowPayment(true)}>
                  <Landmark className="h-3.5 w-3.5" /> Enregistrer un paiement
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
              <HistoryIcon className="h-3.5 w-3.5" /> Historique du dossier
            </p>
            {history.length === 0 ? (
              <p className="h-meta text-muted-foreground">Aucune action enregistrée.</p>
            ) : (
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="flex items-start gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand/70" />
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
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {can("changeStatus") && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-meta text-muted-foreground">Passer à :</span>
                {transitions.map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    variant={t === "PAID" ? "default" : "outline"}
                    className={cn(t === "PAID" && "bg-success hover:bg-success/90")}
                    onClick={() => act("PATCH", `/api/infractions/${data.id}/status`, { status: t }, "Statut mis à jour")}
                  >
                    {INFRACTION_STATUS_LABELS[t]}
                  </Button>
                ))}
              </div>
            )}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={onClose}>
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
  const [proofDocId, setProofDocId] = useState("");
  const [saving, setSaving] = useState(false);
  const proofDocs = infraction.documents.filter((d) => d.type === "TASRIH_PROOF" || d.type === "OTHER");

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
          proofDocumentId: proofDocId || null,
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
            <Label>Référence de la déclaration</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° reçu du portail (facultatif)" />
          </div>
          <div className="space-y-1.5">
            <Label>Date de la déclaration</Label>
            <Input type="date" value={declaredAt} onChange={(e) => setDeclaredAt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Observations..." />
          </div>
          <div className="space-y-1.5">
            <Label>Document justificatif</Label>
            {proofDocs.length > 0 ? (
              <Select value={proofDocId} onValueChange={setProofDocId}>
                <SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger>
                <SelectContent>
                  {proofDocs.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="h-meta text-muted-foreground">
                Aucun document — vous pourrez l'ajouter dans la section Documents.
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
          <Button onClick={submit} disabled={saving} className="bg-gradient-primary">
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Montant (MAD)</Label>
              <Input type="number" min="1" max={remaining} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Méthode</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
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
            <Label>Référence / preuve</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de recu, référence de paiement..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
          <Button onClick={submit} disabled={saving} className="bg-gradient-primary">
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INFRACTION_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{INFRACTION_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Montant (MAD)</Label>
              <Input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Date / heure</Label>
              <Input type="datetime-local" value={offenseDate} onChange={(e) => setOffenseDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Échéance</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Lieu</Label>
            <Input value={offenseLocation} onChange={(e) => setOffenseLocation(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes internes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onDone(false)}>Annuler</Button>
          <Button onClick={submit} disabled={saving} className="bg-gradient-primary">
            {saving ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
