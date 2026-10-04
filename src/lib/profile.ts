/**
 * Validation du profil personnel (« Mon profil » + changement de mot de passe).
 *
 * Fonctions PURES, sans DOM ni Prisma : utilisées à la fois par les routes API
 * (`/api/profile`, `/api/profile/password`) et par les formulaires du menu
 * utilisateur, pour que le message d'erreur affiché soit exactement celui que
 * le serveur appliquerait. Testées dans `tests/profile.test.ts`.
 */

/**
 * Champs renvoyés par les routes « profil ». Jamais `password`, jamais
 * `avatarUrl` (data URL servie séparément par /api/users/[id]/avatar).
 */
export const PROFILE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  agency: true,
  active: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 80;
export const EMAIL_MAX_LENGTH = 160;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72; // limite bcrypt (72 octets)

/** Résultat d'une normalisation : valeur propre, ou message prêt à afficher. */
export type FieldResult = { ok: true; value: string } | { ok: false; error: string };

// Volontairement simple : on refuse les fautes de frappe évidentes sans
// prétendre remplacer une vérification par e-mail.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

/** Réduit les espaces multiples et retire les espaces de bord. */
export function collapseSpaces(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/** Nom affiché : 2 à 80 caractères, espaces normalisés. */
export function normalizeFullName(raw: unknown): FieldResult {
  if (typeof raw !== "string") return { ok: false, error: "Le nom est requis." };
  const value = collapseSpaces(raw);
  if (!value) return { ok: false, error: "Le nom est requis." };
  if (value.length < NAME_MIN_LENGTH) {
    return { ok: false, error: `Le nom doit contenir au moins ${NAME_MIN_LENGTH} caractères.` };
  }
  if (value.length > NAME_MAX_LENGTH) {
    return { ok: false, error: `Le nom ne peut pas dépasser ${NAME_MAX_LENGTH} caractères.` };
  }
  return { ok: true, value };
}

/** E-mail : format vérifié, mis en minuscules (identifiant de connexion). */
export function normalizeEmailAddress(raw: unknown): FieldResult {
  if (typeof raw !== "string") return { ok: false, error: "L'e-mail est requis." };
  const value = raw.trim().toLowerCase();
  if (!value) return { ok: false, error: "L'e-mail est requis." };
  if (value.length > EMAIL_MAX_LENGTH) {
    return { ok: false, error: `L'e-mail ne peut pas dépasser ${EMAIL_MAX_LENGTH} caractères.` };
  }
  if (!EMAIL_RE.test(value)) {
    return { ok: false, error: "Format d'e-mail invalide (exemple : nom@agence.ma)." };
  }
  return { ok: true, value };
}

/**
 * Règles du nouveau mot de passe. Retourne `null` si tout est bon, sinon le
 * message à afficher. `confirm` est facultatif (le serveur ne le reçoit pas
 * toujours) ; `current` sert uniquement à refuser un mot de passe identique.
 */
export function validateNewPassword(
  next: unknown,
  confirm?: unknown,
  current?: unknown,
): string | null {
  if (typeof next !== "string" || !next) return "Le nouveau mot de passe est requis.";
  if (next.length < PASSWORD_MIN_LENGTH) {
    return `Le nouveau mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`;
  }
  if (next.length > PASSWORD_MAX_LENGTH) {
    return `Le nouveau mot de passe ne peut pas dépasser ${PASSWORD_MAX_LENGTH} caractères.`;
  }
  if (next.trim().length !== next.length) {
    return "Le mot de passe ne doit pas commencer ni finir par un espace.";
  }
  if (typeof current === "string" && current && current === next) {
    return "Le nouveau mot de passe doit être différent de l'actuel.";
  }
  if (confirm !== undefined && confirm !== null && confirm !== "" && confirm !== next) {
    return "La confirmation ne correspond pas au nouveau mot de passe.";
  }
  return null;
}

export type PasswordStrength = {
  /** 0 (vide) à 4 (excellent) */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** classe de couleur (jauge) */
  tone: string;
};

/**
 * Indicateur de robustesse — purement informatif (la seule règle bloquante
 * reste la longueur minimale).
 */
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "—", tone: "bg-muted" };

  let points = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) points++;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password)) points++;
  if (/[^A-Za-z0-9]/.test(password)) points++;

  const score = Math.min(4, Math.max(1, points - 1)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: "Faible",
    2: "Moyen",
    3: "Bon",
    4: "Excellent",
  };
  const tones: Record<1 | 2 | 3 | 4, string> = {
    1: "bg-destructive",
    2: "bg-warning-strong",
    3: "bg-info",
    4: "bg-success",
  };
  return { score, label: labels[score], tone: tones[score] };
}

/**
 * Initiales affichées quand l'utilisateur n'a pas (encore) de photo.
 * Repli sur l'e-mail, puis sur « ? » — jamais de rendu vide.
 */
export function initialsOf(name?: string | null, email?: string | null): string {
  const source = collapseSpaces(name || "");
  if (source) {
    const parts = source.split(" ").filter(Boolean);
    const letters = parts.slice(0, 2).map((p) => p[0]);
    if (letters.length) return letters.join("").toUpperCase();
  }
  const handle = (email || "").trim();
  if (handle) return handle.slice(0, 2).toUpperCase();
  return "?";
}

/** Libellé lisible du rôle (aligné sur `PERMISSIONS`, utilisable côté serveur). */
export function roleLabel(role?: string | null): string {
  switch (role) {
    case "admin":
      return "Administrateur";
    case "agent":
      return "Agent d'agence";
    case "comptable":
      return "Comptable";
    default:
      return "Utilisateur";
  }
}
