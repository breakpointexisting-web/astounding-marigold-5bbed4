-- Module Sinistres — phase 3 : documents, photos et constat amiable
-- (PostgreSQL / Supabase)
--
-- Complète la table `sinistre_documents` créée en phase 1 avec ce dont le
-- téléversement direct-vers-bucket a besoin, et ajoute au sinistre le
-- constat amiable numérique.
--
-- Rappel phase 1 (déjà en place, non redéfini ici) :
--   * bucket PRIVÉ « sinistre-documents », 10 Mo, pdf/jpeg/png/webp ;
--   * politique RLS `sinistre_documents_agency_storage` qui impose
--     (storage.foldername(name))[1] = public.current_agency().
--     C'est pourquoi le chemin applicatif est
--     <agence>/sinistres/<sinistre>/<uuid>.<ext> — voir
--     src/lib/sinistres/documents.ts.
--
-- Migration idempotente : rejouable sans risque.

-- ---------------------------------------------------------------------------
-- 1. Colonnes supplémentaires sur les documents
-- ---------------------------------------------------------------------------

alter table public.sinistre_documents
  -- Vue de la photo (avant / arrière / côté conducteur / côté passager / …),
  -- NULL pour toute pièce qui n'est pas une photo de dégâts.
  add column if not exists vue_photo text,
  -- Empreinte SHA-256 du contenu RÉELLEMENT déposé dans le bucket, calculée
  -- par la route de confirmation après re-téléchargement de l'objet.
  -- Sert à (a) détecter un doublon exact, (b) prouver l'intégrité d'une
  -- pièce transmise à l'assureur ou à un expert.
  add column if not exists sha256 text,
  -- Taille du fichier AVANT compression côté navigateur. Permet d'afficher
  -- le gain réel ("8,2 Mo → 410 Ko") et de documenter que la pièce a été
  -- recompressée — un expert doit savoir qu'il ne regarde pas l'original.
  add column if not exists taille_originale_octets bigint,
  -- Dimensions de l'image, mesurées côté serveur (sharp) à la confirmation.
  add column if not exists largeur_px integer,
  add column if not exists hauteur_px integer;

-- Une même pièce ne doit pas être déposée deux fois dans le même dossier.
-- Index partiel : les documents antérieurs à cette migration n'ont pas de
-- sha256 et ne doivent pas bloquer la contrainte.
create unique index if not exists sinistre_documents_dedup_idx
  on public.sinistre_documents (sinistre_id, sha256)
  where sha256 is not null;

-- Liste des pièces d'un dossier, triée par type puis par date.
create index if not exists sinistre_documents_type_idx
  on public.sinistre_documents (sinistre_id, type_document, created_at);

-- ---------------------------------------------------------------------------
-- 2. Constat amiable numérique
-- ---------------------------------------------------------------------------

-- ⚠️ NE PAS confondre avec la colonne `constat_amiable` (boolean) créée en
-- phase 1, qui indique seulement « un constat papier a-t-il été établi ? ».
-- Le constat NUMÉRIQUE vit dans une colonne distincte, d'où le suffixe.
alter table public.sinistres
  -- Constat amiable complet (contexte, véhicules A et B, 17 circonstances,
  -- croquis et signatures en data URL PNG). Structure décrite par
  -- src/lib/sinistres/constat.ts.
  --
  -- POURQUOI DU JSONB ET PAS DES TABLES : l'imprimé est un tout, figé par
  -- l'usage ; il est toujours lu et écrit en bloc, jamais interrogé champ
  -- par champ. Le croquis et les deux signatures y sont inclus en base64
  -- (environ 60 à 150 Ko au total) : le constat reste ainsi exportable en
  -- PDF même si le stockage objet n'est pas configuré sur l'installation.
  add column if not exists constat_amiable_data jsonb,
  -- Horodatage de la dernière signature recueillie (les deux conducteurs).
  add column if not exists constat_signe_le timestamptz;

-- Retrouver rapidement les dossiers munis d'un constat amiable.
create index if not exists sinistres_constat_idx
  on public.sinistres (agency_id, constat_signe_le)
  where constat_amiable_data is not null;

-- ---------------------------------------------------------------------------
-- 3. Reprise de l'existant
-- ---------------------------------------------------------------------------

-- Un dossier dont le constat NUMÉRIQUE est signé coche aussi l'indicateur
-- booléen hérité de la phase 1 : la check-list des pièces s'appuie dessus.
update public.sinistres
   set constat_amiable = true
 where constat_amiable_data is not null
   and constat_signe_le is not null
   and constat_amiable = false;

-- Les pièces créées avant cette phase n'ont ni empreinte ni dimensions :
-- rien à reprendre, les colonnes restent NULL et la check-list les compte
-- normalement (seul `type_document` est utilisé pour la complétude).
