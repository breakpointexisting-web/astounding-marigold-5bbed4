"use client";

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
import { PenLine, Save, CheckCircle2, Loader2, User, Building2, Trash2, Send } from "lucide-react";
import { SignaturePad } from "@/components/shared/signature-pad";
import { WhatsAppSignatureActions } from "@/components/views/whatsapp-signature-button";
import { toast } from "@/lib/sonner-util";
import { formatDate } from "@/lib/format";

interface ContractSignDialogProps {
  reservationId: string;
  clientName: string;
  /** Prénom du client — utilisé pour le message WhatsApp. */
  clientFirstName?: string;
  /** Téléphone du client — utilisé pour l'envoi WhatsApp. */
  clientPhone?: string | null;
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
  reservationRef,
  existingClientSignature,
  signedAt,
  existingOwnerSignature,
  ownerSignedAt,
  onClose,
  onSigned,
}: ContractSignDialogProps) {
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
        toast.success("Lien de signature envoyé au client par email");
      } else {
        toast.error(data?.error || "Échec de l'envoi du lien");
      }
    } catch {
      toast.error("Impossible d'envoyer le lien de signature");
    } finally {
      setSendingLink(false);
    }
  };

  const handleSave = async () => {
    // Au moins une signature doit être présente (nouvelle ou existante)
    if (!clientSignature && !ownerSignature) {
      toast.error("Veuillez apposer au moins une signature");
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
          toast.success("Contrat signé par les deux parties");
        } else if (clientSignature && !ownerSignature) {
          toast.success("Signature du client enregistrée");
        } else if (ownerSignature && !clientSignature) {
          toast.success("Signature du propriétaire enregistrée");
        }
        onSigned();
      } else {
        const err = await res.json();
        toast.error(err.error || "Erreur");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveClient = async () => {
    if (!confirm("Supprimer la signature du client ?")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/sign?type=client`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Signature client supprimée");
        setClientSignature(null);
        setPadClientSignature(undefined);
        onSigned();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOwner = async () => {
    if (!confirm("Supprimer la signature du propriétaire ?")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/sign?type=owner`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Signature propriétaire supprimée");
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
            <PenLine className="h-5 w-5 text-primary" />
            Signatures du contrat
          </DialogTitle>
          <DialogDescription>
            Contrat <span className="font-mono font-semibold">{reservationRef}</span> · {clientName}
          </DialogDescription>
        </DialogHeader>

        {/* Statut global */}
        <div className={`flex items-center gap-2 rounded-lg border p-3 text-sm ${
          clientSignature && ownerSignature
            ? "border-success/25 bg-success/10"
            : "border-warning-border dark:border-warning/25 bg-warning-bg dark:bg-warning/10"
        }`}>
          {clientSignature && ownerSignature ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-success" />
              <span className="text-success font-medium">
                Contrat signé par les deux parties
              </span>
            </>
          ) : (
            <>
              <PenLine className="h-4 w-4 text-warning" />
              <span className="text-warning font-medium">
                Contrat en attente de signature{" "}
                {!clientSignature && !ownerSignature && "(les deux parties)"}
                {!clientSignature && ownerSignature && "(client)"}
                {clientSignature && !ownerSignature && "(propriétaire)"}
              </span>
            </>
          )}
        </div>

        {/* Signature du client */}
        <div className="box-border w-full min-w-0 rounded-lg border-2 border-dashed border-primary/30 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <User className="h-4 w-4 text-primary" /> Signature du locataire
            </h3>
            {signedAt && padClientSignature && (
              <span className="text-[11px] text-success">
                Signé le {formatDate(signedAt)}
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
              className="mt-2 gap-1.5 text-xs text-brand hover:bg-brand-soft"
            >
              <Trash2 className="h-3 w-3" /> Supprimer la signature client
            </Button>
          )}
        </div>

        {/* Signature du propriétaire */}
        <div className="box-border w-full min-w-0 rounded-lg border-2 border-dashed border-border p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-foreground" /> Signature du propriétaire (agence)
            </h3>
            {ownerSignedAt && padOwnerSignature && (
              <span className="text-[11px] text-success">
                Signé le {formatDate(ownerSignedAt)}
              </span>
            )}
          </div>
          <p className="mb-3 break-words text-xs whitespace-normal text-muted-foreground">
            Le propriétaire (agence AHMED-RED-CARS) reconnait avoir remis le véhicule au locataire.
          </p>
          <SignaturePad onChange={setOwnerSignature} initialSignature={padOwnerSignature} />
          {padOwnerSignature && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveOwner}
              disabled={saving}
              className="mt-2 gap-1.5 text-xs text-brand hover:bg-brand-soft"
            >
              <Trash2 className="h-3 w-3" /> Supprimer la signature propriétaire
            </Button>
          )}
        </div>

        <div className="rounded-lg bg-muted/30 p-3 text-xs text-muted-foreground">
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
            className="gap-1.5 border-info/30 text-info hover:bg-info/10 dark:hover:bg-info/15"
          >
            {sendingLink ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Envoi en cours…
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Envoyer le lien par email
              </>
            )}
          </Button>
          {/* Envoyer le lien de signature par WhatsApp + copier le lien */}
          <WhatsAppSignatureActions
            reservationId={reservationId}
            clientFirstName={clientFirstName || clientName}
            clientPhone={clientPhone}
            signedAt={signedAt}
          />
          <Button variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button onClick={handleSave} disabled={saving || (!clientSignature && !ownerSignature)} className="gap-1.5">
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Enregistrement...
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Enregistrer les signatures
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
