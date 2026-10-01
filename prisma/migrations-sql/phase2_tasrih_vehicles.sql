-- =====================================================================
-- Phase 2 — Tasrih-Saeq : VÉHICULES
--
-- Migration ADDITIVE UNIQUEMENT :
--   1. 11 colonnes FACULTATIVES (nullable, sans valeur par défaut) sur la
--      table "Vehicle" existante : aucune colonne obligatoire, aucun
--      renommage, aucune suppression. Le site public, qui lit "Vehicle",
--      n'est pas impacté (les colonnes sont NULL pour les lignes
--      existantes).
--   2. Une nouvelle table "TasrihPlateLetterMap" (table de conversion
--      latin → arabe des lettres de plaque). ELLE EST VIDE PAR DÉFAUT :
--      aucune correspondance n'est inventée, c'est l'agence qui la
--      renseigne dans les paramètres. Elle ne sert que de SUGGESTION non
--      bloquante (toute lettre non reconnue est signalée dans l'UI).
--
-- À exécuter tel quel dans Supabase (SQL Editor), AVANT de déployer le
-- code de la phase 2 (les requêtes Prisma sur Vehicle référencent ces
-- colonnes dès que le client est régénéré).
-- Idempotent : réexécutable sans erreur (IF NOT EXISTS / ON CONFLICT).
--
-- Rappel des règles du guide (NARSA) portées par ces colonnes :
--   - tasrihContractType : "achat" si l'agence est propriétaire,
--     "location" sinon (période de location obligatoire dans ce cas) ;
--   - tasrihPurchaseDate : date de première mise en circulation au Maroc
--     si le véhicule est neuf, date de mutation s'il a été acheté après
--     une mutation (firstRegistrationDate / mutationDate conservent la
--     source de cette date) ;
--   - tasrihVehicleStatus : statut PORTAIL saisi MANUELLEMENT par
--     l'utilisateur (À ajouter / Ajouté / Accepté / Rejeté + motif) —
--     jamais synchronisé, aucune API, aucun scraping ;
--   - plateNumber / plateLetterAr / plateWilaya : plaque au format du
--     portail (numéro d'enregistrement, lettre ARABE lue sur la carte
--     grise, préfecture).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Colonnes facultatives sur "Vehicle" (toutes NULL-ables)
-- ---------------------------------------------------------------------
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "tasrihContractType"     TEXT;        -- 'achat' | 'location'
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "firstRegistrationDate"  TIMESTAMP(3); -- 1re mise en circulation au Maroc (véhicule neuf)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "mutationDate"           TIMESTAMP(3); -- date de mutation (véhicule acheté après mutation)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "tasrihPurchaseDate"     TIMESTAMP(3); -- « Date d'Achat » du portail = 1re mise en circulation OU mutation
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "contractStart"          TIMESTAMP(3); -- début de location (requis si contrat = 'location')
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "contractEnd"            TIMESTAMP(3); -- fin de location (requis si contrat = 'location', après le début)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "plateNumber"            TEXT;         -- numéro d'enregistrement (format portail)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "plateLetterAr"          TEXT;         -- une seule lettre arabe (lue sur la carte grise)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "plateWilaya"            TEXT;         -- préfecture (nombre)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "tasrihVehicleStatus"   TEXT;         -- 'A_AJOUTER' | 'AJOUTE' | 'ACCEPTE' | 'REJETE' (NULL = À ajouter)
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "tasrihRejectReason"     TEXT;         -- motif de rejet portail (saisi manuellement)

-- ---------------------------------------------------------------------
-- 2) Contraintes de cohérence (n'entravent aucune ligne existante :
--    toutes les colonnes sont NULL, et chaque CHECK accepte NULL)
-- ---------------------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_tasrihContractType_check";
  ALTER TABLE "Vehicle"
    ADD CONSTRAINT "Vehicle_tasrihContractType_check"
    CHECK ("tasrihContractType" IS NULL OR "tasrihContractType" IN ('achat', 'location'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_tasrihVehicleStatus_check";
  ALTER TABLE "Vehicle"
    ADD CONSTRAINT "Vehicle_tasrihVehicleStatus_check"
    CHECK ("tasrihVehicleStatus" IS NULL OR "tasrihVehicleStatus" IN ('A_AJOUTER', 'AJOUTE', 'ACCEPTE', 'REJETE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_plateLetterAr_check";
  ALTER TABLE "Vehicle"
    ADD CONSTRAINT "Vehicle_plateLetterAr_check"
    CHECK ("plateLetterAr" IS NULL OR length("plateLetterAr") = 1);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Index de filtrage pour la page « Véhicules Tasrih » (statut saisi).
CREATE INDEX IF NOT EXISTS "Vehicle_tasrihVehicleStatus_idx" ON "Vehicle"("tasrihVehicleStatus");

-- ---------------------------------------------------------------------
-- 3) Table de conversion latin → arabe (SUGGESTION non bloquante)
--
--    VIDE PAR DÉFAUT : aucune correspondance n'est fournie. L'agence la
--    renseigne elle-même dans Paramètres → Tasrih-Saeq. Modifiable via
--    l'API /api/tasrih/letter-map (admin). Une lettre latine non trouvée
--    dans cette table est simplement SIGNALÉE dans l'UI : la lettre
--    arabe doit toujours être confirmée sur la carte grise.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TasrihPlateLetterMap" (
  "id"           TEXT NOT NULL,
  "latinLetter"  TEXT NOT NULL,      -- lettre latine de la plaque actuelle (ex. "A")
  "arabicLetter" TEXT NOT NULL,      -- lettre arabe suggérée, à confirmer sur la carte grise
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT now(),
  "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT now(),
  CONSTRAINT "TasrihPlateLetterMap_pkey" PRIMARY KEY ("id")
);

-- Une seule entrée par lettre latine (contrainte d'unicité Prisma).
CREATE UNIQUE INDEX IF NOT EXISTS "TasrihPlateLetterMap_latinLetter_key"
  ON "TasrihPlateLetterMap"("latinLetter");

-- ---------------------------------------------------------------------
-- 4) Row Level Security — activée SANS politique.
--    L'application se connecte avec le rôle propriétaire (DATABASE_URL /
--    DIRECT_URL Supabase), qui contourne la RLS ; aucune clé anon/service
--    n'accède à ces tables. Cohérent avec le reste du schéma.
-- ---------------------------------------------------------------------
ALTER TABLE "TasrihPlateLetterMap" ENABLE ROW LEVEL SECURITY;
