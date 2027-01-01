"use client";

import { useState } from "react";
import { toast } from "@/lib/sonner-util";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { localizeApiError, useI18n } from "@/lib/i18n";

export function DeleteDraftButton({ endpoint, onDeleted }: { endpoint: string; onDeleted: () => void }) {
  const { lang, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const label = lang === "ar" ? "حذف المسودة" : "Supprimer le brouillon";

  async function remove() {
    if (busy || !window.confirm(lang === "ar" ? "حذف هذه المسودة نهائيًا؟" : "Supprimer définitivement ce brouillon ?")) return;
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "DELETE" });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        toast.error(localizeApiError(payload?.error, lang) || t("message.erreur_lors_de_la_suppression"));
        return;
      }
      toast.success(lang === "ar" ? "تم حذف المسودة" : "Brouillon supprimé");
      onDeleted();
    } catch {
      toast.error(t("message.erreur_lors_de_la_suppression"));
    } finally {
      setBusy(false);
    }
  }

  return <Button type="button" variant="destructive-outline" size="sm" disabled={busy} onClick={remove}>
    <AppIcon name="delete" size="sm" /> {label}
  </Button>;
}
