"use client";

/* ============================================================
   ASSISTANT DE DÉCLARATION — phase 2 du module Sinistres
   ------------------------------------------------------------
   Quatre étapes, dans l'ordre où l'agent reconstitue un dossier :

       1. circonstances  — météo, voie, choc, récit libre
       2. tiers          — tiers impliqués, témoins, blessés
       3. documents      — check-list des pièces à joindre
       4. récapitulatif  — PDF FR/AR + message prêt à envoyer

   Points de conception :
   - les listes de choix, la check-list et le message viennent de
     src/lib/sinistres/declaration.ts (pur, testé) ;
   - l'échéance vient de src/lib/sinistres/delais.ts, affichée en
     permanence par <SinistreDeadlineBanner /> ;
   - chaque étape est enregistrable en brouillon : l'agent peut
     fermer et reprendre plus tard (declaration_etape en base) ;
   - seule la dernière étape écrit la déclaration (canal + date),
     ce qui est l'acte qui arrête le compte à rebours.
   ============================================================ */

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import { SinistreDeadlineBanner } from "@/components/views/sinistre-deadline";
import { SinistreDocumentsSection } from "@/components/views/sinistre-documents-section";
import { emitCountersRefresh } from "@/lib/refresh-bus";
import { cn } from "@/lib/utils";
import {
  CANAUX_DECLARATION,
  CIRCONSTANCES_VIDES,
  ETAPES_DECLARATION,
  ETAT_CHAUSSEE,
  LUMINOSITE,
  METEO,
  POINT_CHOC,
  RESPONSABILITES,
  TIERS_VIDE,
  TYPES_PARTIE,
  TYPES_SINISTRE,
  TYPE_VOIE,
  construireMessageAssureur,
  libelleOption,
  normaliserCirconstances,
  normaliserPieces,
  objetMessageAssureur,
  piecesAttendues,
  piecesManquantes,
  type ContextePieces,
  type DeclarationCirconstances,
  type DeclarationPiece,
  type DeclarationTiers,
  type DonneesDeclaration,
  type OptionChoix,
} from "@/lib/sinistres/declaration";

type Lang = "fr" | "ar";

interface Props {
  /** Sinistre complet tel que renvoyé par GET /api/sinistres/[id]. */
  claim: any;
  lang: Lang;
  /** Paramètres d'agence affichés dans le message (facultatifs). */
  agence?: { nom?: string; ville?: string; telephone?: string; email?: string } | null;
  open: boolean;
  onClose: () => void;
  /** Appelé après un enregistrement réussi, avec le sinistre à jour. */
  onSaved?: (sinistre: any) => void;
}

// -----------------------------------------------------------------------------
// Petits composants partagés
// -----------------------------------------------------------------------------

function ChampSelect({
  id,
  label,
  value,
  onChange,
  options,
  lang,
  placeholder,
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  options: readonly OptionChoix[];
  lang: Lang;
  placeholder: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="h-eyebrow">{label}</Label>
      <Select value={value ?? "—"} onValueChange={(v) => onChange(v === "—" ? null : v)}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="—">{placeholder}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.label[lang]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function ChampOuiNon({
  label,
  value,
  onChange,
  lang,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  lang: Lang;
}) {
  const ar = lang === "ar";
  const choix: { id: string; texte: string }[] = [
    { id: "oui", texte: ar ? "نعم" : "Oui" },
    { id: "non", texte: ar ? "لا" : "Non" },
    { id: "nsp", texte: ar ? "غير محدد" : "Non précisé" },
  ];
  const actuel = value === null ? "nsp" : value ? "oui" : "non";
  return (
    <div className="space-y-1.5">
      <Label className="h-eyebrow">{label}</Label>
      <div className="flex gap-1.5" role="group" aria-label={label}>
        {choix.map((c) => (
          <Button
            key={c.id}
            type="button"
            size="sm"
            aria-pressed={actuel === c.id}
            variant={actuel === c.id ? "brand" : "outline"}
            className="flex-1"
            onClick={() => onChange(c.id === "nsp" ? null : c.id === "oui")}
          >
            {c.texte}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Zone de texte copiable (même ergonomie que le panneau Tasrih). */
function BlocCopiable({
  id,
  titre,
  valeur,
  lang,
  lignes = 12,
}: {
  id: string;
  titre: string;
  valeur: string;
  lang: Lang;
  lignes?: number;
}) {
  const ar = lang === "ar";
  const [copie, setCopie] = useState(false);
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(valeur);
      setCopie(true);
      toast(ar ? "تم النسخ" : "Copié");
      setTimeout(() => setCopie(false), 1500);
    } catch {
      toast(ar ? "تعذّر النسخ" : "Copie impossible");
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="h-eyebrow">{titre}</Label>
        <Button type="button" size="sm" variant="outline" onClick={copier}>
          <AppIcon name={copie ? "check" : "copy"} size="sm" className="me-1.5" />
          {copie ? (ar ? "تم النسخ" : "Copié") : ar ? "نسخ" : "Copier"}
        </Button>
      </div>
      <Textarea
        id={id}
        readOnly
        rows={lignes}
        value={valeur}
        dir={ar ? "rtl" : "ltr"}
        className="text-sm leading-relaxed"
      />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Assistant
// -----------------------------------------------------------------------------

export function SinistreDeclarationWizard({ claim, lang, agence, open, onClose, onSaved }: Props) {
  const ar = lang === "ar";
  const tx = (fr: string, arabe: string) => (ar ? arabe : fr);

  const [etape, setEtape] = useState(0);
  const [enregistrement, setEnregistrement] = useState(false);
  const [circonstances, setCirconstances] = useState<DeclarationCirconstances>(CIRCONSTANCES_VIDES);
  const [tiers, setTiers] = useState<DeclarationTiers[]>([]);
  const [pieces, setPieces] = useState<DeclarationPiece[]>([]);
  const [canal, setCanal] = useState<string | null>(null);
  const [accuse, setAccuse] = useState("");
  const [langueMessage, setLangueMessage] = useState<Lang>(lang);
  // Phase 3 — incrémenté par la section « pièces » à chaque dépôt/retrait.
  const [rafraichirPieces, setRafraichirPieces] = useState(0);

  // Hydratation depuis le dossier. Elle a lieu PENDANT LE RENDU et non dans
  // un effet : React recommande ce schéma pour réinitialiser un état local
  // quand une prop change, et il évite le rendu intermédiaire avec un
  // formulaire vide (cf. « You Might Not Need an Effect »).
  const cleDossier = open ? String(claim?.id ?? "") : "";
  const [cleHydratee, setCleHydratee] = useState("");
  if (cleDossier !== cleHydratee) {
    setCleHydratee(cleDossier);
    if (cleDossier) {
      // Les JSONB peuvent venir d'une version antérieure de l'assistant :
      // tout passe par les normaliseurs de declaration.ts.
      const c = normaliserCirconstances(claim?.declarationCirconstances);
      if (!c.recit && claim?.description) c.recit = String(claim.description);
      setCirconstances(c);
      setPieces(normaliserPieces(claim?.declarationPieces));
      setTiers(
        (claim?.parties ?? []).map((p: any) => ({
          ...TIERS_VIDE,
          typePartie: ["tiers", "temoin", "blesse"].includes(p.typePartie) ? p.typePartie : "tiers",
          nom: p.nom ?? "",
          cin: p.cin ?? "",
          telephone: p.telephone ?? "",
          adresse: p.adresse ?? "",
          vehicleImmatriculation: p.vehicleImmatriculation ?? "",
          assureur: p.assureur ?? "",
          numeroPolice: p.numeroPolice ?? "",
          observations: p.observations ?? "",
        }))
      );
      setCanal(claim?.canalDeclaration ?? null);
      setAccuse(claim?.accuseReception ?? "");
      setEtape(Math.min(3, Math.max(0, Number(claim?.declarationEtape) || 0)));
      setLangueMessage(lang);
    }
  }

  const contexte: ContextePieces = useMemo(
    () => ({
      type: claim?.type ?? "collision",
      blesses: Boolean(claim?.blesses),
      pvPolice: Boolean(claim?.pvPolice),
      constatAmiable: Boolean(claim?.constatAmiable),
      avecTiers: tiers.some((t) => t.typePartie === "tiers"),
    }),
    [claim, tiers]
  );

  const attendues = useMemo(() => piecesAttendues(contexte), [contexte]);
  const manquantes = useMemo(() => piecesManquantes(contexte, pieces), [contexte, pieces]);

  // PHASE 3 — `pieces` n'est plus saisi à la main : il est SYNCHRONISÉ avec
  // les fichiers réellement présents dans le bucket. C'est cette liste qui
  // est persistée et imprimée dans le tableau « pièces jointes » du PDF :
  // la faire dériver du stockage interdit au document d'annoncer une pièce
  // que l'assureur ne recevra pas.
  useEffect(() => {
    if (!open || !claim?.id) return;
    let annule = false;
    fetch(`/api/sinistres/${claim.id}/documents`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (annule || !d?.dossier) return;
        setPieces(
          d.dossier.lignes.map((l: { id: string; etat: string }) => ({
            id: l.id,
            fournie: l.etat === "fournie" || l.etat === "saisie",
            reference: "",
          }))
        );
      })
      .catch(() => {
        /* la check-list reste simplement vide : jamais bloquant */
      });
    return () => {
      annule = true;
    };
  }, [open, claim?.id, rafraichirPieces]);

  /** Vue « déclaration » assemblée côté client pour l'aperçu du message. */
  const donnees: DonneesDeclaration = useMemo(
    () => ({
      reference: claim?.reference ?? "",
      dateHeure: claim?.dateHeure ?? new Date().toISOString(),
      ville: claim?.ville ?? "",
      adresse: claim?.adresse ?? null,
      type: claim?.type ?? "collision",
      responsabilite: claim?.responsabilite ?? "a_determiner",
      blesses: Boolean(claim?.blesses),
      constatAmiable: Boolean(claim?.constatAmiable),
      pvPolice: Boolean(claim?.pvPolice),
      pvNumero: claim?.pvNumero ?? null,
      pvAutorite: claim?.pvAutorite ?? null,
      vehicule: {
        marque: claim?.vehicle?.brand ?? "",
        modele: claim?.vehicle?.model ?? "",
        plaque: claim?.vehicle?.plate ?? "",
        annee: claim?.vehicle?.year ?? null,
      },
      conducteurNom: claim?.conducteurNom ?? null,
      conducteurCin: claim?.conducteurCin ?? null,
      reservationReference: claim?.reservation?.reference ?? null,
      assureurNom: (ar && claim?.assureur?.nomAr) || claim?.assureur?.nom || null,
      numeroPolice: claim?.numeroPolice ?? null,
      numeroDossierAssureur: claim?.numeroDossierAssureur ?? null,
      montantEstime: Number(claim?.montantEstime ?? 0) || null,
      franchise: Number(claim?.franchise ?? 0) || null,
      circonstances,
      tiers,
      pieces,
      agence: {
        nom: agence?.nom || "—",
        ville: agence?.ville || null,
        telephone: agence?.telephone || null,
        email: agence?.email || null,
      },
    }),
    [claim, circonstances, tiers, pieces, agence, ar]
  );

  const message = useMemo(
    () => construireMessageAssureur(donnees, langueMessage),
    [donnees, langueMessage]
  );
  const objet = useMemo(() => objetMessageAssureur(donnees, langueMessage), [donnees, langueMessage]);

  const dejaDeclare = Boolean(claim?.dateDeclaration);

  async function enregistrer(declarer: boolean) {
    if (declarer && !canal) {
      toast(tx("Choisissez d'abord le canal de déclaration.", "اختر أولاً قناة التصريح."));
      return;
    }
    setEnregistrement(true);
    try {
      const r = await fetch(`/api/sinistres/${claim.id}/declaration`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          etape: declarer ? 4 : etape + 1,
          circonstances,
          tiers,
          pieces,
          canal,
          message: declarer ? message : null,
          accuseReception: accuse,
          declarer,
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        toast(data?.error || tx("Enregistrement impossible.", "تعذر الحفظ."));
        return;
      }
      toast(
        declarer
          ? tx("Déclaration enregistrée.", "تم تسجيل التصريح.")
          : tx("Brouillon enregistré.", "تم حفظ المسودة.")
      );
      // La cloche doit refléter immédiatement la disparition de l'échéance.
      emitCountersRefresh();
      onSaved?.(data?.sinistre);
      if (declarer) onClose();
    } finally {
      setEnregistrement(false);
    }
  }

  function majTiers(index: number, patch: Partial<DeclarationTiers>) {
    setTiers((l) => l.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }

  const urlPdf = (langue: Lang) =>
    `/api/sinistres/${claim?.id}/declaration/pdf?lang=${langue}&download=1`;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-h-[92vh] w-[96vw] max-w-4xl overflow-y-auto"
        dir={ar ? "rtl" : "ltr"}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="document-add" tone="neutral" />
            {tx("Déclaration à l'assureur", "التصريح لدى شركة التأمين")} · {claim?.reference}
          </DialogTitle>
          <DialogDescription>
            {libelleOption(TYPES_SINISTRE, claim?.type, lang)} · {claim?.ville} ·{" "}
            {claim?.vehicle?.plate}
          </DialogDescription>
        </DialogHeader>

        <SinistreDeadlineBanner
          dateHeure={claim?.dateHeure}
          type={claim?.type}
          dateDeclaration={claim?.dateDeclaration}
          lang={lang}
        />

        {/* --- Fil des étapes ------------------------------------------- */}
        <ol className="flex flex-wrap gap-2">
          {ETAPES_DECLARATION.map((e, i) => {
            const actif = i === etape;
            const fait = i < etape;
            return (
              <li key={e.id} className="flex-1 min-w-[140px]">
                <button
                  type="button"
                  aria-current={actif ? "step" : undefined}
                  onClick={() => setEtape(i)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start transition-colors bg-surface-card",
                    actif
                      ? "bg-surface-card-hover"
                      : fait
                        ? "bg-success/5"
                        : "hover:bg-surface-card-hover"
                  )}
                >
                  <AppIcon
                    name={(fait ? "success" : e.icone) as AppIconName}
                    size="sm"
                    tone={actif ? "neutral" : fait ? "success" : "neutral"}
                  />
                  <span className="min-w-0">
                    <span className="h-ref block">
                      {tx("Étape", "خطوة")} {i + 1}
                    </span>
                    <span className="block truncate text-sm font-medium">{e.titre[lang]}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* --- Étape 1 : circonstances ----------------------------------- */}
        {etape === 0 && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <ChampSelect
                id="sinistre-declaration-meteo"
                label={tx("Météo", "الأحوال الجوية")}
                value={circonstances.meteo}
                onChange={(v) => setCirconstances((c) => ({ ...c, meteo: v }))}
                options={METEO}
                lang={lang}
                placeholder={tx("Non précisé", "غير محدد")}
              />
              <ChampSelect
                id="sinistre-declaration-luminosite"
                label={tx("Luminosité", "الإضاءة")}
                value={circonstances.luminosite}
                onChange={(v) => setCirconstances((c) => ({ ...c, luminosite: v }))}
                options={LUMINOSITE}
                lang={lang}
                placeholder={tx("Non précisé", "غير محدد")}
              />
              <ChampSelect
                id="sinistre-declaration-type-voie"
                label={tx("Type de voie", "نوع الطريق")}
                value={circonstances.typeVoie}
                onChange={(v) => setCirconstances((c) => ({ ...c, typeVoie: v }))}
                options={TYPE_VOIE}
                lang={lang}
                placeholder={tx("Non précisé", "غير محدد")}
              />
              <ChampSelect
                id="sinistre-declaration-etat-chaussee"
                label={tx("État de la chaussée", "حالة الطريق")}
                value={circonstances.etatChaussee}
                onChange={(v) => setCirconstances((c) => ({ ...c, etatChaussee: v }))}
                options={ETAT_CHAUSSEE}
                lang={lang}
                placeholder={tx("Non précisé", "غير محدد")}
              />
              <ChampSelect
                id="sinistre-declaration-point-choc"
                label={tx("Point de choc", "نقطة الصدم")}
                value={circonstances.pointChoc}
                onChange={(v) => setCirconstances((c) => ({ ...c, pointChoc: v }))}
                options={POINT_CHOC}
                lang={lang}
                placeholder={tx("Non précisé", "غير محدد")}
              />
              <div className="space-y-1.5">
                <Label htmlFor="sinistre-declaration-vitesse" className="h-eyebrow">{tx("Vitesse estimée (km/h)", "السرعة التقريبية (كلم/س)")}</Label>
                <Input
                  id="sinistre-declaration-vitesse"
                  type="number"
                  min={0}
                  max={400}
                  dir="ltr"
                  value={circonstances.vitesseEstimee ?? ""}
                  onChange={(e) =>
                    setCirconstances((c) => ({
                      ...c,
                      vitesseEstimee: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                />
              </div>
              <ChampOuiNon
                label={tx("Véhicule roulant", "المركبة قابلة للسير")}
                value={circonstances.vehiculeRoulant}
                onChange={(v) => setCirconstances((c) => ({ ...c, vehiculeRoulant: v }))}
                lang={lang}
              />
              <ChampOuiNon
                label={tx("Remorquage", "جر المركبة")}
                value={circonstances.remorquage}
                onChange={(v) => setCirconstances((c) => ({ ...c, remorquage: v }))}
                lang={lang}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sinistre-declaration-degats" className="h-eyebrow">{tx("Dégâts apparents", "الأضرار الظاهرة")}</Label>
              <Input
                id="sinistre-declaration-degats"
                value={circonstances.degatsApparents}
                onChange={(e) => setCirconstances((c) => ({ ...c, degatsApparents: e.target.value }))}
                placeholder={tx(
                  "Aile avant droite enfoncée, optique cassé…",
                  "الجناح الأمامي الأيمن منبعج، المصباح مكسور…"
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sinistre-declaration-recit" className="h-eyebrow">{tx("Déroulé des faits", "وصف الحادث")}</Label>
              <Textarea
                id="sinistre-declaration-recit"
                rows={6}
                value={circonstances.recit}
                onChange={(e) => setCirconstances((c) => ({ ...c, recit: e.target.value }))}
                placeholder={tx(
                  "Décrivez précisément la chronologie : trajet, manœuvre, signalisation, point d'impact.",
                  "صف التسلسل الزمني بدقة: المسار، المناورة، الإشارات، نقطة الاصطدام."
                )}
              />
              <p className="h-ref">
                {tx(
                  "Ce récit est repris mot pour mot dans le PDF et dans le message à l'assureur.",
                  "يُنقل هذا الوصف حرفياً إلى ملف PDF وإلى الرسالة الموجهة لشركة التأمين."
                )}
              </p>
            </div>
          </div>
        )}

        {/* --- Étape 2 : tiers ------------------------------------------- */}
        {etape === 1 && (
          <div className="space-y-3">
            <p className="h-meta">
              {tx(
                "Tiers impliqués, témoins et blessés. Ces lignes remplacent celles déjà enregistrées sur le dossier.",
                "الأطراف المعنية والشهود والمصابون. تحل هذه السطور محل المسجلة سابقاً في الملف."
              )}
            </p>

            {tiers.length === 0 && (
              <Card className="p-4 text-center">
                <AppIcon name="clients" tone="neutral" size="xl" className="mx-auto mb-2" />
                <p className="h-meta">
                  {tx("Aucun tiers ni témoin enregistré.", "لا يوجد أي طرف أو شاهد مسجل.")}
                </p>
              </Card>
            )}

            {tiers.map((t, i) => (
              <Card key={i} className="space-y-3 p-4">
                <div className="flex items-center gap-2">
                  <Select
                    value={t.typePartie}
                    onValueChange={(v) => majTiers(i, { typePartie: v as DeclarationTiers["typePartie"] })}
                  >
                    <SelectTrigger className="w-44" aria-label={tx("Type de partie", "نوع الطرف")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TYPES_PARTIE.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.label[lang]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex-1" />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={tx(`Retirer la partie ${i + 1}`, `إزالة الطرف ${i + 1}`)}
                    onClick={() => setTiers((l) => l.filter((_, j) => j !== i))}
                  >
                    <AppIcon name="delete" size="sm" tone="danger" />
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Input
                    value={t.nom}
                    onChange={(e) => majTiers(i, { nom: e.target.value })}
                    placeholder={tx("Nom et prénom *", "الاسم الكامل *")}
                    aria-label={tx("Nom et prénom", "الاسم الكامل")}
                  />
                  <Input
                    value={t.cin}
                    onChange={(e) => majTiers(i, { cin: e.target.value })}
                    placeholder={tx("CIN", "البطاقة الوطنية")}
                    aria-label={tx("CIN", "البطاقة الوطنية")}
                  />
                  <Input
                    value={t.telephone}
                    onChange={(e) => majTiers(i, { telephone: e.target.value })}
                    placeholder={tx("Téléphone", "الهاتف")}
                    aria-label={tx("Téléphone", "الهاتف")}
                    dir="ltr"
                  />
                  {t.typePartie === "tiers" && (
                    <>
                      <Input
                        value={t.vehicleImmatriculation}
                        onChange={(e) => majTiers(i, { vehicleImmatriculation: e.target.value })}
                        placeholder={tx("Immatriculation", "رقم التسجيل")}
                        aria-label={tx("Immatriculation", "رقم التسجيل")}
                        dir="ltr"
                      />
                      <Input
                        value={t.assureur}
                        onChange={(e) => majTiers(i, { assureur: e.target.value })}
                        placeholder={tx("Assureur du tiers", "شركة تأمين الطرف الآخر")}
                        aria-label={tx("Assureur du tiers", "شركة تأمين الطرف الآخر")}
                      />
                      <Input
                        value={t.numeroPolice}
                        onChange={(e) => majTiers(i, { numeroPolice: e.target.value })}
                        placeholder={tx("N° de police", "رقم الوثيقة")}
                        aria-label={tx("N° de police", "رقم الوثيقة")}
                        dir="ltr"
                      />
                    </>
                  )}
                  <Input
                    className="sm:col-span-2 lg:col-span-3"
                    value={t.observations}
                    onChange={(e) => majTiers(i, { observations: e.target.value })}
                    placeholder={tx("Observations", "ملاحظات")}
                    aria-label={tx("Observations", "ملاحظات")}
                  />
                </div>
              </Card>
            ))}

            <Button
              type="button"
              variant="outline"
              onClick={() => setTiers((l) => [...l, { ...TIERS_VIDE }])}
            >
              <AppIcon name="add" size="sm" className="me-1.5" />
              {tx("Ajouter un tiers ou un témoin", "إضافة طرف أو شاهد")}
            </Button>
          </div>
        )}

        {/* --- Étape 3 : documents --------------------------------------- */}
        {/* PHASE 3 — la check-list n'est plus déclarative : elle reflète les
            pièces RÉELLEMENT téléversées dans le bucket privé du dossier.
            Plus de case à cocher à la main, donc plus d'écart possible entre
            ce que l'agent affirme et ce que l'assureur recevra. */}
        {etape === 2 && (
          <div className="space-y-3">
            <p className="h-meta">
              {tx(
                "Déposez les pièces du dossier. La check-list s'adapte au sinistre et passe au vert dès que le fichier est présent.",
                "أودع وثائق الملف. تتكيف قائمة التحقق مع الحادث وتتحول إلى الأخضر بمجرد توفر الملف."
              )}
            </p>

            <SinistreDocumentsSection
              sinistreId={claim.id}
              lang={lang}
              onChange={() => setRafraichirPieces((n) => n + 1)}
            />
          </div>
        )}

        {/* --- Étape 4 : récapitulatif ----------------------------------- */}
        {etape === 3 && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl p-3 bg-surface-card">
                <p className="h-eyebrow mb-2 text-ink">{tx("Dossier", "الملف")}</p>
                <Ligne label={tx("Véhicule", "المركبة")} value={<>{claim?.vehicle?.brand ?? ""} {claim?.vehicle?.model ?? ""} · <PlateBadge plate={claim?.vehicle?.plate ?? ""} compact /></>} />
                <Ligne label={tx("Nature", "الطبيعة")} value={libelleOption(TYPES_SINISTRE, claim?.type, lang)} />
                <Ligne label={tx("Responsabilité", "المسؤولية")} value={libelleOption(RESPONSABILITES, claim?.responsabilite, lang)} />
                <Ligne label={tx("Tiers / témoins", "الأطراف / الشهود")} value={String(tiers.length)} />
                <Ligne
                  label={tx("Pièces réunies", "الوثائق المجمعة")}
                  value={`${pieces.filter((p) => p.fournie).length} / ${attendues.length}`}
                />
              </div>

              <div className="space-y-3 rounded-xl p-3 bg-surface-card">
                <p className="h-eyebrow text-ink">{tx("Déclaration pré-remplie", "تصريح مُعبأ مسبقاً")}</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={urlPdf("fr")} target="_blank" rel="noopener noreferrer">
                      <AppIcon name="download" size="sm" className="me-1.5" />
                      PDF français
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={urlPdf("ar")} target="_blank" rel="noopener noreferrer">
                      <AppIcon name="download" size="sm" className="me-1.5" />
                      PDF العربية
                    </a>
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sinistre-declaration-canal" className="h-eyebrow">{tx("Canal de déclaration", "قناة التصريح")}</Label>
                  <Select value={canal ?? "—"} onValueChange={(v) => setCanal(v === "—" ? null : v)}>
                    <SelectTrigger id="sinistre-declaration-canal">
                      <SelectValue placeholder={tx("Choisir…", "اختر…")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="—">{tx("Choisir…", "اختر…")}</SelectItem>
                      {CANAUX_DECLARATION.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.label[lang]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="h-ref">
                    {tx(
                      "Privilégiez un canal laissant une trace écrite (e-mail, portail, dépôt avec accusé).",
                      "فضّل قناة تترك أثراً كتابياً (بريد إلكتروني، بوابة، إيداع بوصل)."
                    )}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sinistre-declaration-accuse" className="h-eyebrow">{tx("Accusé de réception", "وصل التوصل")}</Label>
                  <Input
                    id="sinistre-declaration-accuse"
                    value={accuse}
                    onChange={(e) => setAccuse(e.target.value)}
                    placeholder={tx("Référence remise par l'assureur", "المرجع المسلم من شركة التأمين")}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="h-eyebrow">{tx("Message à l'assureur", "الرسالة إلى شركة التأمين")}</Label>
                <div className="flex gap-1">
                  {(["fr", "ar"] as Lang[]).map((l) => (
                    <Button
                      key={l}
                      type="button"
                      size="sm"
                      variant={langueMessage === l ? "brand" : "outline"}
                      onClick={() => setLangueMessage(l)}
                    >
                      {l === "fr" ? "Français" : "العربية"}
                    </Button>
                  ))}
                </div>
              </div>
              <BlocCopiable id="sinistre-declaration-objet" titre={tx("Objet", "الموضوع")} valeur={objet} lang={langueMessage} lignes={2} />
              <BlocCopiable id="sinistre-declaration-message" titre={tx("Corps du message", "نص الرسالة")} valeur={message} lang={langueMessage} />
            </div>
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={etape === 0}
              onClick={() => setEtape((e) => Math.max(0, e - 1))}
            >
              <AppIcon name="chevron-left" size="sm" className="me-1" />
              {tx("Précédent", "السابق")}
            </Button>
            {etape < 3 ? (
              <Button type="button" onClick={() => setEtape((e) => Math.min(3, e + 1))}>
                {tx("Suivant", "التالي")}
                <AppIcon name="chevron-right" size="sm" className="ms-1" />
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={enregistrement} onClick={() => enregistrer(false)}>
              <AppIcon name="save" size="sm" className="me-1.5" />
              {tx("Enregistrer le brouillon", "حفظ المسودة")}
            </Button>
            <Button type="button" disabled={enregistrement || dejaDeclare} onClick={() => enregistrer(true)}>
              <AppIcon name="send" size="sm" className="me-1.5" />
              {dejaDeclare
                ? tx("Déjà déclaré", "تم التصريح")
                : tx("Marquer comme déclaré", "تسجيل كمُصرَّح به")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Ligne({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <span className="h-meta">{label}</span>
      <span className="text-end text-sm font-medium">{value || "—"}</span>
    </div>
  );
}
