"use client";

/* ============================================================
   CARTE KPI — primitive « command center » (phase 3, étape 1)
   ------------------------------------------------------------
   Structure unique pour la bande d'indicateurs du tableau de
   bord, en remplacement des cartes ad hoc :
   · Hiérarchie typographique 100 % tokenisée : `h-eyebrow` →
     `h-amount-lg` → `h-meta`. Aucune taille ni couleur ad hoc.
   · Le montant passe par `Amount` (variant sémantique) : signe
     et couleur restent gouvernés par les tokens, jamais figés.
   · Deux indicateurs contextuels, uniquement à partir de
     données RÉELLES déjà fournies par /api/dashboard :
       – `share` → micro-barre de part (ex. véhicules
         disponibles sur total flotte, encaissé sur revenu).
       – `trend` → pastille de variation (delta mensuel réel).
     Donnée absente → rien n'est inventé, rien ne s'affiche.
   · États : repos · survol (filet marque + fond surface-card-hover)
     · focus visible (anneau bordeaux, offset 2) · squelette au
     chargement (même gabarit, hauteur stable).
   · Responsive : lisible dès 320 px ; cible tactile ≥ 44 px quand
     la carte est cliquable. RTL-safe (propriétés logiques,
     calque de clic plein cadre comme `ReturnCard`).
   ============================================================ */

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { Card, CardContent } from "@/components/ui/card";
import { AppIcon } from "@/components/shared/app-icon";
import { Amount, TypeIcon, type InformationType } from "@/components/shared/semantic-colors";

/** Variation réelle — un delta signé en % + sa légende. */
export interface KpiTrend {
  /** Delta signé (ex. `kpis.revenueDelta`). */
  delta: number;
  /** Légende du delta (ex. « vs mois dernier »). */
  label?: string;
}

/** Part réelle d'un ensemble — dessine la micro-barre. */
export interface KpiShare {
  value: number;
  total: number;
}

/** Teinte sémantique du montant — portée par `Amount`. */
export type KpiAmountTone = "neutral" | "positive" | "negative";

/** Couleur de la micro-barre — uniquement des classes existantes. */
const SHARE_TONE: Record<KpiAmountTone, string> = {
  positive: "bg-success-strong",
  negative: "bg-danger",
  neutral: "bg-info",
};

export interface KpiCardProps {
  /** Libellé de l'indicateur (rendu en `h-eyebrow`). */
  label: string;
  /** Type sémantique de la rubrique — icône via `TypeIcon`. */
  informationType: InformationType;
  /** Montant PRÉ-FORMATÉ (formatMAD / formatNumber) — jamais calculé ici. */
  amount: string;
  /** Teinte sémantique du montant. */
  amountTone?: KpiAmountTone;
  /** Texte de contexte (rendu en `h-meta`), ex. « sur 12 véhicules ». */
  meta?: string;
  /** Variation réelle → pastille tone-success / tone-danger. */
  trend?: KpiTrend;
  /** Part réelle → micro-barre (couleur = teinte du montant). */
  share?: KpiShare;
  /** Navigation optionnelle — la carte devient cliquable (calque plein cadre). */
  onClick?: () => void;
  /** Libellé d'accessibilité du calque de clic. */
  navigationLabel?: string;
  /** Squelette — même gabarit, aucune donnée inventée. */
  loading?: boolean;
}

export function KpiCard({
  label,
  informationType,
  amount,
  amountTone = "neutral",
  meta,
  trend,
  share,
  onClick,
  navigationLabel,
  loading = false,
}: KpiCardProps) {
  /* Squelette — silhouette de la carte chargée en pulsation,
     hauteur stable (min-h calé sur les 124 px mesurés, cf. phase 5). */
  if (loading) {
    return (
      <Card>
        <CardContent className="flex h-full min-h-[124px] flex-col justify-between gap-3 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="h-3 w-20 animate-pulse rounded bg-surface-field" />
            <div className="size-5 animate-pulse rounded bg-surface-field" />
          </div>
          <div>
            <div className="h-7 w-28 animate-pulse rounded bg-surface-field" />
            <div className="mt-2 h-3 w-16 animate-pulse rounded bg-surface-field" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const sharePct =
    share && share.total > 0
      ? Math.min(100, Math.max(0, (share.value / share.total) * 100))
      : null;
  const trendUp = trend ? trend.delta >= 0 : false;

  return (
    <Card
      className={cn(
        "relative overflow-hidden",
        onClick &&
          "cursor-pointer transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-brand-red/35 hover:bg-surface-card-hover",
      )}
    >
      <CardContent className="flex h-full flex-col justify-between gap-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="h-eyebrow">{label}</p>
          <TypeIcon type={informationType} />
        </div>
        <div className="min-w-0">
          <Amount variant={amountTone} className="h-amount-lg tabular-nums block truncate">
            {amount}
          </Amount>
          {meta && <p className="h-meta mt-1 truncate">{meta}</p>}
          {trend && (
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={cn(
                  "status-chip h-badge",
                  trendUp ? "tone-success" : "tone-danger",
                )}
              >
                <AppIcon
                  name={trendUp ? "arrow-up-right" : "arrow-down-right"}
                  size="sm"
                />
                {Math.abs(trend.delta)}%
              </span>
              {trend.label && <span className="h-meta">{trend.label}</span>}
            </div>
          )}
          {sharePct !== null && (
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-field"
              aria-hidden="true"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: sharePct / 100 }}
                transition={{ duration: motionDuration("slow"), ease: MOTION_EASE }}
                style={{ transformOrigin: "left" }}
                className={cn("h-full w-full rounded-full", SHARE_TONE[amountTone])}
              />
            </div>
          )}
        </div>
      </CardContent>
      {/* Calque de clic plein cadre — même grammaire que `ReturnCard` :
          toute la carte est la cible, anneau de focus bordeaux. */}
      {onClick && (
        <button
          type="button"
          onClick={onClick}
          aria-label={navigationLabel ?? label}
          className="absolute inset-0 rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/45 focus-visible:ring-offset-2"
        />
      )}
    </Card>
  );
}