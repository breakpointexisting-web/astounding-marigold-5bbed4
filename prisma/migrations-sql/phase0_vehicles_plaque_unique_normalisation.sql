-- =====================================================================
-- Véhicules — unicité des plaques et normalisation marque / modèle
--
-- Contexte : en base de démonstration, le numéro 78901 est porté par
-- trois véhicules (« 78901-G-3 », « 78901-G-6 », « 78901-B-12 » issus de
-- trois jeux de données différents) et certaines marques sont saisies
-- en capitales (« HYUNDAI Tucson »).
--
-- Ce script est en TROIS temps, à exécuter dans l'ordre dans Supabase
-- (SQL Editor). Il ne supprime AUCUNE ligne et ne modifie aucune autre
-- table.
--
-- Décision métier (option la plus conservatrice) :
--   · l'unicité porte sur la plaque COMPLÈTE normalisée (numéro + lettre
--     + préfecture, sans espaces ni tirets, en capitales). Deux véhicules
--     réels peuvent partager le même numéro dans deux préfectures
--     différentes : une contrainte sur le seul numéro serait fausse ;
--   · les doublons éventuels ne sont PAS corrigés automatiquement : la
--     requête 1 les liste, un humain choisit quelle fiche garder (la
--     plaque se lit sur la carte grise). L'index (étape 3) échoue tant
--     qu'un doublon subsiste — c'est voulu ;
--   · la normalisation ne touche qu'une liste FERMÉE de marques connues.
-- =====================================================================

-- 1) Contrôle : plaques en doublon après normalisation, et numéros
--    partagés (à vérifier sur les cartes grises).
SELECT upper(regexp_replace(plate, '[\s\-–]', '', 'g')) AS plaque_normalisee,
       count(*) AS nb, string_agg(id || ' : ' || plate || ' (' || brand || ' ' || model || ')', ' | ') AS fiches
FROM "Vehicle"
GROUP BY 1 HAVING count(*) > 1;

SELECT split_part(plate, '-', 1) AS numero, count(*) AS nb, string_agg(plate, ', ') AS plaques
FROM "Vehicle"
GROUP BY 1 HAVING count(*) > 1;

-- 2) Normalisation de la casse (liste fermée, idempotente).
UPDATE "Vehicle" SET brand = CASE lower(trim(brand))
    WHEN 'hyundai' THEN 'Hyundai'
    WHEN 'dacia' THEN 'Dacia'
    WHEN 'renault' THEN 'Renault'
    WHEN 'peugeot' THEN 'Peugeot'
    WHEN 'citroen' THEN 'Citroën'
    WHEN 'citroën' THEN 'Citroën'
    WHEN 'volkswagen' THEN 'Volkswagen'
    WHEN 'vw' THEN 'Volkswagen'
    WHEN 'kia' THEN 'Kia'
    WHEN 'toyota' THEN 'Toyota'
    WHEN 'fiat' THEN 'Fiat'
    WHEN 'opel' THEN 'Opel'
    WHEN 'skoda' THEN 'Skoda'
    WHEN 'audi' THEN 'Audi'
    WHEN 'bmw' THEN 'BMW'
    WHEN 'mercedes' THEN 'Mercedes-Benz'
    WHEN 'mercedes-benz' THEN 'Mercedes-Benz'
    ELSE brand END
WHERE lower(trim(brand)) IN ('hyundai','dacia','renault','peugeot','citroen','citroën','volkswagen','vw','kia',
  'toyota','fiat','opel','skoda','audi','bmw','mercedes','mercedes-benz');

-- Modèles saisis entièrement en capitales (« TUCSON ») : initiale seule en
-- capitale. Les modèles alphanumériques (« 208 », « i10 », « C3 ») ne
-- contiennent pas trois lettres capitales consécutives et sont ignorés.
UPDATE "Vehicle" SET model = initcap(lower(model))
WHERE model = upper(model) AND model ~ '[A-Z]{3,}' AND model !~ '[0-9]';

-- 3) Contrainte d'unicité sur la plaque normalisée (échoue tant qu'un
--    doublon listé à l'étape 1 n'a pas été résolu à la main).
CREATE UNIQUE INDEX IF NOT EXISTS "Vehicle_plate_normalized_key"
  ON "Vehicle" (upper(regexp_replace(plate, '[\s\-–]', '', 'g')));
