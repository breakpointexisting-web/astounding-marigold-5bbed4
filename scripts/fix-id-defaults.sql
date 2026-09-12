-- ============================================================
-- FIX : défauts d'identifiant pour les INSERT SQL bruts du site public
-- ============================================================
-- Problème : les colonnes `id` de Client / Reservation / AuditLog sont
-- définies `@id @default(cuid())` côté Prisma. Prisma génère ce cuid
-- côté CLIENT (pas en base), donc `prisma db push` ne crée AUCUN DEFAULT
-- sur ces colonnes. Le site public insère via SQL brut (`pg`) SANS fournir
-- `id` → "null value in column id violates not-null constraint", puis
-- bascule silencieusement vers un repli démo en mémoire (réservation jamais
-- écrite en base, invisible dans l'app).
--
-- Correctif : ajouter un DEFAULT en base. Non destructif et sans impact sur
-- l'app (Prisma continue de générer ses cuid ; le DEFAULT ne sert que lorsque
-- `id` est omis, c.-à-d. les requêtes SQL brutes du site).
--
-- À exécuter UNE FOIS dans Supabase → SQL Editor.
-- ============================================================

ALTER TABLE "Client"     ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE "Reservation" ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;
ALTER TABLE "AuditLog"   ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;

-- (La table "Notification" a déjà ce défaut, ajouté via INTEGRATION.md.)
