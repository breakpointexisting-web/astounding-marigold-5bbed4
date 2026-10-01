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

// ============================================================
// Format NATIONAL marocain — 10 chiffres : 06XXXXXXXX / 07XXXXXXXX.
// C'est le format attendu par les formulaires officiels (portail
// Tasrih-Saeq notamment), qui refusent l'indicatif international.
//
//   "+212 6 12 34 56 78" → "0612345678"
//   "212712345678"       → "0712345678"
//   "00212612345678"     → "0612345678"
//   "612345678"          → "0612345678"
//   "06 12 34 56 78"     → "0612345678"
//
// Retourne null si le numéro n'est pas un mobile marocain exploitable
// (fixe 05…, numéro étranger, nombre de chiffres incorrect) : l'appelant
// affiche alors l'anomalie plutôt que de copier une valeur fausse.
// ============================================================

export function toMoroccanNationalPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;

  // Nettoie espaces (y compris insécables), points, tirets, parenthèses, barres.
  let p = raw.replace(/[\s.\-()/\u00A0\u202F]/g, "");
  if (!p) return null;

  if (p.startsWith("+")) p = p.slice(1);
  else if (p.startsWith("00")) p = p.slice(2);

  if (!/^\d+$/.test(p)) return null;

  // Indicatif pays, avec ou sans le 0 national redondant : "2126…" / "21206…".
  if (/^2120[67]\d{8}$/.test(p)) p = p.slice(3);
  else if (/^212[67]\d{8}$/.test(p)) p = `0${p.slice(3)}`;
  // Mobile sans le 0 initial : "612345678".
  else if (/^[67]\d{8}$/.test(p)) p = `0${p}`;

  return /^0[67]\d{8}$/.test(p) ? p : null;
}

/** Le numéro est-il un mobile marocain valide (06/07, 10 chiffres) ? */
export function isMoroccanMobile(raw: string | null | undefined): boolean {
  return toMoroccanNationalPhone(raw) !== null;
}

/** Masque un numéro pour l'affichage/le journal : ne garde que les 4 derniers chiffres. */
export function maskPhone(raw: string | null | undefined): string {
  if (!raw) return "****";
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 4 ? `****${digits.slice(-4)}` : "****";
}
