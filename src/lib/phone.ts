// ============================================================
// Normalisation des numéros de téléphone pour WhatsApp (wa.me).
// Format attendu par wa.me : international, sans "+", sans espaces.
//
// Règles (Maroc en priorité) :
//   "+212 6 12 34 56 78"  → "212612345678"
//   "00212612345678"      → "212612345678"
//   "06 12 34 56 78"      → "212612345678"
//   "07-12-34-56-78"      → "212712345678"
// Espaces, points, tirets et parenthèses sont nettoyés.
// Retourne null si le numéro est vide ou invalide.
// ============================================================

export function toWhatsAppPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;

  // Nettoie espaces, points, tirets, parenthèses.
  let p = raw.replace(/[\s.\-()]/g, "");
  if (!p) return null;

  // "+212…" → "212…"
  if (p.startsWith("+")) p = p.slice(1);
  // "00212…" → "212…"
  else if (p.startsWith("00")) p = p.slice(2);

  // Numéro national marocain "06…" / "07…" (10 chiffres) → "2126…" / "2127…"
  if (/^0[67]\d{8}$/.test(p)) p = `212${p.slice(1)}`;

  // Validation finale : uniquement des chiffres, format international
  // plausible (E.164 : 10 à 15 chiffres, ne commence pas par 0).
  if (!/^[1-9]\d{9,14}$/.test(p)) return null;

  return p;
}

/** Masque un numéro pour l'affichage/le journal : ne garde que les 4 derniers chiffres. */
export function maskPhone(raw: string | null | undefined): string {
  if (!raw) return "****";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 4 ? `****${digits.slice(-4)}` : "****";
}
