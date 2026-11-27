"use client";

// =============================================================================
// Sinistres — phase 3 : CONSTAT AMIABLE NUMÉRIQUE.
//
// Reprend l'imprimé papier bilingue utilisé au Maroc, dans l'ordre et avec
// la numérotation des cases (1 à 15) : un agent qui connaît le formulaire
// retrouve exactement ses repères, et le PDF exporté reste comparable à la
// version papier que la compagnie attend.
//
// Organisation en 5 onglets pour rester utilisable sur un téléphone, au
// bord de la route :
//   Contexte (1-5) · Véhicule A (6-11) · Véhicule B (6-11) ·
//   Circonstances (12) · Croquis et signatures (13-15)
//
// Le véhicule A est PRÉ-REMPLI depuis le dossier (véhicule de l'agence,
// police d'assurance, conducteur) : sur le terrain, seul le tiers est à
// saisir, et c'est déjà beaucoup.
// =============================================================================

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppIcon } from "@/components/shared/app-icon";
import { StatusBadge } from "@/components/shared/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { SignaturePad } from "@/components/shared/signature-pad";
import { SinistreCroquis } from "@/components/views/sinistre-croquis";
import { cn } from "@/lib/utils";
import {
  CIRCONSTANCES_CONSTAT,
  CONSTAT_VIDE,
  MENTION_CONSTAT,
  PARTIE_VIDE,
  casesSensibles,
  nombreCasesCochees,
  progressionConstat,
  validerConstat,
  type DonneesConstat,
  type PartieConstat,
  type VehiculeConstat,
} from "@/lib/sinistres/constat";
import type { Lang } from "@/lib/sinistres/declaration";

interface Props {
  /** Dossier complet renvoyé par GET /api/sinistres/[id]. */
  claim: any;
  lang: Lang;
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function SinistreConstatDialog({ claim, lang, open, onClose, onSaved }: Props) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);

  const [donnees, setDonnees] = useState<DonneesConstat>(CONSTAT_VIDE);
  const [onglet, setOnglet] = useState("contexte");
  const [chargement, setChargement] = useState(true);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [signeLe, setSigneLe] = useState<string | null>(null);

  // Pré-remplissage du véhicule A depuis le dossier : fait une seule fois,
  // et jamais par-dessus un constat déjà saisi.
  useEffect(() => {
    let annule = false;
    // `chargement` démarre déjà à true : ne pas le repositionner ici évite
    // un rendu en cascade (règle react-hooks/set-state-in-effect).
    fetch(`/api/sinistres/${claim.id}/constat`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (annule) return;
        if (data?.constat) {
          setDonnees(data.constat);
          setSigneLe(data.signeLe ?? null);
        } else {
          setDonnees(prefillDepuisDossier(claim));
        }
      })
      .finally(() => !annule && setChargement(false));
    return () => {
      annule = true;
    };
  }, [claim]);

  const problemes = useMemo(() => validerConstat(donnees), [donnees]);
  const bloquants = problemes.filter((p) => p.bloquant);
  const progression = progressionConstat(donnees);

  function majPartie(cote: VehiculeConstat, patch: Partial<PartieConstat>) {
    setDonnees((d) => ({ ...d, [cote]: { ...d[cote], ...patch } }));
  }

  function basculerCirconstance(cote: VehiculeConstat, id: string) {
    setDonnees((d) => {
      const actuelles = d[cote].circonstances;
      const circonstances = actuelles.includes(id)
        ? actuelles.filter((c) => c !== id)
        : [...actuelles, id];
      return { ...d, [cote]: { ...d[cote], circonstances } };
    });
  }

  async function enregistrer() {
    setEnregistrement(true);
    setErreur(null);
    try {
      const r = await fetch(`/api/sinistres/${claim.id}/constat`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ constat: donnees }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || tx("Enregistrement impossible.", "تعذر الحفظ."));
      setDonnees(data.constat);
      setSigneLe(data.signeLe ?? null);
      onSaved?.();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : tx("Enregistrement impossible.", "تعذر الحفظ."));
    } finally {
      setEnregistrement(false);
    }
  }

  const onglets = [
    { id: "contexte", label: tx("Contexte", "السياق"), icone: "document" },
    { id: "A", label: tx("Véhicule A", "المركبة A"), icone: "claims" },
    { id: "B", label: tx("Véhicule B", "المركبة B"), icone: "claims" },
    { id: "circonstances", label: tx("Circonstances", "الظروف"), icone: "checklist" },
    { id: "croquis", label: tx("Croquis et signatures", "الرسم والتوقيعات"), icone: "signature" },
  ] as const;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-h-[92vh] w-[96vw] max-w-5xl overflow-y-auto"
        dir={ar ? "rtl" : "ltr"}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="document-signed" tone="neutral" />
            {tx("Constat amiable", "المحضر الودي")} · {claim.reference}
          </DialogTitle>
          <DialogDescription>
            {tx(
              "Formulaire fidèle à l'imprimé papier bilingue. Export PDF en français et en arabe.",
              "استمارة مطابقة للمطبوع الورقي ثنائي اللغة. التصدير بصيغة PDF بالفرنسية والعربية."
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Mention légale : le constat n'est pas un aveu de responsabilité. */}
        <div className="tone-warning flex flex-col items-start gap-3 rounded-card border border-border p-3 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none">
          <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
          <p className="text-sm text-warning">{MENTION_CONSTAT[lang]}</p>
        </div>

        {chargement ? (
          <div role="status" aria-label={tx("Chargement du constat", "جارٍ تحميل المحضر")}><Skeleton className="h-64 rounded-xl" /></div>
        ) : (
          <>
            {/* Avancement + état de signature */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[160px] flex-1">
                <div className="flex items-center justify-between">
                  <span className="h-eyebrow">{tx("Remplissage", "نسبة الإكمال")}</span>
                  <span className="h-data-2 tabular-nums">{progression}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-field">
                  <div
                    className={cn(
                      "h-full w-full origin-left rounded-full transition-transform duration-[var(--ck-dur-3)] ease-[var(--ck-ease)] motion-reduce:transition-none",
                      bloquants.length === 0 ? "bg-success-solid" : "bg-ink"
                    )}
                    style={{ transform: `scaleX(${progression / 100})` }}
                  />
                </div>
              </div>
              {signeLe && (
                <StatusBadge tone="success" icon="check-all" label={tx("Signé par les deux conducteurs", "موقع من طرف السائقين")} />
              )}
            </div>

            <Tabs value={onglet} onValueChange={setOnglet}>
              <TabsList className="flex h-auto min-h-11 w-full flex-wrap">
                {onglets.map((o) => (
                  <TabsTrigger key={o.id} value={o.id} className="h-11 min-h-11 flex-1">
                    <AppIcon name={o.icone} size="sm" className="me-1.5" />
                    {o.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              {/* ------------------------- 1 à 5 : contexte ------------------------- */}
              <TabsContent value="contexte" className="space-y-4">
                <Bloc numero={1} titre={tx("Date de l'accident", "تاريخ الحادث")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Champ label={tx("Date", "التاريخ")}>
                      <Input
                        type="date"
                        value={donnees.date}
                        onChange={(e) => setDonnees((d) => ({ ...d, date: e.target.value }))}
                      />
                    </Champ>
                    <Champ label={tx("Heure", "الساعة")}>
                      <Input
                        type="time"
                        value={donnees.heure}
                        onChange={(e) => setDonnees((d) => ({ ...d, heure: e.target.value }))}
                      />
                    </Champ>
                    <Champ label={tx("Pays", "البلد")}>
                      <Input
                        value={donnees.lieuPays}
                        onChange={(e) => setDonnees((d) => ({ ...d, lieuPays: e.target.value }))}
                      />
                    </Champ>
                  </div>
                </Bloc>

                <Bloc numero={2} titre={tx("Lieu de l'accident", "مكان الحادث")}>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Champ label={tx("Ville", "المدينة")}>
                      <Input
                        value={donnees.lieuVille}
                        onChange={(e) => setDonnees((d) => ({ ...d, lieuVille: e.target.value }))}
                      />
                    </Champ>
                    <div className="sm:col-span-2">
                      <Champ label={tx("Adresse / localisation précise", "العنوان / التحديد الدقيق")}>
                        <Input
                          value={donnees.lieuAdresse}
                          onChange={(e) => setDonnees((d) => ({ ...d, lieuAdresse: e.target.value }))}
                        />
                      </Champ>
                    </div>
                  </div>
                </Bloc>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Bascule
                    numero={3}
                    label={tx("Blessé(s), même léger(s)", "جرحى، ولو بشكل خفيف")}
                    valeur={donnees.blesses}
                    onChange={(v) => setDonnees((d) => ({ ...d, blesses: v }))}
                  />
                  <Bascule
                    numero={4}
                    label={tx(
                      "Dégâts matériels autres qu'aux véhicules A et B",
                      "أضرار مادية غير المركبتين A و B"
                    )}
                    valeur={donnees.degatsAutres}
                    onChange={(v) => setDonnees((d) => ({ ...d, degatsAutres: v }))}
                  />
                </div>

                {donnees.degatsAutres && (
                  <Champ label={tx("Préciser les autres dégâts", "حدد الأضرار الأخرى")}>
                    <Textarea
                      rows={2}
                      value={donnees.degatsAutresDetail}
                      onChange={(e) =>
                        setDonnees((d) => ({ ...d, degatsAutresDetail: e.target.value }))
                      }
                    />
                  </Champ>
                )}

                <Bloc numero={5} titre={tx("Témoins", "الشهود")}>
                  <div className="space-y-2">
                    {donnees.temoins.map((t, i) => (
                      <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <Input
                          placeholder={tx("Nom", "الاسم")}
                          aria-label={tx(`Nom du témoin ${i + 1}`, `اسم الشاهد ${i + 1}`)}
                          value={t.nom}
                          onChange={(e) =>
                            setDonnees((d) => {
                              const temoins = [...d.temoins];
                              temoins[i] = { ...temoins[i], nom: e.target.value };
                              return { ...d, temoins };
                            })
                          }
                        />
                        <Input
                          placeholder={tx("Téléphone", "الهاتف")}
                          aria-label={tx(`Téléphone du témoin ${i + 1}`, `هاتف الشاهد ${i + 1}`)}
                          value={t.telephone}
                          onChange={(e) =>
                            setDonnees((d) => {
                              const temoins = [...d.temoins];
                              temoins[i] = { ...temoins[i], telephone: e.target.value };
                              return { ...d, temoins };
                            })
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={tx(`Retirer le témoin ${i + 1}`, `إزالة الشاهد ${i + 1}`)}
                          onClick={() =>
                            setDonnees((d) => ({
                              ...d,
                              temoins: d.temoins.filter((_, j) => j !== i),
                            }))
                          }
                        >
                          <AppIcon name="remove" size="sm" />
                        </Button>
                      </div>
                    ))}
                    {donnees.temoins.length < 3 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setDonnees((d) => ({
                            ...d,
                            temoins: [...d.temoins, { nom: "", adresse: "", telephone: "" }],
                          }))
                        }
                      >
                        <AppIcon name="add" size="sm" className="me-1.5" />
                        {tx("Ajouter un témoin", "إضافة شاهد")}
                      </Button>
                    )}
                  </div>
                </Bloc>
              </TabsContent>

              {/* ---------------------- 6 à 11 : véhicules A et B ---------------------- */}
              {(["A", "B"] as VehiculeConstat[]).map((cote) => (
                <TabsContent key={cote} value={cote} className="space-y-4">
                  <PartieFormulaire
                    cote={cote}
                    partie={donnees[cote]}
                    lang={lang}
                    onChange={(patch) => majPartie(cote, patch)}
                  />
                </TabsContent>
              ))}

              {/* ------------------------ 12 : circonstances ------------------------ */}
              <TabsContent value="circonstances" className="space-y-3">
                <p className="h-meta">
                  {tx(
                    "Cochez chaque case utile pour préciser le croquis, pour chaque véhicule.",
                    "ضع علامة في كل خانة مفيدة لتوضيح الرسم، لكل مركبة."
                  )}
                </p>

                <div className="overflow-hidden rounded-xl">
                  <div className="grid grid-cols-[48px_1fr_48px] items-center bg-ink px-2 py-2 text-xs font-bold text-ck-on-ink dark:bg-surface-card-hover">
                    <span className="text-center">A</span>
                    <span className="text-center">{tx("Circonstances", "الظروف")}</span>
                    <span className="text-center">B</span>
                  </div>
                  {CIRCONSTANCES_CONSTAT.map((c, i) => {
                    const a = donnees.A.circonstances.includes(c.id);
                    const b = donnees.B.circonstances.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className={cn(
                          "grid grid-cols-[48px_1fr_48px] items-center gap-1 px-2 py-1.5",
                          i % 2 === 1 && "bg-surface-hover"
                        )}
                      >
                        <CaseCoche coche={a} label={`${tx("Véhicule A", "المركبة A")} — ${c.label[lang]}`} onClick={() => basculerCirconstance("A", c.id)} />
                        <div className="min-w-0 px-1">
                          <p className="text-xs font-medium leading-snug text-ink">
                            <span className="text-ink">{c.numero}.</span> {c.label[lang]}
                          </p>
                          <p className="h-ref leading-snug" dir={ar ? "ltr" : "rtl"}>
                            {ar ? c.label.fr : c.label.ar}
                          </p>
                        </div>
                        <CaseCoche coche={b} label={`${tx("Véhicule B", "المركبة B")} — ${c.label[lang]}`} onClick={() => basculerCirconstance("B", c.id)} />
                      </div>
                    );
                  })}
                  <div className="grid grid-cols-[48px_1fr_48px] items-center rounded-lg bg-surface-card-hover px-2 py-2 text-sm font-bold">
                    <span className="text-center tabular-nums text-ink">
                      {nombreCasesCochees(donnees.A)}
                    </span>
                    <span className="text-center text-xs">
                      {tx("Nombre de cases marquées", "عدد الخانات المؤشر عليها")}
                    </span>
                    <span className="text-center tabular-nums text-ink">
                      {nombreCasesCochees(donnees.B)}
                    </span>
                  </div>
                </div>

                {/* Avertissement pédagogique, jamais un calcul de responsabilité. */}
                {(["A", "B"] as VehiculeConstat[]).map((cote) => {
                  const sensibles = casesSensibles(donnees[cote]);
                  if (sensibles.length === 0) return null;
                  return (
                    <div key={cote} className="tone-warning flex flex-col items-start gap-3 rounded-card border border-border p-3 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none">
                      <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
                      <p className="text-sm text-warning">
                        <strong>
                          {tx("Véhicule", "المركبة")} {cote}
                        </strong>{" "}
                        —{" "}
                        {tx(
                          `les cases ${sensibles.map((s) => s.numero).join(", ")} engagent le plus souvent la responsabilité dans les barèmes des compagnies. À vérifier avant signature : la répartition est fixée par l'assureur, jamais par cette application.`,
                          `الخانات ${sensibles.map((s) => s.numero).join("، ")} غالباً ما ترتب المسؤولية في سلالم شركات التأمين. يجب التحقق قبل التوقيع: التوزيع تحدده شركة التأمين، وليس هذا التطبيق.`
                        )}
                      </p>
                    </div>
                  );
                })}
              </TabsContent>

              {/* ------------------- 13 à 15 : croquis et signatures ------------------- */}
              <TabsContent value="croquis" className="space-y-4">
                <Bloc numero={13} titre={tx("Croquis au moment du choc", "رسم تخطيطي لحظة الصدم")}>
                  <SinistreCroquis
                    valeur={donnees.croquis}
                    onChange={(croquis) => setDonnees((d) => ({ ...d, croquis }))}
                    lang={lang}
                  />
                </Bloc>

                <Bloc numero={14} titre={tx("Observations", "ملاحظات")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(["A", "B"] as VehiculeConstat[]).map((cote) => (
                      <Champ key={cote} label={`${tx("Véhicule", "المركبة")} ${cote}`}>
                        <Textarea
                          rows={3}
                          value={donnees[cote].observations}
                          onChange={(e) => majPartie(cote, { observations: e.target.value })}
                        />
                      </Champ>
                    ))}
                  </div>
                </Bloc>

                <Bloc numero={15} titre={tx("Signature des conducteurs", "توقيع السائقين")}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(["A", "B"] as VehiculeConstat[]).map((cote) => (
                      <div key={cote}>
                        <p className="h-eyebrow mb-1.5">
                          {tx("Véhicule", "المركبة")} {cote}
                          {donnees[cote].conducteurNom && ` · ${donnees[cote].conducteurNom}`}
                        </p>
                        <SignaturePad
                          initialSignature={donnees[cote].signature}
                          onChange={(signature) => majPartie(cote, { signature })}
                        />
                      </div>
                    ))}
                  </div>
                </Bloc>
              </TabsContent>
            </Tabs>

            {/* ---------------------------- Anomalies ---------------------------- */}
            {problemes.length > 0 && (
              <div className={cn("flex flex-col gap-3 rounded-card border border-border p-3 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none", bloquants.length > 0 ? "tone-danger" : "tone-warning")}>
                <p className="h-eyebrow mb-1.5">
                  {bloquants.length > 0
                    ? tx("À compléter avant transmission", "يجب إكماله قبل الإرسال")
                    : tx("Compléments recommandés", "إضافات موصى بها")}
                </p>
                <ul className="space-y-0.5 text-sm">
                  {problemes.slice(0, 6).map((p) => (
                    <li key={p.champ} className="flex items-start gap-1.5">
                      <AppIcon name={p.bloquant ? "warning" : "clock"} size="sm" className="mt-0.5 shrink-0" />
                      {p.message[lang]}
                    </li>
                  ))}
                  {problemes.length > 6 && (
                    <li className="h-meta">
                      {tx(`et ${problemes.length - 6} autre(s)…`, `و${problemes.length - 6} أخرى…`)}
                    </li>
                  )}
                </ul>
              </div>
            )}

            {erreur && (
              <div className="tone-danger flex flex-col items-start gap-3 rounded-card border border-border p-3 shadow-hairline transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] dark:border-line dark:shadow-none">
                <AppIcon name="warning" size="sm" className="mt-0.5" />
                <p className="text-sm text-danger">{erreur}</p>
              </div>
            )}

            {/* ----------------------------- Actions ----------------------------- */}
            <div className="flex flex-wrap items-center gap-2 pt-3">
              <Button onClick={enregistrer} disabled={enregistrement}>
                <AppIcon
                  name={enregistrement ? "loading" : "save"}
                  size="sm"
                  className={cn("me-1.5", enregistrement && "animate-spin")}
                />
                {tx("Enregistrer", "حفظ")}
              </Button>
              {!signeLe && bloquants.length > 0 ? (
                <Button variant="outline" disabled>
                  <AppIcon name="download" size="sm" className="me-1.5" />
                  PDF français
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <a
                    href={`/api/sinistres/${claim.id}/constat/pdf?lang=fr&download=1`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <AppIcon name="download" size="sm" className="me-1.5" />
                    PDF français
                  </a>
                </Button>
              )}
              <Button asChild variant="outline">
                <a
                  href={`/api/sinistres/${claim.id}/constat/pdf?lang=ar&download=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <AppIcon name="download" size="sm" className="me-1.5" />
                  PDF العربية
                </a>
              </Button>
              <span className="h-meta ms-auto">
                {tx(
                  "Le PDF est bilingue dans les deux cas ; la langue choisie est la langue principale.",
                  "ملف PDF ثنائي اللغة في الحالتين؛ اللغة المختارة هي اللغة الأساسية."
                )}
              </span>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ----------------------------------------------------------------------------
// Formulaire d'un véhicule (cases 6 à 11)
// ----------------------------------------------------------------------------
function PartieFormulaire({
  cote,
  partie,
  lang,
  onChange,
}: {
  cote: VehiculeConstat;
  partie: PartieConstat;
  lang: Lang;
  onChange: (patch: Partial<PartieConstat>) => void;
}) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);
  const set = (k: keyof PartieConstat) => (e: { target: { value: string } }) =>
    onChange({ [k]: e.target.value } as Partial<PartieConstat>);

  return (
    <div className="space-y-4">
      <Bloc numero={6} titre={tx("Preneur d'assurance / Assuré", "المؤمن له")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Champ label={tx("Nom", "الاسم العائلي")}>
            <Input value={partie.assureNom} onChange={set("assureNom")} />
          </Champ>
          <Champ label={tx("Prénom", "الاسم الشخصي")}>
            <Input value={partie.assurePrenom} onChange={set("assurePrenom")} />
          </Champ>
          <Champ label={tx("Adresse", "العنوان")}>
            <Input value={partie.assureAdresse} onChange={set("assureAdresse")} />
          </Champ>
          <Champ label={tx("Téléphone", "الهاتف")}>
            <Input value={partie.assureTelephone} onChange={set("assureTelephone")} dir="ltr" />
          </Champ>
        </div>
      </Bloc>

      <Bloc numero={7} titre={tx("Véhicule", "المركبة")}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Champ label={tx("Marque", "العلامة")}>
            <Input value={partie.vehiculeMarque} onChange={set("vehiculeMarque")} />
          </Champ>
          <Champ label={tx("Type / modèle", "النوع / الطراز")}>
            <Input value={partie.vehiculeType} onChange={set("vehiculeType")} />
          </Champ>
          <Champ label={tx("Immatriculation", "رقم التسجيل")}>
            <Input
              value={partie.vehiculeImmatriculation}
              onChange={set("vehiculeImmatriculation")}
              dir="ltr"
            />
          </Champ>
        </div>
      </Bloc>

      <Bloc numero={8} titre={tx("Société d'assurance", "شركة التأمين")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Champ label={tx("Compagnie", "الشركة")}>
            <Input value={partie.assuranceCompagnie} onChange={set("assuranceCompagnie")} />
          </Champ>
          <Champ label={tx("N° de police", "رقم الوثيقة")}>
            <Input value={partie.assuranceNumeroPolice} onChange={set("assuranceNumeroPolice")} dir="ltr" />
          </Champ>
          <Champ label={tx("Agence / bureau", "الوكالة / المكتب")}>
            <Input value={partie.assuranceAgence} onChange={set("assuranceAgence")} />
          </Champ>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Champ label={tx("Attestation du", "الشهادة من")}>
              <Input
                type="date"
                value={partie.assuranceAttestationDu}
                onChange={set("assuranceAttestationDu")}
              />
            </Champ>
            <Champ label={tx("au", "إلى")}>
              <Input
                type="date"
                value={partie.assuranceAttestationAu}
                onChange={set("assuranceAttestationAu")}
              />
            </Champ>
          </div>
        </div>
      </Bloc>

      <Bloc numero={9} titre={tx("Conducteur", "السائق")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Champ label={tx("Nom", "الاسم العائلي")}>
            <Input value={partie.conducteurNom} onChange={set("conducteurNom")} />
          </Champ>
          <Champ label={tx("Prénom", "الاسم الشخصي")}>
            <Input value={partie.conducteurPrenom} onChange={set("conducteurPrenom")} />
          </Champ>
          <Champ label={tx("CIN", "البطاقة الوطنية")}>
            <Input value={partie.conducteurCin} onChange={set("conducteurCin")} dir="ltr" />
          </Champ>
          <Champ label={tx("Adresse", "العنوان")}>
            <Input value={partie.conducteurAdresse} onChange={set("conducteurAdresse")} />
          </Champ>
          <Champ label={tx("Permis n°", "رخصة السياقة رقم")}>
            <Input value={partie.conducteurPermisNumero} onChange={set("conducteurPermisNumero")} dir="ltr" />
          </Champ>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Champ label={tx("Catégorie", "الصنف")}>
              <Input
                value={partie.conducteurPermisCategorie}
                onChange={set("conducteurPermisCategorie")}
              />
            </Champ>
            <Champ label={tx("Délivré le", "سُلمت في")}>
              <Input
                type="date"
                value={partie.conducteurPermisDelivreLe}
                onChange={set("conducteurPermisDelivreLe")}
              />
            </Champ>
          </div>
        </div>
      </Bloc>

      <Bloc numero={10} titre={tx("Point de choc initial", "نقطة الصدم الأولى")}>
        <Input
          aria-label={tx("Point de choc initial", "نقطة الصدم الأولى")}
          value={partie.pointChoc}
          onChange={set("pointChoc")}
          placeholder={tx("Ex. aile avant droite", "مثال: الجناح الأمامي الأيمن")}
        />
      </Bloc>

      <Bloc numero={11} titre={tx("Dégâts apparents", "الأضرار الظاهرة")}>
        <Textarea rows={3} aria-label={tx("Dégâts apparents", "الأضرار الظاهرة")} value={partie.degatsApparents} onChange={set("degatsApparents")} />
      </Bloc>

      <p className="h-meta">
        {tx(
          `Ces informations figureront dans la colonne « véhicule ${cote} » du constat.`,
          `ستظهر هذه المعلومات في عمود «المركبة ${cote}» من المحضر.`
        )}
      </p>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Petits composants de présentation
// ----------------------------------------------------------------------------
function Bloc({
  numero,
  titre,
  children,
}: {
  numero: number;
  titre: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl p-3 bg-surface-card">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ink text-xs font-bold text-ck-on-ink">
          {numero}
        </span>
        <h3 className="h-eyebrow text-ink">{titre}</h3>
      </div>
      {children}
    </div>
  );
}

function Champ({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="h-eyebrow mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function Bascule({
  numero,
  label,
  valeur,
  onChange,
}: {
  numero: number;
  label: string;
  valeur: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={valeur}
      onClick={() => onChange(!valeur)}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-xl p-3 text-start transition-colors focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:outline-none",
        valeur ? "bg-surface-card-hover" : "bg-surface-card hover:bg-surface-card-hover"
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold",
          valeur ? "bg-ink text-ck-on-ink" : "bg-surface-field text-muted-foreground"
        )}
      >
        {numero}
      </span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      <CaseCoche coche={valeur} decoratif />
    </button>
  );
}

function CaseCoche({ coche, onClick, label, decoratif }: { coche: boolean; onClick?: () => void; label?: string; decoratif?: boolean }) {
  // Décorative (dans Bascule) : le bouton parent est le seul contrôle
  // focusable ; la case n'est qu'un indicateur visuel.
  if (decoratif) {
    return (
      <span aria-hidden="true" className={cn("mx-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors", coche ? "bg-success-solid text-on-success" : "border border-line bg-surface-card")}>
        {coche && <AppIcon name="check" size="sm" />}
      </span>
    );
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={coche}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      className={cn(
        "mx-auto flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:outline-none",
        coche ? "bg-success-solid text-on-success" : "border border-line bg-surface-card"
      )}
    >
      <span className="flex h-6 w-6 items-center justify-center">
        {coche && <AppIcon name="check" size="sm" />}
      </span>
    </button>
  );
}

// ----------------------------------------------------------------------------
// Pré-remplissage depuis le dossier
// ----------------------------------------------------------------------------
/**
 * Le véhicule A est celui de l'agence : marque, modèle, immatriculation,
 * compagnie et numéro de police viennent du dossier. Le conducteur est le
 * client de la réservation lorsqu'il est connu.
 *
 * Le véhicule B est pré-rempli depuis le premier TIERS déjà saisi à
 * l'étape 2 de la déclaration (phase 2), s'il y en a un.
 */
function prefillDepuisDossier(claim: any): DonneesConstat {
  const d = new Date(claim.dateHeure);
  const iso = Number.isNaN(d.getTime()) ? null : d;
  const tiers = (claim.parties || []).find((p: any) => p.typePartie === "tiers");

  return {
    ...CONSTAT_VIDE,
    date: iso ? iso.toISOString().slice(0, 10) : "",
    heure: iso ? iso.toISOString().slice(11, 16) : "",
    lieuVille: claim.ville || "",
    lieuAdresse: claim.adresse || "",
    A: {
      ...PARTIE_VIDE,
      vehiculeMarque: claim.vehicle?.brand || "",
      vehiculeType: claim.vehicle?.model || "",
      vehiculeImmatriculation: claim.vehicle?.plate || "",
      assuranceCompagnie: claim.assureur?.nom || "",
      assuranceNumeroPolice: claim.numeroPolice || "",
      conducteurNom: claim.client?.lastName || claim.conducteurNom || "",
      conducteurPrenom: claim.client?.firstName || "",
      conducteurCin: claim.client?.cin || claim.conducteurCin || "",
      conducteurPermisNumero: claim.client?.licenseNumber || claim.conducteurPermis || "",
      degatsApparents: claim.description || "",
    },
    B: tiers
      ? {
          ...PARTIE_VIDE,
          assureNom: tiers.nom || "",
          assureAdresse: tiers.adresse || "",
          assureTelephone: tiers.telephone || "",
          vehiculeImmatriculation: tiers.vehicleImmatriculation || "",
          assuranceCompagnie: tiers.assureur || "",
          assuranceNumeroPolice: tiers.numeroPolice || "",
          conducteurNom: tiers.nom || "",
          conducteurCin: tiers.cin || "",
          observations: tiers.observations || "",
        }
      : { ...PARTIE_VIDE },
  };
}
