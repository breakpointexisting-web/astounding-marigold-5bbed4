-- =====================================================================
-- Phase 1 — Tasrih-Saeq : déclaration préalable
--
-- Migration ADDITIVE UNIQUEMENT : 3 nouvelles tables. Aucune colonne
-- ajoutée / modifiée / supprimée sur Client, Reservation ou Vehicle
-- (les relations Prisma ajoutées sont virtuelles : la clé étrangère est
-- portée par les nouvelles tables). Le site public, qui insère dans
-- Client et Reservation, n'est donc pas impacté.
--
-- À exécuter tel quel dans Supabase (SQL Editor). Idempotent :
-- réexécutable sans erreur (IF NOT EXISTS / ON CONFLICT DO NOTHING).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Déclarations préalables
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TasrihPreDeclaration" (
  "id"              TEXT NOT NULL,
  "reservationId"   TEXT NOT NULL,
  "vehicleId"       TEXT NOT NULL,
  "clientId"        TEXT NOT NULL,
  "periodStart"     TIMESTAMP(3) NOT NULL,
  "periodEnd"       TIMESTAMP(3) NOT NULL,
  "status"          TEXT NOT NULL DEFAULT 'A_DECLARER',
  "rejectionReason" TEXT,
  "externalRef"     TEXT,
  "snapshot"        JSONB,
  "createdById"     TEXT,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT now(),
  "updatedAt"       TIMESTAMP(3) NOT NULL DEFAULT now(),
  CONSTRAINT "TasrihPreDeclaration_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TasrihPreDeclaration_status_idx"        ON "TasrihPreDeclaration"("status");
CREATE INDEX IF NOT EXISTS "TasrihPreDeclaration_reservationId_idx" ON "TasrihPreDeclaration"("reservationId");
CREATE INDEX IF NOT EXISTS "TasrihPreDeclaration_vehicleId_idx"     ON "TasrihPreDeclaration"("vehicleId");
CREATE INDEX IF NOT EXISTS "TasrihPreDeclaration_periodStart_idx"   ON "TasrihPreDeclaration"("periodStart");

DO $$ BEGIN
  ALTER TABLE "TasrihPreDeclaration"
    ADD CONSTRAINT "TasrihPreDeclaration_reservationId_fkey"
    FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihPreDeclaration"
    ADD CONSTRAINT "TasrihPreDeclaration_vehicleId_fkey"
    FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "TasrihPreDeclaration"
    ADD CONSTRAINT "TasrihPreDeclaration_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- 2) Historique des statuts (en plus de l'AuditLog global)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TasrihStatusHistory" (
  "id"            TEXT NOT NULL,
  "declarationId" TEXT NOT NULL,
  "fromStatus"    TEXT,
  "toStatus"      TEXT NOT NULL,
  "note"          TEXT,
  "userId"        TEXT,
  "userName"      TEXT,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT now(),
  CONSTRAINT "TasrihStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TasrihStatusHistory_declarationId_idx" ON "TasrihStatusHistory"("declarationId");

DO $$ BEGIN
  ALTER TABLE "TasrihStatusHistory"
    ADD CONSTRAINT "TasrihStatusHistory_declarationId_fkey"
    FOREIGN KEY ("declarationId") REFERENCES "TasrihPreDeclaration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- 3) Paramètres configurables (aucun délai légal codé en dur)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "TasrihSettings" (
  "id"                     TEXT NOT NULL DEFAULT 'singleton',
  "portalUrl"              TEXT NOT NULL DEFAULT 'https://tasrih-saeq.narsa.gov.ma/InfractionPro/login',
  "contactEmail"           TEXT NOT NULL DEFAULT 'tasrih-saeq@narsa.gov.ma',
  "attentionWindowHours"   INTEGER NOT NULL DEFAULT 24,
  "driverDeclarationMaxMb" INTEGER NOT NULL DEFAULT 2,
  "updatedAt"              TIMESTAMP(3) NOT NULL DEFAULT now(),
  CONSTRAINT "TasrihSettings_pkey" PRIMARY KEY ("id")
);

-- Ligne singleton par défaut (le code prévoit aussi des valeurs de repli).
INSERT INTO "TasrihSettings" ("id") VALUES ('singleton')
ON CONFLICT ("id") DO NOTHING;

-- ---------------------------------------------------------------------
-- 4) Row Level Security — activée SANS politique.
--    L'application se connecte avec le rôle propriétaire (DATABASE_URL /
--    DIRECT_URL Supabase), qui contourne la RLS ; aucune clé anon/service
--    n'accède à ces tables. Cohérent avec le reste du schéma.
-- ---------------------------------------------------------------------
ALTER TABLE "TasrihPreDeclaration" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TasrihStatusHistory"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TasrihSettings"       ENABLE ROW LEVEL SECURITY;
