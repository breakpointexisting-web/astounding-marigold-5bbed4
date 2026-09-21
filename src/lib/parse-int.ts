/**
 * Convertit une valeur de formulaire (string | number | null | undefined)
 * en entier positif, ou null si vide/invalide.
 * Utilisé pour les champs tarifaires facultatifs (« hériter de la catégorie »).
 */
export function parseOptionalInt(
  input: unknown,
): number | null {
  if (input === null || input === undefined || input === "") return null;
  const n = typeof input === "number" ? input : parseInt(String(input), 10);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

