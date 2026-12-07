"use client";

/**
 * Paramètres → Tasrih-Saeq : documents (Phase 3).
 *
 *  - documentRetentionDays : DURÉE DE CONSERVATION, paramètre configurable.
 *    Vide par défaut : l'application N'INVENTE AUCUNE durée légale. C'est
 *    l'agence qui la renseigne si une règle interne s'applique.
 *  - maxFileMb : taille maximale d'un fichier téléversé (10 Mo par défaut).
 *  - maxBundleMb : taille maximale du dossier PDF unique (2 Mo, reprise du
 *    guide Tasrih-Saeq / NARSA).
 *
 * Réservé à l'administrateur (l'onglet Paramètres n'est visible que de lui).
 * FR/AR (RTL), mêmes composants et couleurs que l'application.
 */

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/sonner-util";
import { localizeApiError, useI18n } from "@/lib/i18n";

import { AppIcon } from "@/components/shared/app-icon";
import { Skeleton } from "@/components/ui/skeleton";

interface DocumentSettings {
  documentRetentionDays: number | null;
  maxFileMb: number;
  maxBundleMb: number;
  preDeclarationDocNote: string | null;
}

export function TasrihDocumentsSettings() {
  const { lang } = useI18n();
  const ar = lang === "ar";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [retention, setRetention] = useState("");
  const [maxFileMb, setMaxFileMb] = useState("10");
  const [maxBundleMb, setMaxBundleMb] = useState("2");
  const [preDeclarationDocNote, setPreDeclarationDocNote] = useState("");

  const fetchSettings = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch("/api/tasrih/document-settings", { credentials: "include" });
      if (signal?.cancelled) return;
      if (!res.ok) throw new Error();
      const json: DocumentSettings = await res.json();
      if (signal?.cancelled) return;
      setRetention(json.documentRetentionDays === null ? "" : String(json.documentRetentionDays));
      setMaxFileMb(String(json.maxFileMb));
      setMaxBundleMb(String(json.maxBundleMb));
      setPreDeclarationDocNote(json.preDeclarationDocNote || "");
    } catch {
      if (!signal?.cancelled) {
        // Table absente (migration non appliquée) : valeurs par défaut.
        setRetention("");
        setMaxFileMb("10");
        setMaxBundleMb("2");
      }
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    const signal = { cancelled: false };
    void (async () => {
      await Promise.resolve();
      if (!signal.cancelled) await fetchSettings(signal);
    })();
    return () => {
      signal.cancelled = true;
    };
  }, [fetchSettings]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/tasrih/document-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          documentRetentionDays: retention.trim() === "" ? null : Number(retention),
          maxFileMb: Number(maxFileMb),
          maxBundleMb: Number(maxBundleMb),
          preDeclarationDocNote: preDeclarationDocNote.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(localizeApiError(json?.error, lang) || (ar ? "الحفظ غير ممكن" : "Enregistrement impossible."));
        return;
      }
      toast.success(ar ? "تم حفظ إعدادات الوثائق" : "Paramètres documents enregistrés");
      await load();
    } catch {
      toast.error(ar ? "خطأ في الشبكة" : "Erreur réseau");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <AppIcon name="document-locked" tone="success" size="sm" />
          {ar ? "الوثائق — التخزين الآمن" : "Documents — stockage sécurisé"}
        </CardTitle>
        <CardDescription>
          {ar
            ? "تُحفظ الوثائق (بطاقة الهوية، جواز السفر، رخصة السياقة، إثبات التكليف) في تخزين خاص، ولا تُعرض إلا عبر روابط موقّعة قصيرة الأجل."
            : "Les pièces (CNIE, passeport, permis, justificatif d'affectation) sont conservées dans un stockage privé et consultées uniquement via des liens signés à durée courte."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div role="status" aria-busy="true" aria-label={ar ? "جارٍ تحميل الإعدادات" : "Chargement des paramètres"}>
            <Skeleton className="h-24" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-retention">
                  {ar ? "مدة الحفظ (أيام)" : "Durée de conservation (jours)"}
                </Label>
                <Input
                  id="tasrih-retention"
                  type="number"
                  min="1"
                  value={retention}
                  onChange={(e) => setRetention(e.target.value)}
                  placeholder={ar ? "غير محددة" : "Aucune durée"}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-max-file">
                  {ar ? "حجم الملف الأقصى (ميغابايت)" : "Taille max d'un fichier (Mo)"}
                </Label>
                <Input
                  id="tasrih-max-file"
                  type="number"
                  min="1"
                  max="50"
                  value={maxFileMb}
                  onChange={(e) => setMaxFileMb(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tasrih-max-bundle">
                  {ar ? "حجم الملف الموحد الأقصى (ميغابايت)" : "Taille max du dossier unique (Mo)"}
                </Label>
                <Input
                  id="tasrih-max-bundle"
                  type="number"
                  min="1"
                  max="10"
                  value={maxBundleMb}
                  onChange={(e) => setMaxBundleMb(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tasrih-pre-declaration-note">{ar ? "ملاحظة حول وثيقة إثبات التصريح المسبق (اختيارية)" : "Note justificatif déclaration préalable (facultative)"}</Label>
              <Input id="tasrih-pre-declaration-note" value={preDeclarationDocNote} onChange={(e) => setPreDeclarationDocNote(e.target.value)} placeholder={ar ? "لم يحدّد الدليل نوع الوثيقة المطلوبة. يُرجى التحقق مع الوكالة الوطنية للسلامة الطرقية." : "Type de pièce justificative non précisé dans le guide : à vérifier avec NARSA"} maxLength={500} />
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-surface-card-hover p-3 text-xs leading-relaxed text-muted-foreground">
              <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
              <span>
                {ar
                  ? "مدة الحفظ اختيارية تماماً: التطبيق لا يفرض أي مدة قانونية. الحد الأقصى للملف الموحد (2 ميغابايت) مأخوذ من دليل NARSA."
                  : "Durée de conservation facultative : l'application n'impose AUCUNE durée légale (laissez vide si aucune règle ne s'applique). La limite du dossier PDF unique (2 Mo) est reprise du guide NARSA."}
              </span>
            </p>

            <Button onClick={save} disabled={saving} className="gap-1.5">
              {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="save" size="sm" />}
              {ar ? "حفظ" : "Enregistrer"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
