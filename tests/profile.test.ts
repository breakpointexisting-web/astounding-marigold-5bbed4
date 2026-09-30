import { describe, expect, it } from "vitest";
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PROFILE_USER_SELECT,
  collapseSpaces,
  initialsOf,
  normalizeEmailAddress,
  normalizeFullName,
  passwordStrength,
  roleLabel,
  validateNewPassword,
} from "@/lib/profile";
import {
  AVATAR_MAX_DATA_URL_CHARS,
  AVATAR_SIZE,
  avatarSrc,
  isMissingAvatarColumnError,
  parseImageDataUrl,
} from "@/lib/avatar";

/**
 * Menu utilisateur : identité, « Mon profil » (nom, e-mail, photo),
 * changement de mot de passe et déconnexion.
 *
 * Ces tests couvrent les règles PARTAGÉES par les formulaires et les routes
 * API : un message affiché par le formulaire est exactement celui que le
 * serveur appliquerait.
 */

describe("Nom affiché", () => {
  it("nettoie les espaces superflus", () => {
    const res = normalizeFullName("   Ahmed    Bennani  ");
    expect(res).toEqual({ ok: true, value: "Ahmed Bennani" });
  });

  it("refuse un nom vide ou absent", () => {
    expect(normalizeFullName("   ")).toEqual({ ok: false, error: "Le nom est requis." });
    expect(normalizeFullName(undefined).ok).toBe(false);
    expect(normalizeFullName(42).ok).toBe(false);
  });

  it("refuse un nom d'une seule lettre", () => {
    const res = normalizeFullName("A");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("au moins 2 caractères");
  });

  it("refuse un nom trop long", () => {
    const res = normalizeFullName("a".repeat(NAME_MAX_LENGTH + 1));
    expect(res.ok).toBe(false);
  });

  it("accepte les accents et les traits d'union", () => {
    expect(normalizeFullName("Zineb El-Fassi Étoile")).toEqual({
      ok: true,
      value: "Zineb El-Fassi Étoile",
    });
  });

  it("collapseSpaces normalise aussi les sauts de ligne", () => {
    expect(collapseSpaces("Ahmed\n\tBennani")).toBe("Ahmed Bennani");
  });
});

describe("E-mail (identifiant de connexion)", () => {
  it("met en minuscules et retire les espaces", () => {
    expect(normalizeEmailAddress("  Ahmed@Ahmed-Red-Cars.MA ")).toEqual({
      ok: true,
      value: "ahmed@ahmed-red-cars.ma",
    });
  });

  it("refuse les formats invalides", () => {
    for (const bad of ["ahmed", "ahmed@", "@agence.ma", "ahmed@agence", "a b@agence.ma"]) {
      expect(normalizeEmailAddress(bad).ok, bad).toBe(false);
    }
  });

  it("refuse un e-mail vide ou trop long", () => {
    expect(normalizeEmailAddress("").ok).toBe(false);
    expect(normalizeEmailAddress(`${"a".repeat(EMAIL_MAX_LENGTH)}@agence.ma`).ok).toBe(false);
  });
});

describe("Nouveau mot de passe", () => {
  it("accepte un mot de passe conforme", () => {
    expect(validateNewPassword("Nouveau2026!", "Nouveau2026!", "Ancien2025!")).toBeNull();
  });

  it("exige la longueur minimale", () => {
    const error = validateNewPassword("court1");
    expect(error).toContain(`au moins ${PASSWORD_MIN_LENGTH} caractères`);
  });

  it("refuse un mot de passe identique à l'actuel", () => {
    expect(validateNewPassword("Identique1", "Identique1", "Identique1")).toBe(
      "Le nouveau mot de passe doit être différent de l'actuel.",
    );
  });

  it("refuse une confirmation différente", () => {
    expect(validateNewPassword("Nouveau2026!", "Nouveau2026")).toBe(
      "La confirmation ne correspond pas au nouveau mot de passe.",
    );
  });

  it("ignore la confirmation quand elle n'est pas fournie (appel serveur)", () => {
    expect(validateNewPassword("Nouveau2026!")).toBeNull();
  });

  it("refuse les espaces en début ou fin", () => {
    expect(validateNewPassword(" motdepasse ")).toContain("espace");
  });

  it("refuse un mot de passe au-delà de la limite bcrypt", () => {
    expect(validateNewPassword("a".repeat(73))).toContain("72");
  });
});

describe("Robustesse du mot de passe", () => {
  it("note 0 pour une valeur vide", () => {
    expect(passwordStrength("").score).toBe(0);
  });

  it("progresse avec la complexité", () => {
    const faible = passwordStrength("motdepas");
    const excellent = passwordStrength("Loc@tion-Maroc-2026");
    expect(faible.score).toBeLessThan(excellent.score);
    expect(excellent.score).toBe(4);
    expect(excellent.label).toBe("Excellent");
  });

  it("associe une couleur à chaque niveau", () => {
    expect(passwordStrength("Loc@tion-Maroc-2026").tone).toContain("bg-");
  });
});

describe("Initiales (repli sans photo)", () => {
  it("prend les deux premiers mots du nom", () => {
    expect(initialsOf("Ahmed Bennani")).toBe("AB");
    expect(initialsOf("Ahmed Reda Bennani")).toBe("AR");
  });

  it("gère un prénom seul", () => {
    expect(initialsOf("Ahmed")).toBe("A");
  });

  it("se rabat sur l'e-mail puis sur « ? »", () => {
    expect(initialsOf("", "zineb@agence.ma")).toBe("ZI");
    expect(initialsOf(null, null)).toBe("?");
  });
});

describe("Libellé de rôle", () => {
  it("traduit les rôles connus", () => {
    expect(roleLabel("admin")).toBe("Administrateur");
    expect(roleLabel("agent")).toBe("Agent d'agence");
    expect(roleLabel("comptable")).toBe("Comptable");
    expect(roleLabel("inconnu")).toBe("Utilisateur");
  });
});

describe("Sélection Prisma du profil", () => {
  it("ne renvoie jamais le mot de passe ni la photo", () => {
    const keys = Object.keys(PROFILE_USER_SELECT);
    expect(keys).not.toContain("password");
    expect(keys).not.toContain("avatarUrl");
    // `updatedAt` est indispensable : il versionne l'URL de la photo.
    expect(keys).toContain("updatedAt");
  });
});

describe("Photo de profil — data URL", () => {
  it("découpe un data URL image valide", () => {
    const parsed = parseImageDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    expect(parsed).toEqual({ mime: "image/jpeg", base64: "/9j/4AAQSkZJRg==" });
  });

  it("refuse ce qui n'est pas une image base64", () => {
    expect(parseImageDataUrl("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
    expect(parseImageDataUrl("https://exemple.ma/photo.jpg")).toBeNull();
    expect(parseImageDataUrl("data:image/png;base64,")).toBeNull();
    expect(parseImageDataUrl(null)).toBeNull();
  });

  it("garde un plafond cohérent avec un carré de 256 px", () => {
    expect(AVATAR_SIZE).toBe(256);
    expect(AVATAR_MAX_DATA_URL_CHARS).toBeGreaterThan(100_000);
  });
});

describe("URL de la photo", () => {
  it("construit une URL versionnée par updatedAt", () => {
    const iso = "2026-09-30T12:00:00.000Z";
    expect(avatarSrc("usr_1", iso)).toBe(`/api/users/usr_1/avatar?v=${Date.parse(iso)}`);
  });

  it("accepte une Date et un nombre", () => {
    expect(avatarSrc("usr_1", new Date(1_000))).toBe("/api/users/usr_1/avatar?v=1000");
    expect(avatarSrc("usr_1", 42)).toBe("/api/users/usr_1/avatar?v=42");
  });

  it("omet le paramètre quand la version est inconnue", () => {
    expect(avatarSrc("usr_1")).toBe("/api/users/usr_1/avatar");
    expect(avatarSrc("usr_1", null)).toBe("/api/users/usr_1/avatar");
  });

  it("renvoie une chaîne vide sans identifiant (affichage des initiales)", () => {
    expect(avatarSrc("")).toBe("");
  });
});

describe("Colonne avatarUrl absente (db push non exécuté)", () => {
  it("reconnaît le code Prisma P2022", () => {
    expect(isMissingAvatarColumnError(Object.assign(new Error("x"), { code: "P2022" }))).toBe(true);
  });

  it("reconnaît un message mentionnant le champ", () => {
    expect(
      isMissingAvatarColumnError(new Error("Unknown field `avatarUrl` for select statement")),
    ).toBe(true);
  });

  it("laisse passer les autres erreurs", () => {
    expect(isMissingAvatarColumnError(new Error("Connexion refusée"))).toBe(false);
    expect(isMissingAvatarColumnError(null)).toBe(false);
  });
});
