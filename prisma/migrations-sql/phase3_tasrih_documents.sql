-- =====================================================================
-- Phase 3 — Tasrih-Saeq : DOCUMENTS ET SÉCURITÉ DES PIÈCES
--
-- Migration ADDITIVE UNIQUEMENT :
--   1. Trois colonnes FACULTATIVES/avec défaut sur la table existante
--      "TasrihSettings" (aucune colonne obligatoire ajoutée) :
--        - "documentRetentionDays" INTEGER **NULLABLE SANS DÉFAUT** :
--          aucune durée légale de conservation n'est inventée. NULL =
--          aucune durée imposée (paramètre configurable, laissé vide).
--        - "maxFileMb" INTEGER NOT NULL DEFAULT 10 (taille max d'un
--          fichier téléversé) ;
--        - "maxBundleMb" INTEGER NOT NULL DEFAULT 2 (taille max du dossier
--          PDF unique, reprise du guide Tasrih-Saeq / NARSA).
--   2. Une nouvelle table "TasrihDocument" : métadonnées des pièces du
--      module. Le CONTENU n'est JAMAIS en base : les fichiers vivent dans
--      le bucket Supabase Storage PRIVÉ « tasrih-documents » (déjà créé),
--      chemin <ownerType>/<ownerId>/<uuid>.<ext> — aucun nom de fichier,
--      aucun numéro de pièce dans le chemin.
--
-- AUCUNE modification des colonnes existantes : Vehicle.imageUrl,
-- Reservation.clientSignature, InfractionDocument.* et toute colonne lue
-- par le site public restent strictement intacts. La table
-- "InfractionDocument" n'est NI supprimée NI modifiée (les données
-- actuelles sont fictives ; purge manuelle via
-- prisma/scripts/purge_legacy_documents.sql).
--
-- À exécuter tel quel dans Supabase (SQL Editor), AVANT de déployer le
-- code de la phase 3. Idempotent : réexécutable sans erreur
-- (IF NOT EXISTS / ON CONFLICT / EXCEPTION WHEN duplicate_object).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Paramètres documents (TasrihSettings — colonnes additionnelles)
-- ---------------------------------------------------------------------
-- documentRetentionDays : NULL par défaut — AUCUNE durée légale inventée.
ALTER TABLE "TasrihSettings" ADD COLUMN IF NOT EXISTS "documentRetentionDays" INTEGER;
ALTER TABLE "TasrihSettings" ADD COLUMN IF NOT EXISTS "maxFileMb"         INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "TasrihSettings" ADD COLUMN IF NOT EXISTS "maxBundleMb"       INTEGER NOT NULL DEFAULT 2;
-- Note libre facultative : aucun type légal n'est inventé par défaut.
ALTER TABLE "TasrihSettings" ADD COLUMN IF NOT EXISTS "preDeclarationDocNote" TEXT;

-- Cohérence (acceptent NULL, n'entravent aucune ligne existante).
DO $$ BEGIN
  ALTER TABLE "TasrihSettings" DROP CONSTRAINT IF EXISTS "TasrihSettings_documentRetentionDays_check";
  ALTER TABLE "TasrihSettings"
    ADD CONSTRAINT "TasrihSettings_documentRetentionDays_check"
    CHECK ("documentRetentionDays" IS NULL OR "documentRetentionDays" >= 1);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihSettings" DROP CONSTRAINT IF EXISTS "TasrihSettings_maxFileMb_check";
  ALTER TABLE "TasrihSettings"
    ADD CONSTRAINT "TasrihSettings_maxFileMb_check"
    CHECK ("maxFileMb" >= 1 AND "maxFileMb" <= 50);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihSettings" DROP CONSTRAINT IF EXISTS "TasrihSettings_maxBundleMb_check";
  ALTER TABLE "TasrihSettings"
    ADD CONSTRAINT "TasrihSettings_maxBundleMb_check"
    CHECK ("maxBundleMb" >= 1 AND "maxBundleMb" <= 10);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- 2) Table "TasrihDocument" — métadonnées des pièces (contenu en Storage)
--
--    kind         : JUSTIFICATIF_AFFECTATION | PIECE_IDENTITE | PERMIS |
--                   PREUVE_TASRIH | DOSSIER_UNIQUE | AUTRE
--    identityType : CNIE | CARTE_SEJOUR | PASSEPORT (PIECE_IDENTITE seul)
--    version/replacesId : remplacement = NOUVELLE ligne pointant la
--                   précédente — l'ancienne version n'est jamais écrasée.
--    deletedAt    : suppression logique uniquement.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TasrihDocument" (
  "id"               TEXT NOT NULL,
  "kind"             TEXT NOT NULL,
  "identityType"     TEXT,
  "storagePath"      TEXT NOT NULL,
  "mimeType"         TEXT NOT NULL,
  "sizeBytes"        INTEGER NOT NULL,
  "sha256"           TEXT NOT NULL,
  "version"          INTEGER NOT NULL DEFAULT 1,
  "replacesId"       TEXT,
  "originalName"     TEXT NOT NULL,
  "infractionId"     TEXT,
  "preDeclarationId" TEXT,
  "reservationId"    TEXT,
  "clientId"         TEXT,
  "uploadedById"     TEXT,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT now(),
  "deletedAt"        TIMESTAMP(3),
  CONSTRAINT "TasrihDocument_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "TasrihDocument" DROP CONSTRAINT IF EXISTS "TasrihDocument_kind_check";
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_kind_check"
    CHECK ("kind" IN ('JUSTIFICATIF_AFFECTATION', 'PIECE_IDENTITE', 'PERMIS',
                      'PREUVE_TASRIH', 'DOSSIER_UNIQUE', 'AUTRE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihDocument" DROP CONSTRAINT IF EXISTS "TasrihDocument_identityType_check";
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_identityType_check"
    CHECK ("identityType" IS NULL OR "identityType" IN ('CNIE', 'CARTE_SEJOUR', 'PASSEPORT'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihDocument" DROP CONSTRAINT IF EXISTS "TasrihDocument_version_check";
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_version_check"
    CHECK ("version" >= 1);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Clés étrangères vers les dossiers (toutes NULL-ables : un document peut
-- être porté par la fiche client — réutilisable pour plusieurs dossiers —
-- ou rattaché à un dossier précis).
DO $$ BEGIN
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_infractionId_fkey"
    FOREIGN KEY ("infractionId") REFERENCES "Infraction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_preDeclarationId_fkey"
    FOREIGN KEY ("preDeclarationId") REFERENCES "TasrihPreDeclaration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Versions : chaîne de remplacement (l'ancienne ligne n'est jamais écrasée).
DO $$ BEGIN
  ALTER TABLE "TasrihDocument"
    ADD CONSTRAINT "TasrihDocument_replacesId_fkey"
    FOREIGN KEY ("replacesId") REFERENCES "TasrihDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Index (identiques aux @@index du schéma Prisma).
CREATE INDEX IF NOT EXISTS "TasrihDocument_kind_idx"             ON "TasrihDocument"("kind");
CREATE INDEX IF NOT EXISTS "TasrihDocument_infractionId_idx"     ON "TasrihDocument"("infractionId");
CREATE INDEX IF NOT EXISTS "TasrihDocument_preDeclarationId_idx" ON "TasrihDocument"("preDeclarationId");
CREATE INDEX IF NOT EXISTS "TasrihDocument_reservationId_idx"    ON "TasrihDocument"("reservationId");
CREATE INDEX IF NOT EXISTS "TasrihDocument_clientId_idx"         ON "TasrihDocument"("clientId");
CREATE INDEX IF NOT EXISTS "TasrihDocument_replacesId_idx"       ON "TasrihDocument"("replacesId");
CREATE INDEX IF NOT EXISTS "TasrihDocument_deletedAt_idx"        ON "TasrihDocument"("deletedAt");

-- ---------------------------------------------------------------------
-- 3) Row Level Security — activée SANS politique.
--    L'application se connecte avec le rôle propriétaire (DATABASE_URL /
--    DIRECT_URL Supabase), qui contourne la RLS ; les clés Storage
--    (SUPABASE_SERVICE_ROLE_KEY) ne servent QU'AU BUCKET privé, jamais
--    pour des requêtes de base de données. Cohérent avec le reste du
--    schéma (phases 1 et 2).
-- ---------------------------------------------------------------------
ALTER TABLE "TasrihDocument" ENABLE ROW LEVEL SECURITY;
