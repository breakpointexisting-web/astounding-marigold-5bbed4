-- Corbeille : retrait réversible sans suppression de l'historique ni des pièces.
BEGIN;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "Infraction" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE public.sinistres ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ(6);
CREATE INDEX IF NOT EXISTS "Invoice_deletedAt_idx" ON "Invoice" ("deletedAt");
CREATE INDEX IF NOT EXISTS "Infraction_deletedAt_idx" ON "Infraction" ("deletedAt");
CREATE INDEX IF NOT EXISTS sinistres_agency_id_deleted_at_idx ON public.sinistres (agency_id, deleted_at);
COMMIT;
