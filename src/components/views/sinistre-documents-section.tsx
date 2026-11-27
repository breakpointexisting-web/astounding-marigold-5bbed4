"use client";

// =============================================================================
// Sinistres — phase 3 : PIÈCES DU DOSSIER (téléversement, aperçu, check-list).
//
// Trois responsabilités :
//  1. téléverser des pièces en DIRECT vers le bucket privé (3 temps :
//     initiation → PUT navigateur → confirmation serveur), avec compression
//     des photos avant l'envoi ;
//  2. afficher la check-list CONTEXTUELLE des pièces obligatoires et
//     l'indicateur « dossier complet », alimentés par les fichiers
//     RÉELLEMENT présents — plus aucune case à cocher déclarative ;
//  3. ouvrir une pièce via une URL signée de 60 secondes, obtenue seulement
//     au clic (aucune URL de stockage ne transite dans l'état client).
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppIcon } from "@/components/shared/app-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/lib/format";
import {
  PIECES_FICHIER,
  SINISTRE_DOCUMENT_ACCEPT,
  TYPES_DOCUMENT_HORS_CHECKLIST,
  VUES_PHOTO,
  libelleDossier,
  libelleTypeDocument,
  libelleVuePhoto,
  typeAccepteVue,
  type DocumentSinistre,
  type EvaluationDossier,
  type LignePiece,
} from "@/lib/sinistres/documents";
import { compresserImage, creerApercu, revokeApercu } from "@/lib/sinistres/image-compression";
import type { Lang } from "@/lib/sinistres/declaration";

interface Props {
  sinistreId: string;
  lang: Lang;
  /** Prévient le parent qu'une pièce a changé (rafraîchit les compteurs). */
  onChange?: () => void;
}

interface EtatApi {
  documents: DocumentSinistre[];
  dossier: EvaluationDossier;
  stockageConfigure: boolean;
  maxFichierMo: number;
  permissions: { televerser: boolean; supprimer: boolean };
}

/** Une pièce en cours d'envoi (barre de progression + aperçu local). */
interface EnvoiEnCours {
  cle: string;
  nom: string;
  type: string;
  apercu: string | null;
  etape: "compression" | "envoi" | "verification" | "erreur";
  gain: { avant: number; apres: number } | null;
  erreur?: string;
}

export function SinistreDocumentsSection({ sinistreId, lang, onChange }: Props) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);

  const [etat, setEtat] = useState<EtatApi | null>(null);
  const [chargement, setChargement] = useState(true);
  const [envois, setEnvois] = useState<EnvoiEnCours[]>([]);
  const [typeChoisi, setTypeChoisi] = useState<string>("photos_degats");
  const [vueChoisie, setVueChoisie] = useState<string>("avant");
  const [erreur, setErreur] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const charger = useCallback(async () => {
    try {
      const r = await fetch(`/api/sinistres/${sinistreId}/documents`);
      if (r.ok) setEtat(await r.json());
    } finally {
      setChargement(false);
    }
  }, [sinistreId]);

  useEffect(() => {
    charger();
  }, [charger]);

  // Les aperçus locaux sont des object URLs : à révoquer au démontage pour
  // ne pas fuir de mémoire. On passe par une ref plutôt que par la
  // dépendance `envois` — sinon le nettoyage se déclencherait à CHAQUE
  // changement de liste et révoquerait des aperçus encore affichés.
  const envoisRef = useRef<EnvoiEnCours[]>([]);
  useEffect(() => {
    envoisRef.current = envois;
  }, [envois]);
  useEffect(() => () => envoisRef.current.forEach((e) => revokeApercu(e.apercu)), []);

  // --------------------------------------------------------------------------
  // Téléversement en trois temps
  // --------------------------------------------------------------------------
  async function televerser(fichier: File, type: string, vue: string | null) {
    const cle = `${Date.now()}-${fichier.name}`;
    const majEnvoi = (patch: Partial<EnvoiEnCours>) =>
      setEnvois((liste) => liste.map((e) => (e.cle === cle ? { ...e, ...patch } : e)));

    setEnvois((liste) => [
      ...liste,
      { cle, nom: fichier.name, type, apercu: creerApercu(fichier), etape: "compression", gain: null },
    ]);

    try {
      // 1. Compression côté navigateur (photos uniquement).
      const resultat = await compresserImage(fichier);
      majEnvoi({
        etape: "envoi",
        gain: resultat.compresse
          ? { avant: resultat.tailleOrigine, apres: resultat.tailleFinale }
          : null,
      });
      const aEnvoyer = resultat.fichier;

      // 2. Initiation : le serveur attribue un chemin et signe l'URL.
      const init = await fetch(`/api/sinistres/${sinistreId}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          vue,
          mimeType: aEnvoyer.type,
          taille: aEnvoyer.size,
        }),
      });
      const initData = await init.json();
      if (!init.ok) throw new Error(initData.error || tx("Préparation impossible.", "تعذر التحضير."));

      // 3. Envoi DIRECT vers le bucket : ne passe par aucune fonction serveur.
      const put = await fetch(initData.upload.url, {
        method: "PUT",
        headers: { "Content-Type": aEnvoyer.type },
        body: aEnvoyer,
      });
      if (!put.ok) throw new Error(tx("Envoi du fichier échoué.", "فشل إرسال الملف."));

      // 4. Confirmation : le serveur revérifie le contenu réellement déposé.
      majEnvoi({ etape: "verification" });
      const confirm = await fetch(`/api/sinistres/${sinistreId}/documents/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: initData.upload.path,
          token: initData.token,
          type,
          vue,
          nomFichier: fichier.name,
          tailleOrigine: resultat.tailleOrigine,
        }),
      });
      const confirmData = await confirm.json();
      if (!confirm.ok) {
        throw new Error(confirmData.error || tx("Vérification échouée.", "فشل التحقق."));
      }

      setEnvois((liste) => {
        const cible = liste.find((e) => e.cle === cle);
        revokeApercu(cible?.apercu);
        return liste.filter((e) => e.cle !== cle);
      });
      await charger();
      onChange?.();
    } catch (e) {
      majEnvoi({
        etape: "erreur",
        erreur: e instanceof Error ? e.message : tx("Échec du téléversement.", "فشل الإرسال."),
      });
    }
  }

  async function onFichiers(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErreur(null);
    const vue = typeAccepteVue(typeChoisi) ? vueChoisie : null;
    // Envois séquentiels : sur une 4G d'agence, trois PUT simultanés de
    // photos se gênent plus qu'ils ne s'aident.
    for (const f of Array.from(files)) {
      await televerser(f, typeChoisi, vue);
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  async function ouvrir(doc: DocumentSinistre) {
    setErreur(null);
    // L'URL signée (60 s) n'est demandée qu'ici, au clic : elle n'a jamais
    // existé dans le HTML ni dans l'état React.
    const r = await fetch(`/api/sinistres/${sinistreId}/documents/${doc.id}`, { method: "POST" });
    const data = await r.json();
    if (!r.ok) {
      setErreur(data.error || tx("Ouverture impossible.", "تعذر الفتح."));
      return;
    }
    window.open(data.url, "_blank", "noopener,noreferrer");
  }

  async function supprimer(doc: DocumentSinistre) {
    if (!window.confirm(tx("Retirer cette pièce du dossier ?", "هل تريد إزالة هذه الوثيقة من الملف؟"))) return;
    setErreur(null);
    const r = await fetch(`/api/sinistres/${sinistreId}/documents/${doc.id}`, { method: "DELETE" });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      setErreur(data.error || tx("Suppression impossible.", "تعذر الحذف."));
      return;
    }
    await charger();
    onChange?.();
  }

  if (chargement) {
    return (
      <div role="status" aria-label={tx("Chargement des pièces", "جارٍ تحميل الوثائق")}>
        <Skeleton className="h-40 rounded-card" />
      </div>
    );
  }
  if (!etat) {
    return (
      <Card className="p-4 text-center">
        <p className="h-meta">{tx("Pièces indisponibles.", "الوثائق غير متوفرة.")}</p>
      </Card>
    );
  }

  const { dossier } = etat;
  const resume = libelleDossier(dossier, lang);

  return (
    <div className="space-y-4">
      {/* ---------------- Indicateur « dossier complet » ---------------- */}
      <div
        className={cn(
          "flex flex-col flex-wrap items-center gap-4 rounded-card border border-border p-4 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none",
          dossier.dossierComplet ? "tone-success" : resume.tone === "danger" ? "tone-danger" : "tone-warning"
        )}
      >
        <AppIcon name={dossier.dossierComplet ? "check-all" : "checklist"} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="h-data-1">{resume.titre}</p>
          <p className="h-meta mt-0.5">{resume.detail}</p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className="h-full w-full origin-left rounded-full bg-current transition-transform duration-[var(--ck-dur-3)] ease-[var(--ck-ease)] motion-reduce:transition-none"
              style={{ transform: `scaleX(${dossier.progression / 100})` }}
            />
          </div>
        </div>
        <span className="h-data-1 text-2xl tabular-nums">{dossier.progression}%</span>
      </div>

      {!etat.stockageConfigure && (
        <div className="tone-warning flex flex-col items-start gap-3 rounded-card border border-border p-4 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none">
          <AppIcon name="warning" size="sm" className="mt-0.5" />
          <p className="text-sm text-warning">
            {tx(
              "Le stockage des pièces n'est pas configuré sur ce serveur (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY). La check-list reste consultable, mais aucun fichier ne peut être déposé.",
              "لم يتم إعداد تخزين الوثائق على هذا الخادم. تبقى قائمة التحقق متاحة للاطلاع، لكن لا يمكن إيداع أي ملف."
            )}
          </p>
        </div>
      )}

      {/* ---------------- Barre de téléversement ---------------- */}
      {etat.permissions.televerser && etat.stockageConfigure && (
        <Card className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <div>
              <label htmlFor="sinistre-doc-type" className="h-eyebrow mb-1 block">{tx("Type de pièce", "نوع الوثيقة")}</label>
              <Select value={typeChoisi} onValueChange={setTypeChoisi}>
                <SelectTrigger id="sinistre-doc-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PIECES_FICHIER.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label[lang]}
                    </SelectItem>
                  ))}
                  {TYPES_DOCUMENT_HORS_CHECKLIST.filter((t) => t.id !== "constat_pdf").map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label[lang]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* La vue ne concerne que les photos de dégâts. */}
            {typeAccepteVue(typeChoisi) && (
              <div>
                <label htmlFor="sinistre-doc-vue" className="h-eyebrow mb-1 block">{tx("Vue", "الزاوية")}</label>
                <Select value={vueChoisie} onValueChange={setVueChoisie}>
                  <SelectTrigger id="sinistre-doc-vue">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VUES_PHOTO.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.recommandee ? <AppIcon name="new" size="sm" className="me-1 inline-block" /> : null}
                        {v.label[lang]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex items-end">
              <Button type="button" className="w-full" onClick={() => inputRef.current?.click()}>
                <AppIcon name="document-add" size="sm" className="me-1.5" />
                {tx("Ajouter", "إضافة")}
              </Button>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept={SINISTRE_DOCUMENT_ACCEPT}
            className="hidden"
            onChange={(e) => onFichiers(e.target.files)}
          />

          <p className="h-meta">
            {tx(
              `PDF, JPEG, PNG ou WebP — ${etat.maxFichierMo} Mo maximum. Les photos sont compressées automatiquement avant l'envoi.`,
              `PDF أو JPEG أو PNG أو WebP — ${etat.maxFichierMo} ميغابايت كحد أقصى. تُضغط الصور تلقائياً قبل الإرسال.`
            )}
          </p>

          {/* Vues recommandées encore manquantes. */}
          {dossier.vuesManquantes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-hover p-3">
              <AppIcon name="warning" tone="warning" size="sm" />
              <span className="h-meta">
                {tx("Vues recommandées manquantes :", "الزوايا الموصى بها الناقصة:")}
              </span>
              {dossier.vuesManquantes.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="status-chip h-badge tone-warning"
                  onClick={() => {
                    setTypeChoisi("photos_degats");
                    setVueChoisie(v.id);
                    inputRef.current?.click();
                  }}
                >
                  {v.label[lang]}
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {erreur && (
        <div className="tone-danger flex flex-col items-start gap-3 rounded-card border border-border p-3 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none">
          <AppIcon name="warning" size="sm" className="mt-0.5" />
          <p className="text-sm text-danger">{erreur}</p>
        </div>
      )}

      {/* ---------------- Envois en cours ---------------- */}
      {envois.length > 0 && (
        <div className="space-y-2">
          {envois.map((e) => (
            <Card key={e.cle} className="flex items-center gap-3 p-3">
              {e.apercu ? (
                <img src={e.apercu} alt="" className="h-12 w-12 rounded-lg object-cover" />
              ) : (
                <AppIcon name="document" tone="neutral" size="lg" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{e.nom}</p>
                <p className="h-meta">
                  {e.etape === "compression" && tx("Compression…", "جارٍ الضغط…")}
                  {e.etape === "envoi" && tx("Envoi vers le stockage…", "جارٍ الإرسال إلى التخزين…")}
                  {e.etape === "verification" && tx("Vérification du fichier…", "جارٍ التحقق من الملف…")}
                  {e.etape === "erreur" && e.erreur}
                  {e.gain && e.etape !== "erreur" && (
                    <span className="ms-2 text-success">
                      {formatBytes(e.gain.avant)} → {formatBytes(e.gain.apres)}
                    </span>
                  )}
                </p>
              </div>
              {e.etape === "erreur" ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={tx("Fermer", "إغلاق")}
                  onClick={() => setEnvois((l) => l.filter((x) => x.cle !== e.cle))}
                >
                  <AppIcon name="remove" size="sm" />
                </Button>
              ) : (
                <AppIcon name="loading" size="sm" className="animate-spin" />
              )}
            </Card>
          ))}
        </div>
      )}

      {/* ---------------- Check-list des pièces ---------------- */}
      <div className="space-y-2">
        {dossier.lignes.map((ligne) => (
          <LignePieceCard
            key={ligne.id}
            ligne={ligne}
            lang={lang}
            peutSupprimer={etat.permissions.supprimer}
            onOuvrir={ouvrir}
            onSupprimer={supprimer}
          />
        ))}
      </div>

      {/* Pièces déposées hors check-list (croquis, constat PDF, autres). */}
      <PiecesHorsChecklist
        documents={etat.documents}
        lignes={dossier.lignes}
        lang={lang}
        peutSupprimer={etat.permissions.supprimer}
        onOuvrir={ouvrir}
        onSupprimer={supprimer}
      />
    </div>
  );
}

// ----------------------------------------------------------------------------
// Une ligne de la check-list
// ----------------------------------------------------------------------------
function LignePieceCard({
  ligne,
  lang,
  peutSupprimer,
  onOuvrir,
  onSupprimer,
}: {
  ligne: LignePiece;
  lang: Lang;
  peutSupprimer: boolean;
  onOuvrir: (d: DocumentSinistre) => void;
  onSupprimer: (d: DocumentSinistre) => void;
}) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);

  const tone =
    ligne.etat === "fournie" || ligne.etat === "saisie"
      ? "tone-success"
      : ligne.etat === "manquante"
        ? "tone-danger"
        : "tone-neutral";
  const icone =
    ligne.etat === "fournie" ? "check" : ligne.etat === "saisie" ? "clients" : ligne.etat === "manquante" ? "warning" : "document";

  return (
    <Card className="p-3">
      <div className="flex items-start gap-3">
        <span className={cn("status-chip mt-0.5 shrink-0", tone)}>
          <AppIcon name={icone} size="sm" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{ligne.label[lang]}</span>
            {ligne.obligatoire ? (
              <span className="status-chip h-badge tone-danger">{tx("Obligatoire", "إلزامية")}</span>
            ) : (
              <span className="status-chip h-badge tone-neutral">{tx("Facultative", "اختيارية")}</span>
            )}
            {ligne.justificatif === "saisie" && (
              <span className="status-chip h-badge tone-info">
                {tx("Renseigné dans le dossier", "مُدخلة في الملف")}
              </span>
            )}
          </div>
          <p className="h-meta mt-0.5">{ligne.aide[lang]}</p>

          {ligne.documents.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {ligne.documents.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-2 rounded-lg bg-surface-hover px-2.5 py-1.5"
                >
                  <AppIcon
                    name={d.mimeType === "application/pdf" ? "document" : "document-signed"}
                    tone="neutral"
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">
                      {d.nomFichier}
                      {d.vue && (
                        <span className="h-ref ms-2">· {libelleVuePhoto(d.vue, lang)}</span>
                      )}
                    </p>
                    <p className="h-ref">
                      {formatBytes(d.tailleOctets)}
                      {d.tailleOrigineOctets && (
                        <span className="text-success">
                          {" "}
                          ({tx("compressé depuis", "مضغوطة من")} {formatBytes(d.tailleOrigineOctets)})
                        </span>
                      )}
                      {d.largeurPx && d.hauteurPx && ` · ${d.largeurPx}×${d.hauteurPx}`}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => onOuvrir(d)} title={tx("Ouvrir", "فتح")} aria-label={`${tx("Ouvrir", "فتح")} — ${d.nomFichier}`}>
                    <AppIcon name="external-link" size="sm" />
                  </Button>
                  {peutSupprimer && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onSupprimer(d)}
                      title={tx("Retirer", "إزالة")}
                      aria-label={`${tx("Retirer", "إزالة")} — ${d.nomFichier}`}
                    >
                      <AppIcon name="delete" tone="danger" size="sm" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

// ----------------------------------------------------------------------------
// Pièces sans correspondance dans la check-list
// ----------------------------------------------------------------------------
function PiecesHorsChecklist({
  documents,
  lignes,
  lang,
  peutSupprimer,
  onOuvrir,
  onSupprimer,
}: {
  documents: DocumentSinistre[];
  lignes: LignePiece[];
  lang: Lang;
  peutSupprimer: boolean;
  onOuvrir: (d: DocumentSinistre) => void;
  onSupprimer: (d: DocumentSinistre) => void;
}) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);
  const typesListes = new Set(lignes.map((l) => l.id));
  const autres = documents.filter((d) => !typesListes.has(d.type));
  if (autres.length === 0) return null;

  return (
    <Card className="p-3">
      <h3 className="h-eyebrow mb-2">{tx("Autres pièces du dossier", "وثائق أخرى في الملف")}</h3>
      <div className="space-y-1.5">
        {autres.map((d) => (
          <div key={d.id} className="flex items-center gap-2 rounded-lg bg-surface-hover px-2.5 py-1.5">
            <AppIcon name="document" tone="neutral" size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">{d.nomFichier}</p>
              <p className="h-ref">
                {libelleTypeDocument(d.type, lang)} · {formatBytes(d.tailleOctets)}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onOuvrir(d)} aria-label={`${tx("Ouvrir", "فتح")} — ${d.nomFichier}`}>
              <AppIcon name="external-link" size="sm" />
            </Button>
            {peutSupprimer && (
              <Button variant="ghost" size="sm" onClick={() => onSupprimer(d)} aria-label={`${tx("Retirer", "إزالة")} — ${d.nomFichier}`}>
                <AppIcon name="delete" tone="danger" size="sm" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
