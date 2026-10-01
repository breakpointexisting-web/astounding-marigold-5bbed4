-- =====================================================================
-- Purge des ANCIENS documents d'infraction (table "InfractionDocument")
-- — Phase 3 Tasrih-Saeq.
--
-- ⚠️ À EXÉCUTER MANUELLEMENT dans Supabase (SQL Editor), par vous.
--    Ce script n'est lancé par AUCUN code de l'application.
--
-- Contexte : les données actuelles de "InfractionDocument" sont FICTIVES
-- (images stockées en Data URL dans la colonne "url", exposées côté
-- client — cf. audit). La phase 3 les remplace par la table sécurisée
-- "TasrihDocument" (contenu dans le bucket Storage privé). Les données
-- fictives ne sont PAS migrées : elles sont listées puis supprimées.
--
-- La table "InfractionDocument" elle-même N'EST PAS SUPPRIMÉE (migration
-- additive : la table reste en place, plus aucune écriture n'y est faite).
-- Après cette purge, seule la colonne "proofDocumentId" (obsolète) de
-- "TasrihDeclaration" est remise à NULL pour libérer la contrainte.
--
-- Idempotent : réexécutable sans erreur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Étape 1 — APERÇU : lignes qui vont être supprimées (à lire avant).
-- ---------------------------------------------------------------------
SELECT "id",
       "infractionId",
       "type",
       "name",
       length("url")          AS "tailleDataUrl",
       "createdAt"
FROM   "InfractionDocument"
ORDER BY "createdAt" DESC;

SELECT count(*) AS "total_lignes_a_supprimer" FROM "InfractionDocument";

-- Déclarations Tasrih qui pointent encore vers un ancien document (leur
-- colonne "proofDocumentId" sera remise à NULL à l'étape 2).
SELECT "id", "infractionId", "proofDocumentId"
FROM   "TasrihDeclaration"
WHERE  "proofDocumentId" IS NOT NULL;

-- ---------------------------------------------------------------------
-- Étape 2 — SUPPRESSION.
--   2a. Détacher d'abord les références de "TasrihDeclaration"
--       (contrainte de clé étrangère vers "InfractionDocument").
--   2b. Supprimer les lignes de "InfractionDocument".
--       ⚠️ Les Data URL disparaissent définitivement : les données sont
--       fictives, aucun document réel n'est concerné.
-- ---------------------------------------------------------------------
UPDATE "TasrihDeclaration"
SET    "proofDocumentId" = NULL
WHERE  "proofDocumentId" IS NOT NULL;

DELETE FROM "InfractionDocument";

-- ---------------------------------------------------------------------
-- Étape 3 — VÉRIFICATION finale.
-- ---------------------------------------------------------------------
SELECT count(*) AS "InfractionDocument_restantes" FROM "InfractionDocument";   -- attendu : 0
SELECT count(*) AS "preuves_attachees_restantes"
FROM   "TasrihDeclaration"
WHERE  "proofDocumentId" IS NOT NULL;                                          -- attendu : 0

-- Rappel : les nouveaux documents vivent dans "TasrihDocument"
-- (métadonnées) + le bucket Storage privé « tasrih-documents » (contenu).
SELECT count(*) AS "TasrihDocument_nouvelles" FROM "TasrihDocument";
