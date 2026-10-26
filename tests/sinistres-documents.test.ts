// =============================================================================
// Sinistres — phase 3 : pièces du dossier, chemins de stockage, check-list.
// =============================================================================

import { describe, it, expect } from "vitest";
import {
  MAX_FICHIER_OCTETS,
  PIECES_FICHIER,
  SINISTRE_DOCUMENTS_BUCKET,
  TYPES_DOCUMENT_SINISTRE,
  VUES_PHOTO,
  VUES_PHOTO_RECOMMANDEES,
  buildSinistreStoragePath,
  canSinistreDocument,
  documentAuditDetails,
  estTypeDocumentValide,
  estVuePhotoValide,
  evaluerDossier,
  isValidSinistreStoragePath,
  libelleDossier,
  libelleTypeDocument,
  libelleVuePhoto,
  typeAccepteVue,
  type DocumentSinistre,
} from "@/lib/sinistres/documents";
import { PIECES_DECLARATION, type ContextePieces } from "@/lib/sinistres/declaration";
import {
  signSinistreUploadToken,
  verifySinistreUploadToken,
} from "@/lib/sinistres/upload-token";

const UUID = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
const AGENCE = "AHMED-RED-CARS";
const SINISTRE = "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d";

const BASE: ContextePieces = {
  type: "collision",
  blesses: false,
  pvPolice: false,
  constatAmiable: true,
  avecTiers: true,
};

function doc(partiel: Partial<DocumentSinistre> & { type: string }): DocumentSinistre {
  return {
    id: `doc-${Math.random().toString(16).slice(2)}`,
    vue: null,
    nomFichier: "piece.pdf",
    mimeType: "application/pdf",
    tailleOctets: 1024,
    tailleOrigineOctets: null,
    largeurPx: null,
    hauteurPx: null,
    createdAt: "2026-10-05T09:00:00.000Z",
    uploadedBy: "u1",
    ...partiel,
  };
}

// ---------------------------------------------------------------------------
describe("vocabulaire des pièces", () => {
  it("dérive les types téléversables de la check-list de déclaration", () => {
    // Toute pièce « fichier » doit être téléversable, et réciproquement :
    // c'est ce qui garantit que la check-list ne demande jamais une pièce
    // qu'on ne peut pas déposer.
    const attendus = PIECES_DECLARATION.filter((p) => p.justificatif === "fichier").map((p) => p.id);
    expect(PIECES_FICHIER.map((p) => p.id)).toEqual(attendus);
    for (const id of attendus) expect(TYPES_DOCUMENT_SINISTRE).toContain(id);
  });

  it("n'expose pas les pièces de simple saisie comme téléversables", () => {
    // « coordonnées du tiers » est une donnée du dossier, pas un fichier.
    expect(TYPES_DOCUMENT_SINISTRE).not.toContain("coordonnees_tiers");
  });

  it("accepte les types hors check-list et refuse l'inconnu", () => {
    expect(estTypeDocumentValide("croquis_constat")).toBe(true);
    expect(estTypeDocumentValide("autre")).toBe(true);
    expect(estTypeDocumentValide("facture_hotel")).toBe(false);
    expect(estTypeDocumentValide(null)).toBe(false);
  });

  it("étiquette les types dans les deux langues", () => {
    expect(libelleTypeDocument("carte_grise", "fr")).toMatch(/carte grise/i);
    expect(libelleTypeDocument("carte_grise", "ar")).toContain("الرمادية");
    // Valeur inconnue : on retourne l'identifiant plutôt que du vide.
    expect(libelleTypeDocument("inconnu", "fr")).toBe("inconnu");
  });

  it("propose exactement 4 vues recommandées, les 4 faces du véhicule", () => {
    expect(VUES_PHOTO_RECOMMANDEES).toHaveLength(4);
    expect(VUES_PHOTO_RECOMMANDEES.map((v) => v.id)).toEqual([
      "avant",
      "arriere",
      "lateral_conducteur",
      "lateral_passager",
    ]);
    expect(VUES_PHOTO.length).toBeGreaterThan(4);
  });

  it("ne rattache une vue qu'aux photos de dégâts", () => {
    expect(typeAccepteVue("photos_degats")).toBe(true);
    expect(typeAccepteVue("carte_grise")).toBe(false);
    expect(estVuePhotoValide("avant")).toBe(true);
    expect(estVuePhotoValide("dessus")).toBe(false);
    expect(libelleVuePhoto(null, "fr")).toBe("");
  });

  it("aligne la taille maximale sur la limite du bucket (phase 1)", () => {
    expect(MAX_FICHIER_OCTETS).toBe(10485760);
    expect(SINISTRE_DOCUMENTS_BUCKET).toBe("sinistre-documents");
  });
});

// ---------------------------------------------------------------------------
describe("chemin de stockage", () => {
  it("place l'AGENCE en premier segment (exigence de la politique RLS)", () => {
    // La politique posée en phase 1 impose
    //   (storage.foldername(name))[1] = public.current_agency()
    const chemin = buildSinistreStoragePath(AGENCE, SINISTRE, UUID, "jpg");
    expect(chemin).toBe(`${AGENCE}/sinistres/${SINISTRE}/${UUID}.jpg`);
    expect(chemin!.split("/")[0]).toBe(AGENCE);
    expect(chemin!.split("/")).toHaveLength(4);
  });

  it("refuse toute tentative de traversée ou de segment douteux", () => {
    expect(buildSinistreStoragePath("../evil", SINISTRE, UUID, "pdf")).toBeNull();
    expect(buildSinistreStoragePath(AGENCE, "a/b", UUID, "pdf")).toBeNull();
    expect(buildSinistreStoragePath(AGENCE, SINISTRE, "pas-un-uuid", "pdf")).toBeNull();
    expect(buildSinistreStoragePath(AGENCE, SINISTRE, UUID, "exe")).toBeNull();
    expect(buildSinistreStoragePath(AGENCE, SINISTRE, UUID, "svg")).toBeNull();
  });

  it("ne laisse jamais le nom d'origine entrer dans le chemin", () => {
    const chemin = buildSinistreStoragePath(AGENCE, SINISTRE, UUID, "jpg")!;
    expect(chemin).not.toMatch(/piece|photo|cin|permis/i);
    expect(chemin).toContain(UUID);
  });

  it("valide un chemin et vérifie l'agence quand elle est fournie", () => {
    const chemin = `${AGENCE}/sinistres/${SINISTRE}/${UUID}.png`;
    expect(isValidSinistreStoragePath(chemin)).toBe(true);
    expect(isValidSinistreStoragePath(chemin, AGENCE)).toBe(true);
    // Accès croisé entre agences : refusé.
    expect(isValidSinistreStoragePath(chemin, "AUTRE-AGENCE")).toBe(false);
  });

  it("rejette les chemins malformés", () => {
    expect(isValidSinistreStoragePath("")).toBe(false);
    expect(isValidSinistreStoragePath(`/${AGENCE}/sinistres/${SINISTRE}/${UUID}.png`)).toBe(false);
    expect(isValidSinistreStoragePath(`${AGENCE}/../${SINISTRE}/${UUID}.png`)).toBe(false);
    // Le littéral « sinistres » est obligatoire : pas de mélange avec un
    // autre module qui partagerait le bucket.
    expect(isValidSinistreStoragePath(`${AGENCE}/tasrih/${SINISTRE}/${UUID}.png`)).toBe(false);
    expect(isValidSinistreStoragePath(`${AGENCE}/sinistres/${SINISTRE}/photo.png`)).toBe(false);
    expect(isValidSinistreStoragePath(`${AGENCE}/sinistres/${UUID}.png`)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe("permissions sur les pièces", () => {
  it("laisse admin et manager tout faire", () => {
    for (const role of ["admin", "manager"]) {
      expect(canSinistreDocument(role, "voir")).toBe(true);
      expect(canSinistreDocument(role, "televerser")).toBe(true);
      expect(canSinistreDocument(role, "supprimer")).toBe(true);
    }
  });

  it("autorise l'agent à déposer mais jamais à supprimer", () => {
    expect(canSinistreDocument("agent", "voir")).toBe(true);
    expect(canSinistreDocument("agent", "televerser")).toBe(true);
    expect(canSinistreDocument("agent", "supprimer")).toBe(false);
  });

  it("limite tout autre rôle à la lecture", () => {
    for (const role of ["comptable", "inconnu", "", null, undefined]) {
      expect(canSinistreDocument(role, "voir")).toBe(true);
      expect(canSinistreDocument(role, "televerser")).toBe(false);
      expect(canSinistreDocument(role, "supprimer")).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
describe("journal d'audit", () => {
  it("ne divulgue ni nom de fichier ni donnée personnelle", () => {
    const ligne = documentAuditDetails("ajoute", {
      id: "doc-1",
      sinistreId: SINISTRE,
      type: "cin_conducteur",
      vue: null,
      tailleOctets: 4096,
    });
    expect(ligne).toContain("cin_conducteur");
    expect(ligne).toContain(SINISTRE);
    expect(ligne).toContain("4096");
    // Rien qui ressemble à un nom de fichier ou à un numéro de pièce.
    expect(ligne).not.toMatch(/\.(pdf|jpg|png|webp)/i);
    expect(ligne).not.toMatch(/AB\d{6}/);
  });

  it("distingue les trois actions", () => {
    const base = { sinistreId: SINISTRE, type: "carte_grise" };
    expect(documentAuditDetails("ajoute", base)).toMatch(/ajoutée/i);
    expect(documentAuditDetails("consulte", base)).toMatch(/consultation/i);
    expect(documentAuditDetails("supprime", base)).toMatch(/retirée/i);
  });
});

// ---------------------------------------------------------------------------
describe("check-list et indicateur « dossier complet »", () => {
  it("ne compte une pièce que si le FICHIER existe réellement", () => {
    const vide = evaluerDossier(BASE, []);
    expect(vide.dossierComplet).toBe(false);
    expect(vide.lignes.find((l) => l.id === "carte_grise")!.etat).toBe("manquante");

    const avec = evaluerDossier(BASE, [doc({ type: "carte_grise" })]);
    expect(avec.lignes.find((l) => l.id === "carte_grise")!.etat).toBe("fournie");
    expect(avec.lignes.find((l) => l.id === "carte_grise")!.documents).toHaveLength(1);
  });

  it("satisfait une pièce de SAISIE par les données du dossier", () => {
    const sans = evaluerDossier(BASE, []);
    expect(sans.lignes.find((l) => l.id === "coordonnees_tiers")!.etat).toBe("manquante");

    const avec = evaluerDossier(BASE, [], { coordonnees_tiers: true });
    expect(avec.lignes.find((l) => l.id === "coordonnees_tiers")!.etat).toBe("saisie");
  });

  it("passe « dossier complet » quand toutes les pièces obligatoires sont là", () => {
    const obligatoires = PIECES_DECLARATION.filter(
      (p) => p.requise(BASE) && p.obligatoire(BASE) && p.justificatif === "fichier"
    );
    const documents = obligatoires.map((p) => doc({ type: p.id }));
    const evaluation = evaluerDossier(BASE, documents, { coordonnees_tiers: true });

    expect(evaluation.manquantes).toHaveLength(0);
    expect(evaluation.dossierComplet).toBe(true);
    expect(evaluation.progression).toBe(100);
    expect(evaluation.obligatoiresFournies).toBe(evaluation.obligatoiresTotal);
  });

  it("ignore les pièces facultatives dans la complétude", () => {
    const obligatoires = PIECES_DECLARATION.filter(
      (p) => p.requise(BASE) && p.obligatoire(BASE) && p.justificatif === "fichier"
    );
    const evaluation = evaluerDossier(
      BASE,
      obligatoires.map((p) => doc({ type: p.id })),
      { coordonnees_tiers: true }
    );
    // Le rapport d'expert est attendu mais pas bloquant.
    expect(evaluation.lignes.find((l) => l.id === "rapport_expert")!.etat).toBe("facultative");
    expect(evaluation.dossierComplet).toBe(true);
  });

  it("s'adapte au contexte : un vol n'attend pas de photos mais un récépissé", () => {
    const vol: ContextePieces = { ...BASE, type: "vol", constatAmiable: false, avecTiers: false };
    const ids = evaluerDossier(vol, []).lignes.map((l) => l.id);
    expect(ids).toContain("recepisse_plainte");
    expect(ids).not.toContain("photos_degats");
    expect(ids).not.toContain("coordonnees_tiers");
  });

  it("signale les vues recommandées manquantes sans jamais bloquer", () => {
    const sansPhoto = evaluerDossier(BASE, []);
    expect(sansPhoto.vuesManquantes).toHaveLength(4);

    const deuxVues = evaluerDossier(BASE, [
      doc({ type: "photos_degats", vue: "avant", mimeType: "image/jpeg" }),
      doc({ type: "photos_degats", vue: "arriere", mimeType: "image/jpeg" }),
    ]);
    expect(deuxVues.vuesManquantes.map((v) => v.id)).toEqual([
      "lateral_conducteur",
      "lateral_passager",
    ]);
    // Les photos sont facultatives : elles ne retiennent pas la complétude.
    expect(deuxVues.lignes.find((l) => l.id === "photos_degats")!.obligatoire).toBe(false);
  });

  it("n'attend aucune vue quand les photos ne sont pas demandées (vol)", () => {
    const vol: ContextePieces = { ...BASE, type: "vol" };
    expect(evaluerDossier(vol, []).vuesManquantes).toHaveLength(0);
  });

  it("regroupe plusieurs fichiers sous la même pièce", () => {
    const evaluation = evaluerDossier(BASE, [
      doc({ type: "photos_degats", vue: "avant" }),
      doc({ type: "photos_degats", vue: "arriere" }),
      doc({ type: "photos_degats", vue: "degats" }),
    ]);
    expect(evaluation.lignes.find((l) => l.id === "photos_degats")!.documents).toHaveLength(3);
  });

  it("progresse proportionnellement aux seules pièces obligatoires", () => {
    const evaluation = evaluerDossier(BASE, [doc({ type: "carte_grise" })]);
    expect(evaluation.progression).toBeGreaterThan(0);
    expect(evaluation.progression).toBeLessThan(100);
  });

  it("rend un libellé bilingue cohérent avec l'état", () => {
    const incomplet = libelleDossier(evaluerDossier(BASE, []), "fr");
    expect(incomplet.titre).toMatch(/incomplet/i);
    expect(incomplet.tone).toBe("danger");

    const obligatoires = PIECES_DECLARATION.filter(
      (p) => p.requise(BASE) && p.obligatoire(BASE) && p.justificatif === "fichier"
    );
    const complet = libelleDossier(
      evaluerDossier(BASE, obligatoires.map((p) => doc({ type: p.id })), { coordonnees_tiers: true }),
      "ar"
    );
    expect(complet.tone).toBe("success");
    expect(complet.titre).toContain("مكتمل");
  });
});

// ---------------------------------------------------------------------------
describe("jeton de téléversement", () => {
  const scope = { agencyId: AGENCE, sinistreId: SINISTRE, type: "carte_grise", vue: null };
  const chemin = `${AGENCE}/sinistres/${SINISTRE}/${UUID}.pdf`;

  it("valide un jeton intact", () => {
    const token = signSinistreUploadToken({ path: chemin, userId: "u1", scope });
    expect(verifySinistreUploadToken(token, { path: chemin, userId: "u1", scope })).not.toBeNull();
  });

  it("refuse un autre utilisateur, un autre chemin, une autre agence", () => {
    const token = signSinistreUploadToken({ path: chemin, userId: "u1", scope });
    expect(verifySinistreUploadToken(token, { path: chemin, userId: "u2", scope })).toBeNull();
    expect(
      verifySinistreUploadToken(token, {
        path: `${AGENCE}/sinistres/${SINISTRE}/00000000-0000-4000-8000-000000000000.pdf`,
        userId: "u1",
        scope,
      })
    ).toBeNull();
    expect(
      verifySinistreUploadToken(token, {
        path: chemin,
        userId: "u1",
        scope: { ...scope, agencyId: "AUTRE" },
      })
    ).toBeNull();
  });

  it("refuse de requalifier le type de pièce à la confirmation", () => {
    // Sans ce contrôle, une pièce validée comme « photo » pourrait être
    // enregistrée comme « CIN » et contourner la check-list.
    const token = signSinistreUploadToken({ path: chemin, userId: "u1", scope });
    expect(
      verifySinistreUploadToken(token, {
        path: chemin,
        userId: "u1",
        scope: { ...scope, type: "cin_conducteur" },
      })
    ).toBeNull();
  });

  it("refuse un jeton altéré ou expiré", () => {
    const token = signSinistreUploadToken({ path: chemin, userId: "u1", scope });
    const altere = `${token.slice(0, -2)}XY`;
    expect(verifySinistreUploadToken(altere, { path: chemin, userId: "u1", scope })).toBeNull();
    expect(verifySinistreUploadToken(null, { path: chemin, userId: "u1", scope })).toBeNull();
    expect(verifySinistreUploadToken("sans-point", { path: chemin, userId: "u1", scope })).toBeNull();

    const expire = signSinistreUploadToken({
      path: chemin,
      userId: "u1",
      scope,
      exp: Date.now() - 1000,
    });
    expect(verifySinistreUploadToken(expire, { path: chemin, userId: "u1", scope })).toBeNull();
  });

  it("distingue la vue de photo dans le périmètre", () => {
    const avecVue = { ...scope, type: "photos_degats", vue: "avant" };
    const token = signSinistreUploadToken({ path: chemin, userId: "u1", scope: avecVue });
    expect(verifySinistreUploadToken(token, { path: chemin, userId: "u1", scope: avecVue })).not.toBeNull();
    expect(
      verifySinistreUploadToken(token, {
        path: chemin,
        userId: "u1",
        scope: { ...avecVue, vue: "arriere" },
      })
    ).toBeNull();
  });
});
