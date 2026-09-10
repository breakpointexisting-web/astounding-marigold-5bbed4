"use client";

import { useState } from "react";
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
import { toast } from "@/lib/sonner-util";
import { formatDate } from "@/lib/format";

interface ContractSignDialogProps {
  reservationId: string;
  clientName: string;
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
        onSigned();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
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
            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
            : "border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20"
        }`}>
          {clientSignature && ownerSignature ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                Contrat signé par les deux parties
              </span>
            </>
          ) : (
            <>
              <PenLine className="h-4 w-4 text-amber-600" />
              <span className="text-amber-700 dark:text-amber-300 font-medium">
                Contrat en attente de signature{" "}
                {!clientSignature && !ownerSignature && "(les deux parties)"}
                {!clientSignature && ownerSignature && "(client)"}
                {clientSignature && !ownerSignature && "(propriétaire)"}
              </span>
            </>
          )}
        </div>

        {/* Signature du client */}
        <div className="rounded-lg border-2 border-dashed border-primary/30 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <User className="h-4 w-4 text-primary" /> Signature du locataire
            </h3>
            {signedAt && existingClientSignature && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                Signé le {formatDate(signedAt)}
              </span>
            )}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            {clientName} reconnait avoir lu et accepté les termes du contrat de location.
          </p>
          <SignaturePad onChange={setClientSignature} initialSignature={existingClientSignature || undefined} />
          {existingClientSignature && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveClient}
              disabled={saving}
              className="mt-2 gap-1.5 text-xs text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3 w-3" /> Supprimer la signature client
            </Button>
          )}
        </div>

        {/* Signature du propriétaire */}
        <div className="rounded-lg border-2 border-dashed border-slate-400/30 p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-slate-700" /> Signature du propriétaire (agence)
            </h3>
            {ownerSignedAt && existingOwnerSignature && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                Signé le {formatDate(ownerSignedAt)}
              </span>
            )}
          </div>
          <p className="mb-3 text-xs text-muted-foreground">
            Le propriétaire (agence AHMED-RED-CARS) reconnait avoir remis le véhicule au locataire.
          </p>
          <SignaturePad onChange={setOwnerSignature} initialSignature={existingOwnerSignature || undefined} />
          {existingOwnerSignature && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRemoveOwner}
              disabled={saving}
              className="mt-2 gap-1.5 text-xs text-red-600 hover:bg-red-50"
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

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={handleSendLink}
            disabled={sendingLink}
            className="gap-1.5 border-sky-500/30 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/30"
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
          <Button variant="outline" onClick={onClose}>
            Fermer
          </Button>
          <Button onClick={handleSave} disabled={saving || (!clientSignature && !ownerSignature)} className="gap-1.5 bg-gradient-primary">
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
