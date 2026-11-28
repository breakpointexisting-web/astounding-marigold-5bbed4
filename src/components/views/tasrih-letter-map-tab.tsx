"use client";

/**
 * Paramètres → Tasrih-Saeq : table de conversion latin → arabe des lettres
 * de plaque.
 *
 * - VIDE PAR DÉFAUT : aucune correspondance n'est fournie ni inventée.
 * - Elle ne sert QUE de SUGGESTION NON BLOQUANTE dans le formulaire véhicule
 *   (lettre latine détectée sur la plaque actuelle → lettre arabe
 *   suggérée). Toute lettre non reconnue est signalée dans l'UI et la
 *   lettre arabe doit toujours être confirmée sur la carte grise.
 * - Lien du portail : centralisé dans TasrihSettings (affiché ici en
 *   lecture seule, modifiable en base par l'administrateur si besoin).
 */

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { toast } from "@/lib/sonner-util";
import { ARABIC_PLATE_LETTERS, type PlateLetterMapping } from "@/lib/tasrih/vehicles";
import { TASRIH_PORTAL_URL } from "@/lib/tasrih/pre-declaration";

import { AppIcon } from "@/components/shared/app-icon";
import { Skeleton } from "@/components/ui/skeleton";

interface Row extends PlateLetterMapping {
  /** Clé locale pour le rendu de liste. */
  key: string;
}

let rowKeySeed = 0;
const nextRowKey = () => `row-${++rowKeySeed}`;

export function TasrihLetterMapTab() {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [portalUrl, setPortalUrl] = useState<string>(TASRIH_PORTAL_URL);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/tasrih/letter-map", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setRows((json.items || []).map((m: PlateLetterMapping) => ({ ...m, key: nextRowKey() })));
        // Lien du portail : centralisé dans TasrihSettings (lecture seule).
        if (json.settings?.portalUrl) setPortalUrl(json.settings.portalUrl);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Chargement différé : pas de setState synchrone dans le corps de l'effet.
  useEffect(() => {
    const id = setTimeout(load, 0);
    return () => clearTimeout(id);
  }, [load]);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = () =>
    setRows((prev) => [...prev, { key: nextRowKey(), latinLetter: "", arabicLetter: "" }]);

  const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));

  const save = async () => {
    // Validation locale avant envoi (l'API revalide tout).
    const seen = new Set<string>();
    for (const row of rows) {
      const latin = row.latinLetter.trim().toUpperCase();
      const arabic = row.arabicLetter.trim();
      if (!latin && !arabic) continue; // lignes vides ignorées
      if (!/^[A-Z]$/.test(latin)) {
        toast.error(
          ar
            ? `حرف لاتيني غير صالح: « ${row.latinLetter} » (حرف واحد A–Z).`
            : `Lettre latine invalide : « ${row.latinLetter} » (une seule lettre A–Z).`
        );
        return;
      }
      if (!(ARABIC_PLATE_LETTERS as readonly string[]).includes(arabic)) {
        toast.error(
          ar
            ? `حرف عربي غير صالح: « ${row.arabicLetter} » (اختر حرفًا واحدًا من القائمة).`
            : `Lettre arabe invalide : « ${row.arabicLetter} » (choisir une lettre de la liste).`
        );
        return;
      }
      if (seen.has(latin)) {
        toast.error(
          ar
            ? `الحرف اللاتيني « ${latin} » مكرر.`
            : `Lettre latine « ${latin} » renseignée deux fois.`
        );
        return;
      }
      seen.add(latin);
    }

    setSaving(true);
    try {
      const items = rows
        .filter((r) => r.latinLetter.trim() && r.arabicLetter.trim())
        .map((r) => ({
          latinLetter: r.latinLetter.trim().toUpperCase(),
          arabicLetter: r.arabicLetter.trim(),
        }));
      const res = await fetch("/api/tasrih/letter-map", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error);
      setRows((json.items || []).map((m: PlateLetterMapping) => ({ ...m, key: nextRowKey() })));
      toast.success(
        ar
          ? `تم حفظ ${items.length} مقابلة (اقتراحات غير ملزمة فقط).`
          : `${items.length} correspondance(s) enregistrée(s) — suggestions non bloquantes uniquement.`
      );
    } catch (e: any) {
      toast.error(e?.message || "Erreur");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل الجدول" : "Chargement de la table"}>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4" dir={ar ? "rtl" : "ltr"}>
      {/* Portail officiel — lien centralisé dans TasrihSettings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <AppIcon name="attention" tone="info" size="sm" />
            {ar ? "بوابة Tasrih-Saeq" : "Portail Tasrih-Saeq"}
          </CardTitle>
          <CardDescription className="text-xs">
            {ar
              ? "الرابط مركزي في TasrihSettings. المسار يدوي 100%: لا واجهة برمجية ولا كشط ولا تخزين للمعرفات."
              : "Lien centralisé dans TasrihSettings. Démarche 100 % manuelle : aucune API, aucun scraping, aucun identifiant stocké."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <a href={portalUrl} target="_blank" rel="noopener noreferrer">
              <AppIcon name="external-link" size="sm" />
              <span dir="ltr" className="truncate">{portalUrl}</span>
            </a>
          </Button>
        </CardContent>
      </Card>

      {/* Table de conversion latin → arabe */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {ar ? "جدول تحويل الحروف (لاتيني ← عربي)" : "Table de conversion des lettres (latin → arabe)"}
          </CardTitle>
          <CardDescription className="text-xs">
            {ar
              ? "فارغ افتراضيًا: لا تُقدم أي مقابلة. تُستعمل فقط كاقتراح غير ملزم عند قراءة اللوحة الحالية."
              : "Vide par défaut : aucune correspondance fournie. Sert uniquement de suggestion non bloquante pour la plaque actuelle."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="flex items-start gap-1.5 rounded-md bg-warning-bg dark:bg-warning/15 p-2.5 text-xs text-warning">
            <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
            <span>
              {ar
                ? "تنبيه: أي حرف غير معروف في هذا الجدول سيُعلَّن في الاستمارة. الحرف العربي يُقرأ دائمًا من البطاقة الرمادية — هذا الجدول لا يحل محلها."
                : "Attention : toute lettre non reconnue sera signalée dans le formulaire. La lettre arabe se lit toujours sur la carte grise — cette table ne la remplace pas."}
            </span>
          </p>

          {rows.length === 0 && (
            <p className="flex items-start gap-1.5 rounded-md p-3 text-xs text-muted-foreground bg-surface-card">
              <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
              <span>
                {ar
                  ? "لا توجد مقابلات. أضف ما يخص لوحاتك أنت (مثال شكلي: حرف لاتيني ← حرف عربي من القائمة)."
                  : "Aucune correspondance. Ajoutez celles qui correspondent à VOS plaques (lettre latine → lettre arabe choisie dans la liste)."}
              </span>
            </p>
          )}

          <div className="space-y-2">
            {rows.map((row) => (
              <div key={row.key} className="flex items-end gap-2">
                <div className="w-24 space-y-1.5">
                  <Label htmlFor={`tasrih-letter-latin-${row.key}`} className="text-xs">{ar ? "حرف لاتيني" : "Lettre latine"}</Label>
                  <Input
                    id={`tasrih-letter-latin-${row.key}`}
                    value={row.latinLetter}
                    onChange={(e) => update(row.key, { latinLetter: e.target.value.toUpperCase().slice(0, 1) })}
                    placeholder="A"
                    dir="ltr"
                    className="uppercase"
                  />
                </div>
                <div className="w-24 space-y-1.5">
                  <Label htmlFor={`tasrih-letter-arabic-${row.key}`} className="text-xs">{ar ? "حرف عربي" : "Lettre arabe"}</Label>
                  <Input
                    id={`tasrih-letter-arabic-${row.key}`}
                    value={row.arabicLetter}
                    onChange={(e) => update(row.key, { arabicLetter: e.target.value })}
                    placeholder="أ"
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={ar ? `حذف ${row.latinLetter || ""}`.trim() : `Supprimer la correspondance ${row.latinLetter || ""}`.trim()}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => removeRow(row.key)}
                  title={ar ? "حذف" : "Supprimer"}
                >
                  <AppIcon name="delete" size="sm" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="sm" onClick={addRow} className="gap-1.5">
              <AppIcon name="add" size="sm" />
              {ar ? "إضافة مقابلة" : "Ajouter une correspondance"}
            </Button>
            <Button onClick={save} disabled={saving} className="gap-1.5">
              {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="save" size="sm" />}
              {saving ? (ar ? "جار الحفظ…" : "Enregistrement…") : ar ? "حفظ" : "Enregistrer"}
            </Button>
          </div>

          {/* Alphabet arabe de référence (liste de choix du formulaire) */}
          <div className={cn("rounded-md bg-surface-card p-2.5")}>
            <p className="text-ck-meta font-medium text-muted-foreground">
              {ar ? "الأبجدية العربية المتاحة في الاستمارة" : "Alphabet arabe disponible dans le formulaire"}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ink" dir="rtl">
              {ARABIC_PLATE_LETTERS.join(" · ")}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
