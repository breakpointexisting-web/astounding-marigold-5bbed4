-- =====================================================================
-- Option « Deuxième conducteur » — réservations
--
-- Migration ADDITIVE UNIQUEMENT :
--   une colonne JSONB nullable sur la table "Reservation" existante.
--   Aucune colonne obligatoire, aucun renommage, aucune suppression.
--   Les réservations déjà en base conservent `secondDriver = NULL` et
--   restent affichables / imprimables telles quelles. L'ancien site, qui
--   n'envoie pas ce champ, n'est pas impacté.
--
-- Format de la valeur (JSONB) :
--   {
--     "firstName": "…", "lastName": "…",
--     "idNumber": "…",        -- CIN OU passeport (un seul champ)
--     "licenseNumber": "…",
--     "phone": "…" | null     -- facultatif
--   }
--
-- Option GRATUITE : aucune ligne de facturation, aucun changement de prix.
-- Aucun index nécessaire : la colonne n'est jamais interrogée en filtre,
-- elle est seulement relue avec la réservation.
--
-- À exécuter tel quel dans Supabase (SQL Editor) avant de déployer le
-- code qui référence la colonne. Idempotent (IF NOT EXISTS).
-- =====================================================================

ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "secondDriver" JSONB;

COMMENT ON COLUMN "Reservation"."secondDriver" IS
  'Deuxième conducteur (option gratuite, un seul maximum) : { firstName, lastName, idNumber (CIN ou passeport), licenseNumber, phone }. NULL = aucun deuxième conducteur.';
