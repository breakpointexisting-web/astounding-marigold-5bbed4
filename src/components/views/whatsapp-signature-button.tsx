"use client";

// ============================================================
// Boutons « Envoyer par WhatsApp » + « Copier le lien » pour le lien
// de signature du contrat. Le lien est récupéré CÔTÉ SERVEUR via
// POST /api/reservations/[id]/signature-link (aucun secret côté client).
//
// Mobile first :
//  - boutons ≥ 44 px (min-h-11) ;
//  - window.open est déclenché de façon SYNCHRONE au clic (fenêtre vide
//    ouverte immédiatement, puis redirigée vers wa.me une fois le lien
//    obtenu) pour ne pas être bloqué par les navigateurs mobiles.
// Sur ordinateur, wa.me ouvre WhatsApp Web.
// ============================================================

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/sonner-util";
import { useI18n } from "@/lib/i18n";
import { toWhatsAppPhone } from "@/lib/phone";
import { formatDate } from "@/lib/format";
import {
  formatSecondDriverLine,
  type ReservationSecondDriver,
} from "@/lib/second-driver";
import { cn } from "@/lib/utils";

import { AppIcon } from "@/components/shared/app-icon";

/** Icône WhatsApp (lucide ne fournit plus d'icônes de marques). */
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

interface WhatsAppSignatureActionsProps {
  reservationId: string;
  /** Prénom du client (seule donnée personnelle incluse dans le message). */
  clientFirstName: string;
  /** Téléphone brut de la fiche client — normalisé au clic. */
  clientPhone?: string | null;
  /** Deuxième conducteur : la ligne n'est ajoutée au message que s'il existe. */
  secondDriver?: ReservationSecondDriver | null;
  /** Date de signature du contrat : si présente, les boutons sont remplacés. */
  signedAt?: string | null;
  className?: string;
}

export function WhatsAppSignatureActions({
  reservationId,
  clientFirstName,
  clientPhone,
  secondDriver,
  signedAt,
  className,
}: WhatsAppSignatureActionsProps) {
  const { t, lang } = useI18n();
  const [openingWa, setOpeningWa] = useState(false);
  const [copying, setCopying] = useState(false);

  // Contrat déjà signé : pas d'envoi de lien, on affiche la date de signature.
  if (signedAt) {
    return (
      <span
        className={cn(
          "inline-flex min-h-11 items-center gap-1.5 rounded-md bg-success/10 px-3 text-xs font-medium text-success",
          className
        )}
      >
        <AppIcon name="success" size="sm" />
        {t("wa.signed_on")} {formatDate(signedAt)}
      </span>
    );
  }

  // Récupère le lien de signature côté serveur (jamais de secret côté client).
  const fetchLink = async (channel: "whatsapp" | "copy"): Promise<string | null> => {
    const res = await fetch(`/api/reservations/${reservationId}/signature-link`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok && typeof data.link === "string") return data.link;
    toast.error(data?.error || t("wa.link_error"));
    return null;
  };

  const handleWhatsApp = async () => {
    // Validation du numéro AVANT toute ouverture de fenêtre.
    const phone = toWhatsAppPhone(clientPhone);
    if (!phone) {
      toast.error(t("wa.invalid_phone"));
      return;
    }

    // Fenêtre ouverte de façon SYNCHRONE dans le gestionnaire de clic
    // (anti popup-blocker mobile), redirigée vers wa.me une fois le lien reçu.
    const win = window.open("", "_blank");
    setOpeningWa(true);
    try {
      const link = await fetchLink("whatsapp");
      if (!link) {
        win?.close();
        return;
      }
      // « Deuxième conducteur : … » ajouté UNIQUEMENT s'il est renseigné.
      // Les numéros ne sont jamais journalisés, seulement envoyés au client.
      const secondDriverLine = formatSecondDriverLine(secondDriver ?? null, lang);
      const message =
        t("wa.message")
          .replace("{name}", clientFirstName)
          .replace("{link}", link) +
        (secondDriverLine ? `\n${secondDriverLine}` : "");
      const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
      if (win) win.location.href = waUrl;
      else window.open(waUrl, "_blank");
    } catch {
      win?.close();
      toast.error(t("wa.link_error"));
    } finally {
      setOpeningWa(false);
    }
  };

  const handleCopy = async () => {
    setCopying(true);
    try {
      const link = await fetchLink("copy");
      if (!link) return;
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        // Repli (anciens navigateurs / contexte non sécurisé)
        const ta = document.createElement("textarea");
        ta.value = link;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      toast.success(t("wa.copied"));
    } catch {
      toast.error(t("wa.copy_error"));
    } finally {
      setCopying(false);
    }
  };

  return (
    <>
      {/* Envoyer par WhatsApp */}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={handleWhatsApp}
        disabled={openingWa}
        className={cn(
          // Couleurs officielles WhatsApp — centralisées dans les tokens
          // (--whatsapp / --whatsapp-deep), pas de hex dispersé ici.
          "min-h-11 gap-1.5 text-whatsapp-deep hover:bg-whatsapp/12 dark:text-whatsapp dark:hover:bg-whatsapp/15",
          className
        )}
      >
        {openingWa ? (
          <>
            <AppIcon name="loading" size="sm" className="animate-spin" /> {t("wa.opening")}
          </>
        ) : (
          <>
            <WhatsAppIcon className="h-4 w-4" /> {t("wa.send")}
          </>
        )}
      </Button>
      {/* Copier le lien (repli si WhatsApp ne s'ouvre pas) */}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={handleCopy}
        disabled={copying}
        className={cn("min-h-11 gap-1.5", className)}
      >
        {copying ? (
          <AppIcon name="loading" size="sm" className="animate-spin" />
        ) : (
          <AppIcon name="link" size="sm" />
        )}
        {t("wa.copy")}
      </Button>
    </>
  );
}
