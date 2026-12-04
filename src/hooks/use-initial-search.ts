"use client";

import { useState } from "react";

/**
 * Pré-remplissage de la recherche interne d'une section.
 *
 * La recherche globale de l'en-tête choisit un résultat (véhicule, client,
 * réservation, facture) ; la page ouvre alors la section concernée en lui
 * passant `{ query, nonce }` :
 *
 *   - `query` est injectée dans le champ de recherche de la section, qui
 *     isole ainsi la fiche exacte (la recherche de la section fonctionnait
 *     déjà, elle n'avait simplement rien à chercher) ;
 *   - `nonce` distingue deux sélections identiques successives : sans lui,
 *     choisir deux fois la même fiche depuis la recherche ne relancerait
 *     aucun effet (la valeur de `query` n'aurait pas changé).
 *
 * La vue remonte son état de recherche et le garde ensuite : l'utilisateur
 * peut le modifier librement ; seule une nouvelle sélection (nonce différent)
 * remplace sa saisie.
 */
export function useInitialSearch(initialSearch?: { query: string; nonce: number }) {
  const [search, setSearch] = useState(initialSearch?.query ?? "");
  const [lastNonce, setLastNonce] = useState(initialSearch?.nonce);

  if (initialSearch && initialSearch.nonce !== lastNonce) {
    setLastNonce(initialSearch.nonce);
    setSearch(initialSearch.query);
  }

  return [search, setSearch] as const;
}
