-- Module Sinistres — phase 2 : délais et déclaration (PostgreSQL / Supabase)
--
-- Ajoute au sinistre ce qui manque pour piloter la déclaration à l'assureur :
--   * la trace de la déclaration réellement effectuée (date, canal, accusé) ;
--   * le brouillon de l'assistant en 4 étapes (circonstances, pièces, étape) ;
--   * le message prêt à envoyer à l'assureur.
--
-- CE QUI N'EST VOLONTAIREMENT PAS STOCKÉ : la date limite de déclaration.
-- Elle se recalcule à partir de `date_heure` + `type` par src/lib/sinistres/delais.ts,
-- seul endroit où la règle (jours ouvrables, jours fériés) est décrite. La
-- persister figerait une règle qui reste « à valider avec l'assureur ».
--
-- Migration idempotente : rejouable sans risque.

-- ---------------------------------------------------------------------------
-- 1. Colonnes de déclaration
-- ---------------------------------------------------------------------------

alter table public.sinistres
  add column if not exists date_declaration timestamptz,
  add column if not exists canal_declaration text,
  add column if not exists declaration_circonstances jsonb not null default '{}'::jsonb,
  add column if not exists declaration_pieces jsonb not null default '[]'::jsonb,
  add column if not exists declaration_etape smallint not null default 0,
  add column if not exists declaration_message text,
  add column if not exists accuse_reception text;

comment on column public.sinistres.date_declaration is
  'Horodatage de la déclaration effectivement transmise à l''assureur. NULL = non déclaré.';
comment on column public.sinistres.canal_declaration is
  'Canal utilisé pour la déclaration (trace écrite exigée en pratique par les assureurs).';
comment on column public.sinistres.declaration_circonstances is
  'Brouillon étape 1 de l''assistant : météo, luminosité, voie, choc, récit… (cf. src/lib/sinistres/declaration.ts).';
comment on column public.sinistres.declaration_pieces is
  'Brouillon étape 3 : [{ id, fournie, reference }] pour la check-list des pièces.';
comment on column public.sinistres.declaration_etape is
  'Dernière étape atteinte dans l''assistant (0 = non commencé, 4 = récapitulatif validé).';
comment on column public.sinistres.declaration_message is
  'Message prêt à envoyer à l''assureur, tel qu''il a été copié/expédié.';
comment on column public.sinistres.accuse_reception is
  'Référence de l''accusé de réception renvoyé par l''assureur.';

-- ---------------------------------------------------------------------------
-- 2. Contraintes
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sinistres_canal_declaration_check') then
    alter table public.sinistres
      add constraint sinistres_canal_declaration_check
      check (canal_declaration is null or canal_declaration in
        ('email', 'whatsapp', 'telephone', 'agence', 'courrier', 'portail'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'sinistres_declaration_etape_check') then
    alter table public.sinistres
      add constraint sinistres_declaration_etape_check
      check (declaration_etape between 0 and 4);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Index
-- ---------------------------------------------------------------------------

-- Sert le compte à rebours : on cherche les sinistres NON déclarés d'une agence
-- et on les trie par date de survenance pour en déduire l'échéance.
create index if not exists sinistres_agency_declaration_idx
  on public.sinistres (agency_id, date_declaration, date_heure);

-- ---------------------------------------------------------------------------
-- 4. Reprise de l'existant
-- ---------------------------------------------------------------------------

-- Un sinistre déjà passé au-delà du statut « déclaré » possède forcément une
-- déclaration : à défaut de mieux on retient sa date de création.
update public.sinistres
   set date_declaration = created_at
 where date_declaration is null
   and statut in ('declare_assureur', 'expertise', 'reparation', 'indemnise', 'cloture', 'litige', 'refuse');
