"use client";

/* ============================================================
   COMPTE À REBOURS DE DÉCLARATION — phase 2 du module Sinistres
   ------------------------------------------------------------
   Un sinistre doit être déclaré à l'assureur dans un délai très
   court (loi 17-99). Ce composant rend ce délai VISIBLE partout
   où un sinistre apparaît :

       vert    → il reste de la marge
       jaune   → J-2 ou dernier jour
       rouge   → échéance dépassée
       neutre  → déclaration déjà transmise

   Toute la règle (jours ouvrables, jours fériés, durée par type)
   vient de src/lib/sinistres/delais.ts — ce fichier ne fait que
   l'afficher. Les tons reprennent `.status-chip` + `.tone-*` du
   design system, comme les statuts de la phase 1.
   ============================================================ */

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { cn } from "@/lib/utils";
import {
  evaluerDelai,
  expliquerRegle,
  formaterDateLimite,
  type EtatDelai,
  type EvaluationDelai,
} from "@/lib/sinistres/delais";

/** Chaque état a son icône : le ton seul ne suffit pas en accessibilité. */
const ICONE: Record<EtatDelai, AppIconName> = {
  declare: "success",
  retard: "warning",
  aujourdhui: "deadline",
  urgent: "clock",
  ok: "clock",
};

const CLASSE_TON: Record<string, string> = {
  success: "tone-success",
  warning: "tone-warning",
  danger: "tone-danger",
};

export interface SinistreDelaiProps {
  dateHeure: string | Date;
  type: string | null | undefined;
  dateDeclaration?: string | Date | null;
  lang: "fr" | "ar";
  /** Injectable pour les tests et les rendus déterministes. */
  maintenant?: Date;
}

/** Évaluation mémoïsable réutilisée par le chip et le bandeau. */
export function evaluerDelaiSinistre(p: SinistreDelaiProps): EvaluationDelai {
  return evaluerDelai(
    { dateHeure: p.dateHeure, type: p.type, dateDeclaration: p.dateDeclaration ?? null },
    p.maintenant ?? new Date()
  );
}

/**
 * Pastille compacte posée sur la carte d'un sinistre, à côté du statut.
 * Une déclaration déjà partie n'affiche plus de compte à rebours : elle
 * devient une simple confirmation verte.
 */
export function SinistreDeadlineChip({
  className,
  ...props
}: SinistreDelaiProps & { className?: string }) {
  const e = evaluerDelaiSinistre(props);
  const ar = props.lang === "ar";

  return (
    <span
      className={cn("status-chip h-badge", CLASSE_TON[e.tone], className)}
      title={
        e.declare
          ? ar
            ? "تم إرسال التصريح إلى شركة التأمين"
            : "Déclaration transmise à l'assureur"
          : `${ar ? "آخر أجل" : "Échéance"} : ${formaterDateLimite(e.dateLimite, props.lang)}`
      }
    >
      <AppIcon name={ICONE[e.etat]} size="sm" />
      {e.label[props.lang]}
    </span>
  );
}

/**
 * Bandeau pleine largeur affiché en tête du détail et de l'assistant.
 * Il rappelle l'échéance ET la règle qui la produit : l'utilisateur doit
 * pouvoir contester une date qu'on lui oppose.
 */
export function SinistreDeadlineBanner({
  className,
  ...props
}: SinistreDelaiProps & { className?: string }) {
  const e = evaluerDelaiSinistre(props);
  const ar = props.lang === "ar";
  const fond =
    e.tone === "danger"
      ? "border-destructive/30 bg-destructive/5"
      : e.tone === "warning"
        ? "border-warning/40 bg-warning/5"
        : "border-success/30 bg-success/5";

  return (
    <div className={cn("rounded-xl border p-4", fond, className)}>
      <div className="flex items-start gap-3">
        <AppIcon name={ICONE[e.etat]} tone={e.tone} size="lg" className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {e.declare
              ? ar
                ? "تم إرسال التصريح إلى شركة التأمين"
                : "Déclaration transmise à l'assureur"
              : `${ar ? "آخر أجل للتصريح" : "Date limite de déclaration"} : ${formaterDateLimite(e.dateLimite, props.lang)} — ${e.label[props.lang]}`}
          </p>
          <p className="h-meta mt-1">{expliquerRegle(props.type, props.lang)}</p>
          {/* Le délai légal reste discuté selon les compagnies : on l'affiche
              comme une aide à la décision, jamais comme une certitude. */}
          <p className="h-ref mt-1">
            {ar
              ? "أجل إرشادي مبني على القانون 17-99 — يجب التأكد منه لدى شركة التأمين."
              : "Délai indicatif fondé sur la loi 17-99 — à valider avec l'assureur."}
          </p>
        </div>
      </div>
    </div>
  );
}
