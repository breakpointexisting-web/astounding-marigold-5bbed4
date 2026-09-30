-- =====================================================================
-- Phase 1 — Tasrih-Saeq : déclaration préalable
-- Migration ADDITIVE UNIQUEMENT : 3 nouvelles tables, aucune colonne
-- ajoutée / modifiée / supprimée sur Client, Reservation, Vehicle
-- (les relations Prisma ajoutées sont virtuelles : la clé étrangère est
-- portée par les nouvelles tables). Le site public n'est pas impacté.
--
-- ⚠️ NON APPLIQUÉE : en attente de votre validation.
-- =====================================================================

CREATE TABLE "TasrihPreDeclaration" (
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
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TasrihPreDeclaration_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TasrihPreDeclaration_status_idx"        ON "TasrihPreDeclaration"("status");
CREATE INDEX "TasrihPreDeclaration_reservationId_idx" ON "TasrihPreDeclaration"("reservationId");
CREATE INDEX "TasrihPreDeclaration_vehicleId_idx"     ON "TasrihPreDeclaration"("vehicleId");
CREATE INDEX "TasrihPreDeclaration_periodStart_idx"   ON "TasrihPreDeclaration"("periodStart");

ALTER TABLE "TasrihPreDeclaration"
  ADD CONSTRAINT "TasrihPreDeclaration_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TasrihPreDeclaration"
  ADD CONSTRAINT "TasrihPreDeclaration_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TasrihPreDeclaration"
  ADD CONSTRAINT "TasrihPreDeclaration_clientId_fkey"
  FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TasrihStatusHistory" (
  "id"            TEXT NOT NULL,
  "declarationId" TEXT NOT NULL,
  "fromStatus"    TEXT,
  "toStatus"      TEXT NOT NULL,
  "note"          TEXT,
  "userId"        TEXT,
  "userName"      TEXT,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TasrihStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TasrihStatusHistory_declarationId_idx" ON "TasrihStatusHistory"("declarationId");

ALTER TABLE "TasrihStatusHistory"
  ADD CONSTRAINT "TasrihStatusHistory_declarationId_fkey"
  FOREIGN KEY ("declarationId") REFERENCES "TasrihPreDeclaration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paramètres configurables : aucun délai légal codé en dur.
CREATE TABLE "TasrihSettings" (
  "id"                     TEXT NOT NULL DEFAULT 'singleton',
  "portalUrl"              TEXT NOT NULL DEFAULT 'https://tasrih-saeq.narsa.gov.ma/InfractionPro/login',
  "contactEmail"           TEXT NOT NULL DEFAULT 'tasrih-saeq@narsa.gov.ma',
  "attentionWindowHours"   INTEGER NOT NULL DEFAULT 24,
  "driverDeclarationMaxMb" INTEGER NOT NULL DEFAULT 2,
  "updatedAt"              TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TasrihSettings_pkey" PRIMARY KEY ("id")
);
