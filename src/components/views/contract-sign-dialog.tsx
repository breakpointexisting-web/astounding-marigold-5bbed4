"use client";

import { useI18n , localizeApiError } from "@/lib/i18n";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SignaturePad } from "@/components/shared/signature-pad";
import { WhatsAppSignatureActions } from "@/components/views/whatsapp-signature-button";
import { toast } from "@/lib/sonner-util";
import { formatDate } from "@/lib/format";
import type { ReservationSecondDriver } from "@/lib/second-driver";

import { AppIcon } from "@/components/shared/app-icon";

interface ContractSignDialogProps {
  reservationId: string;
  clientName: string;
  /** Prénom du client — utilisé pour le message WhatsApp. */
  clientFirstName?: string;
  /** Téléphone du client — utilisé pour l'envoi WhatsApp. */
  clientPhone?: string | null;
  /** Deuxième conducteur — repris dans le message WhatsApp s'il existe. */
  secondDriver?: ReservationSecondDriver | null;
  reservationRef: string;
  existingClientSignature?: string | null;
  signedAt?: string | null;
  existingOwnerSignature?: string | null;
  ownerSignedAt?: string | null;
  onClose: () => void;
  onSigned: () => void;
}

export function ContractSignDialog({
  reservationId,
  clientName,
  clientFirstName,
  clientPhone,
  secondDriver,
  reservationRef,
  existingClientSignature,
  signedAt,
  existingOwnerSignature,
  ownerSignedAt,
  onClose,
  onSigned,
}: ContractSignDialogProps) {
  const { t: trUi , lang } = useI18n();
  const [clientSignature, setClientSignature] = useState<string | null>(existingClientSignature || null);
  const [ownerSignature, setOwnerSignature] = useState<string | null>(existingOwnerSignature || null);
  const [saving, setSaving] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);

  // Les signatures base64 (~22 Ko) sont OMISS GLOBALEMENT des requêtes
  // Prisma (cf. lib/db.ts) pour préserver l'egress Supabase : la liste des
  // réservations ne les contient plus. Ce dialog en a réellement besoin
  // (page de signature) → il les charge à la demande via
  // GET /api/reservations/[id] (qui ré-active les signatures via
  // `omit: { clientSignature: false, ownerSignature: false }`).
  // `padClientSignature` / `padOwnerSignature` alimentent le SignaturePad
  // (son effet de re-dessin dépend de initialSignature).
  const [padClientSignature, setPadClientSignature] = useState<string | undefined>(existingClientSignature ? existingClientSignature : undefined);
  const [padOwnerSignature, setPadOwnerSignature] = useState<string | undefined>(existingOwnerSignature ? existingOwnerSignature : undefined);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/reservations/${reservationId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (data.clientSignature) {
          setPadClientSignature(data.clientSignature);
          setClientSignature((prev) => prev ?? data.clientSignature);
        }
        if (data.ownerSignature) {
          setPadOwnerSignature(data.ownerSignature);
          setOwnerSignature((prev) => prev ?? data.ownerSignature);
        }
      } catch {
        // Réseau indisponible : on garde les valeurs déjà connues,
        // le dialog reste utilisable pour poser une signature.
      }
    })();
    return () => { cancelled = true; };
  }, [reservationId]);

  // Envoyer le lien de signature au client via le site public (proxy)
  const handleSendLink = async () => {
    setSendingLink(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/send-signature-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        toast.success(trUi("message.lien_de_signature_envoye_au_client_par_email"));
      } else {
        toast.error(localizeApiError(data?.error, lang) || trUi("message.echec_de_l_envoi_du_lien"));
      }
    } catch {
      toast.error(trUi("message.impossible_d_envoyer_le_lien_de_signature"));
    } finally {
      setSendingLink(false);
    }
  };

  const handleSave = async () => {
    // Au moins une signature doit être présente (nouvelle ou existante)
    if (!clientSignature && !ownerSignature) {
      toast.error(trUi("message.veuillez_apposer_au_moins_une_signature"));
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientSignature,
          ownerSignature,
        }),
      });

      if (res.ok) {
        const bothSigned = !!(clientSignature && ownerSignature);
        if (bothSigned) {
          toast.success(trUi("message.contrat_signe_par_les_deux_parties"));
        } else if (clientSignature && !ownerSignature) {
          toast.success(trUi("message.signature_du_client_enregistree"));
        } else if (ownerSignature && !clientSignature) {
          toast.success(trUi("message.signature_du_proprietaire_enregistree"));
        }
        onSigned();
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.erreur"));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveClient = async () => {
    if (!confirm(trUi("message.supprimer_la_signature_du_client"))) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/sign?type=client`, { method: "DELETE" });
      if (res.ok) {
        toast.success(trUi("message.signature_client_supprimee"));
        setClientSignature(null);
        setPadClientSignature(undefined);
        onSigned();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOwner = async () => {
    if (!confirm(trUi("message.supprimer_la_signature_du_proprietaire"))) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/sign?type=owner`, { method: "DELETE" });
      if (res.ok) {
        toast.success(trUi("message.signature_proprietaire_supprimee"));
        setOwnerSignature(null);
        setPadOwnerSignature(undefined);
        onSigned();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-2rem)] min-w-0 max-w-3xl overflow-x-hidden overflow-y-auto sm:max-w-3xl scrollbar-thin sm:w-full [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="signature" tone="brand" size="md" />
            {trUi("ui.signatures_du_contrat")}
          </DialogTitle>
          <DialogDescription>
            {trUi("ui.contrat")} <span className="font-mono font-semibold">{reservationRef}</span> · {clientName}
          </DialogDescription>
        </DialogHeader>

        {/* Statut global */}
        <div className={`flex items-center gap-2 rounded-xl p-3 text-sm ${
          clientSignature && ownerSignature
            ? "bg-success/10"
            : "bg-warning-bg dark:bg-warning/10"
        }`}>
          {clientSignature && ownerSignature ? (
            <>
              <AppIcon name="success" tone="success" size="sm" />
              <span className="text-success font-medium">
                {trUi("ui.contrat_signe_par_les_deux_parties")}
              </span>
            </>
          ) : (
            <>
              <AppIcon name="signature" tone="warning" size="sm" />
              <span className="text-warning font-medium">
                {trUi("ui.contrat_en_attente_de_signature")}{" "}
                {!clientSignature && !ownerSignature && "(les deux parties)"}
                {!clientSignature && ownerSignature && "(client)"}
                {clientSignature && !ownerSignature && "(propriétaire)"}
              </span>
            </>
          )}
        </div>

        {/* Signature du client */}
        <div className="box-border w-full min-w-0 rounded-lg p-4 bg-surface-card">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <AppIcon name="client" tone="brand" size="sm" /> {trUi("ui.signature_du_locataire")}
            </h3>
            {signedAt && padClientSignature && (
              <span className="text-ck-meta tabular-nums text-success">
                {trUi("ui.signe_le")} {formatDate(signedAt)}
              </span>
            )}
          </div>
          <p className="mb-3 break-words text-xs whitespace-normal text-muted-foreground">
            {clientName} reconnait avoir lu et accepté les termes du contrat de location.
          </p>
          <SignaturePad onChange={setClientSignature} initialSignature={padClientSignature} />
          {padClientSignature && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveClient}
              disabled={saving}
              className="mt-2 gap-1.5 text-xs text-ck-brand-ink hover:bg-brand-soft"
            >
              <AppIcon name="delete" size="sm" /> {trUi("ui.supprimer_la_signature_client")}
            </Button>
          )}
        </div>

        {/* Signature du propriétaire */}
        <div className="box-border w-full min-w-0 rounded-lg p-4 bg-surface-card">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <AppIcon name="company" size="sm" /> {trUi("ui.signature_du_proprietaire_agence")}
            </h3>
            {ownerSignedAt && padOwnerSignature && (
              <span className="text-ck-meta tabular-nums text-success">
                {trUi("ui.signe_le")} {formatDate(ownerSignedAt)}
              </span>
            )}
          </div>
          <p className="mb-3 break-words text-xs whitespace-normal text-muted-foreground">
            {trUi("ui.le_proprietaire_agence_ahmed_red_cars_reconnait_avoir_remis_")}
          </p>
          <SignaturePad onChange={setOwnerSignature} initialSignature={padOwnerSignature} />
          {padOwnerSignature && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveOwner}
              disabled={saving}
              className="mt-2 gap-1.5 text-xs text-ck-brand-ink hover:bg-brand-soft"
            >
              <AppIcon name="delete" size="sm" /> {trUi("ui.supprimer_la_signature_proprietaire")}
            </Button>
          )}
        </div>

        <div className="rounded-lg bg-surface-card p-3 text-xs text-muted-foreground">
          <p className="font-semibold mb-1">ℹ️ Informations légales</p>
          <p>
            Les signatures électroniques ont la même valeur juridique qu'une signature manuscrite conformément à la loi 53-05 sur l'échange électronique de données juridiques.
            Elles seront intégrées automatiquement au PDF du contrat.
          </p>
        </div>

        <DialogFooter className="min-w-0 flex-wrap gap-2 [&>button]:min-w-0 [&>button]:whitespace-normal">
          <Button
            variant="outline"
            onClick={handleSendLink}
            disabled={sendingLink}
            className="gap-1.5 text-info hover:bg-info/10 dark:hover:bg-info/15"
          >
            {sendingLink ? (
              <>
                <AppIcon name="loading" size="sm" className="animate-spin" />
                {trUi("ui.envoi_en_cours")}
              </>
            ) : (
              <>
                <AppIcon name="send" size="sm" />
                {trUi("ui.envoyer_le_lien_par_email")}
              </>
            )}
          </Button>
          {/* Envoyer le lien de signature par WhatsApp + copier le lien */}
          <WhatsAppSignatureActions
            reservationId={reservationId}
            clientFirstName={clientFirstName || clientName}
            clientPhone={clientPhone}
            secondDriver={secondDriver}
            signedAt={signedAt}
          />
          <Button variant="outline" onClick={onClose}>
            {trUi("common.close")}
          </Button>
          <Button onClick={handleSave} disabled={saving || (!clientSignature && !ownerSignature)} className="gap-1.5">
            {saving ? (
              <>
                <AppIcon name="loading" size="sm" className="animate-spin" />
                {trUi("common.saving")}
              </>
            ) : (
              <>
                <AppIcon name="save" size="sm" />
                {trUi("ui.enregistrer_les_signatures")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
