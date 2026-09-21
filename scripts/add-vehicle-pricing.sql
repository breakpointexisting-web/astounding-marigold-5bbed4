-- ============================================================================
-- AJOUT DES TARIFS SPÉCIFIQUES PAR VÉHICULE
-- À appliquer sur Supabase (SQL Editor) OU via `bun run db:push` depuis l'app
-- de gestion (prisma db push fait exactement la même chose).
--
-- Columns ADDITIVES : aucune donnée existante n'est modifiée ni supprimée.
-- NULL = le véhicule hérite du tarif de sa catégorie (comportement actuel).
-- Renseigner une valeur = ce tarif remplace celui de la catégorie (site public
-- et application). Le site public détecte automatiquement ces colonnes :
-- il fonctionne AVANT comme APRÈS cette migration.
-- ============================================================================

ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "priceDay" INTEGER;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "price3to6Days" INTEGER;
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "price7plusDays" INTEGER;

-- Optionnel : description libre affichée sur le site public (sinon générée
-- automatiquement à partir des caractéristiques du véhicule).
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "description" TEXT;
