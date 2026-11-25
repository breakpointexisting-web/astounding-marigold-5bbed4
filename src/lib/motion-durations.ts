/**
 * Durées d'animation partagées (phase 3, tokens § 8).
 * ------------------------------------------------------------
 * Constante d'affichage PURE — aucune logique métier : les durées
 * CSS du système (`--dur-1/2/3`, 120 / 180 / 250 ms) sont la seule
 * source de vérité, y compris sous `prefers-reduced-motion` (les
 * variables tombent à 0 dans ce cas, cf. `tokens.css`).
 *
 * `framer-motion` ne lit PAS les media queries CSS : ses durées
 * DOIVENT passer par `getMotionDurations()` (secondes, 0 si
 * mouvement réduit). Le kill global CSS à 0,01 ms est un
 * anti-pattern — il ne couvrait pas framer-motion.
 *
 * Périmètre phase 3 : le module est créé ici ; le re-câblage des
 * sites `framer-motion` (tous dans les vues, hors périmètre de
 * cette étape) est un chantier phase 4.
 */

export const MOTION_DURATIONS_MS = {
  /** 120 ms — micro-interactions (survol, focus). */
  fast: 120,
  /** 180 ms — défaut (apparitions, feuilles). */
  base: 180,
  /** 250 ms — plafond mission (transitions de panneaux). */
  slow: 250,
} as const;

export type MotionDurationKey = keyof typeof MOTION_DURATIONS_MS;

/** Easing unique du système (= `--ck-ease`), pour framer-motion et le JS impératif. */
export const MOTION_EASE = [0.2, 0.7, 0.2, 1] as const;

function readCssDurationMs(variable: string, fallbackMs: number): number {
  if (typeof document === "undefined") return fallbackMs;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  const ms = Number.parseFloat(raw);
  if (!Number.isFinite(ms)) return fallbackMs;
  // La variable peut être exprimée en ms (« 180ms ») ou en s (« 0.18s »).
  return raw.endsWith("ms") ? ms : ms * 1000;
}

/**
 * Durées lues depuis les variables CSS, en SECONDES (unité
 * framer-motion). Retourne 0 pour chaque durée quand
 * `prefers-reduced-motion: reduce` est actif.
 */
export function getMotionDurations(): { fast: number; base: number; slow: number } {
  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return { fast: 0, base: 0, slow: 0 };
  }
  const toSeconds = (ms: number) => ms / 1000;
  return {
    fast: toSeconds(readCssDurationMs("--dur-1", MOTION_DURATIONS_MS.fast)),
    base: toSeconds(readCssDurationMs("--dur-2", MOTION_DURATIONS_MS.base)),
    slow: toSeconds(readCssDurationMs("--dur-3", MOTION_DURATIONS_MS.slow)),
  };
}

/** Une durée unique, en secondes, pour `transition={{ duration }}`. */
export function motionDuration(key: MotionDurationKey = "base"): number {
  return getMotionDurations()[key];
}
