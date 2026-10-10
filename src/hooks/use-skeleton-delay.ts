"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Retard anti-clignotement des squelettes — 150 ms.
 *
 * Règle (cf. diagnostic clignotement mobile) :
 * - premier chargement d'une vue (aucune donnée en mémoire) : le skeleton
 *   s'affiche IMMÉDIATEMENT — hauteur réservée, jamais d'écran vide ni
 *   d'état « aucun résultat » clignotant avant le contenu ;
 * - rechargement (mutation, rafraîchissement : la donnée précédente est
 *   encore en mémoire) : l'ancien contenu reste à l'écran ; le skeleton
 *   n'apparaît que si le chargement dépasse 150 ms.
 *
 * → plus de « skeleton d'une fraction de seconde remplacé par le contenu »
 *   (clignotement / saut au montage de la vue sur mobile).
 *
 * @param loading   état de chargement courant de la vue.
 * @param dataSize  taille du jeu de données en mémoire (0 = pas encore).
 * @returns `true` uniquement si le skeleton doit être peint.
 */
const SKELETON_DELAY_MS = 150;

export function useSkeletonDelay(loading: boolean, dataSize: number): boolean {
  const [showSkeleton, setShowSkeleton] = useState(loading);
  const everHadData = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (dataSize > 0) everHadData.current = true;
  }, [dataSize]);

  useEffect(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    if (!loading) {
      // Données arrivées (ou erreur) : on repasse au contenu, immédiatement.
      setShowSkeleton(false);
      return;
    }
    if (!everHadData.current) {
      // Premier chargement : skeleton immédiat (hauteur déjà réservée).
      setShowSkeleton(true);
      return;
    }
    // Rechargement : on garde l'ancien contenu ; skeleton au-delà de 150 ms.
    timer.current = window.setTimeout(
      () => setShowSkeleton(true),
      SKELETON_DELAY_MS
    );
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [loading, dataSize]);

  return showSkeleton;
}
