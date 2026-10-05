"use client";

/* ============================================================
   CRÉATION D'UN SINISTRE — phase 1 : saisie de l'événement
   ------------------------------------------------------------
   Formulaire volontairement COURT, pensé pour une saisie sur le
   terrain (mobile d'abord, tactile) :

       véhicule · date/heure · type · ville        → obligatoires
       tout le reste                               → complétable plus tard

   Points de conception :
   - la validation (champs exigés, montants, PV…) est celle de
     src/lib/sinistres/creation.ts — le MÊME module que la route
     POST /api/sinistres, donc jamais de surprise côté serveur ;
   - les listes (types, responsabilités) viennent de
     src/lib/sinistres/declaration.ts : un seul vocabulaire FR/AR ;
   - dès que date + type sont connus, le compte à rebours légal
     (loi 17-99) apparaît via <SinistreDeadlineBanner /> : l'agent
     voit l'échéance AVANT même d'enregistrer ;
   - aucune couleur n'est introduite : uniquement les tokens du
     design system (surface, border, brand, tones) — le thème
     sombre suit sans réglage.
   ============================================================ */

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AppIcon } from "@/components/shared/app-icon";
import { SinistreDeadlineBanner } from "@/components/views/sinistre-deadline";
import { emitCountersRefresh } from "@/lib/refresh-bus";
import { normaliserCreationSinistre } from "@/lib/sinistres/creation";
import { RESPONSABILITES, TYPES_SINISTRE } from "@/lib/sinistres/declaration";

type Lang = "fr" | "ar";

interface OptionVehicule {
  id: string;
  plate?: string;
  brand?: string;
  model?: string;
}

interface OptionAssureur {
  id: string;
  nom?: string;
  nomAr?: string | null;
}

interface Props {
  open: boolean;
  lang: Lang;
  /** Référentiels chargés par la vue via /api/sinistres/options. */
  vehicles: OptionVehicule[];
  assureurs: OptionAssureur[];
  onClose: () => void;
  /** Appelé avec le sinistre créé (201 de la route). */
  onCreated: (sinistre: any) => void;
}

interface Formulaire {
  vehicleId: string;
  dateHeure: string;
  type: string;
  ville: string;
  adresse: string;
  responsabilite: string;
  conducteurNom: string;
  conducteurCin: string;
  blesses: boolean;
  pvPolice: boolean;
  pvNumero: string;
  pvAutorite: string;
  constatAmiable: boolean;
  assureurId: string;
  numeroPolice: string;
  numeroDossierAssureur: string;
  montantEstime: string;
  franchise: string;
  montantChargeClient: string;
  description: string;
}

/** `datetime-local` attend une heure LOCALE : toISOString() rend de l'UTC. */
function maintenantChampLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function formulaireVide(): Formulaire {
  return {
    vehicleId: "",
    dateHeure: maintenantChampLocal(),
    type: "",
    ville: "",
    adresse: "",
    responsabilite: "a_determiner",
    conducteurNom: "",
    conducteurCin: "",
    blesses: false,
    pvPolice: false,
    pvNumero: "",
    pvAutorite: "",
    constatAmiable: false,
    assureurId: "",
    numeroPolice: "",
    numeroDossierAssureur: "",
    montantEstime: "",
    franchise: "",
    montantChargeClient: "",
    description: "",
  };
}

export function SinistreCreateDialog({ open, lang, vehicles, assureurs, onClose, onCreated }: Props) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);
  const [form, setForm] = useState<Formulaire>(formulaireVide);
  const [saving, setSaving] = useState(false);
  const [erreur, setErreur] = useState("");

  const set = <K extends keyof Formulaire>(cle: K, valeur: Formulaire[K]) =>
    setForm((f) => ({ ...f, [cle]: valeur }));

  // Pré-validation live avec le module partagé de la route : le bouton ne
  // s'allume que si ce qu'on s'apprête à envoyer serait accepté.
  const chargeUtile = useMemo(
    () => ({
      ...form,
      assureurId: form.assureurId || null,
      montantEstime: form.montantEstime || null,
      franchise: form.franchise || null,
      montantChargeClient: form.montantChargeClient || null,
    }),
    [form]
  );
  const controle = useMemo(() => normaliserCreationSinistre(chargeUtile), [chargeUtile]);

  async function soumettre() {
    if (!controle.ok) {
      setErreur(controle.erreur);
      return;
    }
    setSaving(true);
    setErreur("");
    try {
      const r = await fetch("/api/sinistres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chargeUtile),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        setErreur(data?.error || tx("Création impossible. Veuillez réessayer.", "تعذر الإنشاء. حاول مرة أخرى."));
        return;
      }
      toast.success(tx(`Sinistre ${data.reference} créé`, `تم إنشاء الحادث ${data.reference}`));
      // Un brouillon non déclaré alimente le compte à rebours de la cloche.
      emitCountersRefresh();
      setForm(formulaireVide());
      onCreated(data);
    } catch {
      setErreur(tx("Réseau indisponible. Veuillez réessayer.", "الشبكة غير متاحة. حاول مرة أخرى."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-[96vw] max-w-2xl overflow-y-auto" dir={ar ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="claims" tone="brand" />
            {tx("Nouveau sinistre", "حادث جديد")}
          </DialogTitle>
          <DialogDescription>
            {tx(
              "Enregistrez l'événement en quelques champs : tiers, pièces et déclaration à l'assureur se complètent ensuite depuis le dossier.",
              "سجّل الحادث في بضع خانات: تُستكمل الأطراف والوثائق والتصريح لشركة التأمين لاحقًا من الملف."
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* --- Événement ------------------------------------------------ */}
          <section className="space-y-3">
            <h3 className="h-eyebrow text-brand-text">{tx("L'événement", "الحادث")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="h-eyebrow">{tx("Véhicule *", "المركبة *")}</Label>
                <Select value={form.vehicleId} onValueChange={(v) => set("vehicleId", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={tx("Choisir un véhicule", "اختر مركبة")} />
                  </SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.brand} {v.model} · <span dir="ltr">{v.plate}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Date et heure *", "التاريخ والساعة *")}</Label>
                <Input
                  type="datetime-local"
                  value={form.dateHeure}
                  max={maintenantChampLocal()}
                  onChange={(e) => set("dateHeure", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Type *", "نوع الحادث *")}</Label>
                <Select value={form.type} onValueChange={(v) => set("type", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={tx("Choisir le type", "اختر النوع")} />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES_SINISTRE.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label[lang]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Ville *", "المدينة *")}</Label>
                <Input
                  value={form.ville}
                  maxLength={120}
                  placeholder={tx("Casablanca…", "الدار البيضاء…")}
                  onChange={(e) => set("ville", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Adresse", "العنوان")}</Label>
                <Input
                  value={form.adresse}
                  maxLength={300}
                  placeholder={tx("Rue, repère, kilomètre…", "الشارع، علامة، كيلومتر…")}
                  onChange={(e) => set("adresse", e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="h-eyebrow">{tx("Responsabilité", "المسؤولية")}</Label>
                <Select value={form.responsabilite} onValueChange={(v) => set("responsabilite", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RESPONSABILITES.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.label[lang]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dès que date + type sont connus, l'échéance légale s'affiche :
                l'agent sait immédiatement combien de temps il lui reste. */}
            {form.dateHeure && form.type && !Number.isNaN(new Date(form.dateHeure).getTime()) && (
              <SinistreDeadlineBanner dateHeure={form.dateHeure} type={form.type} lang={lang} />
            )}
          </section>

          {/* --- Conducteur ------------------------------------------------ */}
          <section className="space-y-3">
            <h3 className="h-eyebrow text-brand-text">
              {tx("Conducteur au moment des faits", "السائق وقت الحادث")}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Nom complet", "الاسم الكامل")}</Label>
                <Input
                  value={form.conducteurNom}
                  maxLength={120}
                  onChange={(e) => set("conducteurNom", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("CIN", "رقم البطاقة الوطنية")}</Label>
                <Input
                  value={form.conducteurCin}
                  maxLength={40}
                  dir="ltr"
                  onChange={(e) => set("conducteurCin", e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* --- Constat et autorités -------------------------------------- */}
          <section className="space-y-3">
            <h3 className="h-eyebrow text-brand-text">{tx("Constat et autorités", "المعاينة والسلطات")}</h3>
            <div className="space-y-1.5">
              <CaseCoche
                coche={form.blesses}
                onChange={(v) => set("blesses", v)}
                libelle={tx("Des personnes sont blessées", "هناك إصابات جسدية")}
              />
              <CaseCoche
                coche={form.constatAmiable}
                onChange={(v) => set("constatAmiable", v)}
                libelle={tx("Constat amiable rempli sur place", "تم ملء المعاينة الودية في عين المكان")}
              />
              <CaseCoche
                coche={form.pvPolice}
                onChange={(v) => set("pvPolice", v)}
                libelle={tx("PV de police ou de gendarmerie", "محضر الشرطة أو الدرك")}
              />
            </div>
            {form.pvPolice && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="h-eyebrow">{tx("N° du PV", "رقم المحضر")}</Label>
                  <Input
                    value={form.pvNumero}
                    maxLength={80}
                    dir="ltr"
                    onChange={(e) => set("pvNumero", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="h-eyebrow">{tx("Autorité", "السلطة")}</Label>
                  <Input
                    value={form.pvAutorite}
                    maxLength={120}
                    placeholder={tx("Police — préfecture…", "الشرطة — المنطقة…")}
                    onChange={(e) => set("pvAutorite", e.target.value)}
                  />
                </div>
              </div>
            )}
          </section>

          {/* --- Assurance --------------------------------------------------- */}
          <section className="space-y-3">
            <h3 className="h-eyebrow text-brand-text">{tx("Assurance", "التأمين")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="h-eyebrow">{tx("Assureur", "شركة التأمين")}</Label>
                <Select value={form.assureurId} onValueChange={(v) => set("assureurId", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={tx("Choisir l'assureur (optionnel)", "اختر شركة التأمين (اختياري)")} />
                  </SelectTrigger>
                  <SelectContent>
                    {assureurs.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {(ar && a.nomAr) || a.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("N° de police", "رقم وثيقة التأمين")}</Label>
                <Input
                  value={form.numeroPolice}
                  maxLength={80}
                  dir="ltr"
                  onChange={(e) => set("numeroPolice", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("N° dossier assureur", "رقم ملف شركة التأمين")}</Label>
                <Input
                  value={form.numeroDossierAssureur}
                  maxLength={80}
                  dir="ltr"
                  onChange={(e) => set("numeroDossierAssureur", e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* --- Montants ---------------------------------------------------- */}
          <section className="space-y-3">
            <h3 className="h-eyebrow text-brand-text">{tx("Montants (MAD)", "المبالغ (درهم)")}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Estimation", "التقدير")}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  dir="ltr"
                  value={form.montantEstime}
                  placeholder="0.00"
                  onChange={(e) => set("montantEstime", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Franchise", "التحمل")}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  dir="ltr"
                  value={form.franchise}
                  placeholder="0.00"
                  onChange={(e) => set("franchise", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="h-eyebrow">{tx("Charge client", "على عاتق العميل")}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  dir="ltr"
                  value={form.montantChargeClient}
                  placeholder="0.00"
                  onChange={(e) => set("montantChargeClient", e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* --- Circonstances ------------------------------------------------ */}
          <section className="space-y-1.5">
            <Label className="h-eyebrow text-brand-text">{tx("Circonstances", "ظروف الحادث")}</Label>
            <Textarea
              value={form.description}
              maxLength={4000}
              rows={3}
              placeholder={tx(
                "Récit bref des faits : conditions, choc, dommages visibles…",
                "وصف موجز للحادث: الظروف، نقطة الاصطدام، الأضرار الظاهرة…"
              )}
              onChange={(e) => set("description", e.target.value)}
            />
          </section>

          {erreur && <p className="text-sm font-medium text-destructive">{erreur}</p>}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={saving} className="w-full sm:w-auto">
            {tx("Annuler", "إلغاء")}
          </Button>
          <Button
            variant="brand"
            onClick={soumettre}
            disabled={saving || !controle.ok}
            className="w-full gap-2 sm:w-auto"
          >
            <AppIcon name={saving ? "loading" : "add"} size="sm" className={saving ? "animate-spin" : undefined} />
            {saving ? tx("Création…", "جارٍ الإنشاء…") : tx("Créer le dossier", "إنشاء الملف")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ligne oui/non tactile : toute la surface est cliquable, pas seulement la case. */
function CaseCoche({
  coche,
  onChange,
  libelle,
}: {
  coche: boolean;
  onChange: (v: boolean) => void;
  libelle: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm transition-colors hover:bg-surface-hover">
      <Checkbox checked={coche} onCheckedChange={(v) => onChange(v === true)} />
      <span>{libelle}</span>
    </label>
  );
}
