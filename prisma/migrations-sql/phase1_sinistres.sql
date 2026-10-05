-- Module Sinistres — phase 1 (PostgreSQL / Supabase)
-- Modèle conforme aux informations usuelles d'une déclaration automobile au Maroc.
-- La loi 17-99 est un cadre métier : cette migration ne prétend pas remplacer un avis juridique.

create extension if not exists pgcrypto;
create sequence if not exists public.sinistre_reference_seq;

create or replace function public.next_sinistre_reference()
returns text language sql volatile set search_path = public as $$
  select 'SIN-' || extract(year from current_date)::int || '-' || lpad(nextval('public.sinistre_reference_seq')::text, 4, '0')
$$;

-- L'agence est portée dans app_metadata.agency par Supabase Auth.
create or replace function public.current_agency()
returns text language sql stable as $$
  select nullif(auth.jwt() -> 'app_metadata' ->> 'agency', '')
$$;

create table if not exists public.assureurs (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  nom text not null,
  nom_ar text,
  code text,
  telephone text,
  email text,
  adresse text,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, nom)
);

create table if not exists public.polices_assurance (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  vehicle_id text not null references public."Vehicle"(id) on delete cascade,
  assureur_id uuid not null references public.assureurs(id) on delete restrict,
  numero_police text not null,
  date_debut date not null,
  date_fin date not null,
  franchise numeric(12,2) not null default 0 check (franchise >= 0),
  garanties jsonb not null default '[]'::jsonb,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, numero_police),
  check (date_fin >= date_debut)
);

create table if not exists public.sinistres (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  reference text not null default public.next_sinistre_reference(),
  vehicle_id text not null references public."Vehicle"(id) on delete restrict,
  reservation_id text references public."Reservation"(id) on delete set null,
  client_id text references public."Client"(id) on delete set null,
  conducteur_nom text,
  conducteur_cin text,
  date_heure timestamptz not null,
  ville text not null,
  adresse text,
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  type text not null check (type in ('collision','vol','incendie','bris_glace','dommage_corporel','vandalisme')),
  responsabilite text not null default 'a_determiner' check (responsabilite in ('responsable','non_responsable','partagee','a_determiner')),
  blesses boolean not null default false,
  pv_police boolean not null default false,
  pv_numero text,
  pv_autorite text check (pv_autorite is null or pv_autorite in ('police','gendarmerie')),
  constat_amiable boolean not null default false,
  description text,
  assureur_id uuid references public.assureurs(id) on delete set null,
  police_assurance_id uuid references public.polices_assurance(id) on delete set null,
  numero_police text,
  numero_dossier_assureur text,
  franchise numeric(12,2) not null default 0 check (franchise >= 0),
  montant_estime numeric(12,2) not null default 0 check (montant_estime >= 0),
  montant_indemnise numeric(12,2) not null default 0 check (montant_indemnise >= 0),
  montant_charge_client numeric(12,2) not null default 0 check (montant_charge_client >= 0),
  statut text not null default 'brouillon' check (statut in ('brouillon','declare_assureur','expertise','reparation','indemnise','cloture','litige','refuse')),
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, reference),
  check (not pv_police or (pv_numero is not null and pv_autorite is not null))
);

create table if not exists public.sinistre_parties (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  sinistre_id uuid not null references public.sinistres(id) on delete cascade,
  type_partie text not null default 'tiers' check (type_partie in ('tiers','temoin','blesse')),
  nom text not null,
  cin text,
  telephone text,
  adresse text,
  vehicle_immatriculation text,
  assureur text,
  numero_police text,
  observations text,
  created_at timestamptz not null default now()
);

create table if not exists public.sinistre_documents (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  sinistre_id uuid not null references public.sinistres(id) on delete cascade,
  type_document text not null,
  nom_fichier text not null,
  storage_path text not null unique,
  mime_type text not null,
  taille_octets bigint not null check (taille_octets > 0),
  uploaded_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.sinistre_historique (
  id uuid primary key default gen_random_uuid(),
  agency_id text not null,
  sinistre_id uuid not null references public.sinistres(id) on delete cascade,
  statut text check (statut is null or statut in ('brouillon','declare_assureur','expertise','reparation','indemnise','cloture','litige','refuse')),
  action text not null,
  commentaire text,
  actor_id text,
  created_at timestamptz not null default now()
);

create index if not exists sinistres_agency_statut_idx on public.sinistres(agency_id, statut);
create index if not exists sinistres_vehicle_idx on public.sinistres(vehicle_id);
create index if not exists sinistres_date_idx on public.sinistres(date_heure desc);
create index if not exists sinistres_assureur_idx on public.sinistres(assureur_id);
create index if not exists polices_vehicle_idx on public.polices_assurance(vehicle_id);
create index if not exists parties_sinistre_idx on public.sinistre_parties(sinistre_id);
create index if not exists documents_sinistre_idx on public.sinistre_documents(sinistre_id);
create index if not exists historique_sinistre_date_idx on public.sinistre_historique(sinistre_id, created_at desc);

-- RLS : aucun accès anonyme ; un utilisateur Supabase authentifié ne voit que son agence.
do $$ declare t text; begin
  foreach t in array array['assureurs','polices_assurance','sinistres','sinistre_parties','sinistre_documents','sinistre_historique'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_agency_access', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (agency_id = public.current_agency()) with check (agency_id = public.current_agency())',
      t || '_agency_access', t
    );
  end loop;
end $$;

grant select, insert, update, delete on public.assureurs, public.polices_assurance, public.sinistres, public.sinistre_parties, public.sinistre_documents, public.sinistre_historique to authenticated;
grant usage, select on sequence public.sinistre_reference_seq to authenticated;

-- Bucket privé. Les objets sont rangés sous <agency>/sinistres/<sinistre-id>/<uuid>.<ext>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sinistre-documents', 'sinistre-documents', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false;

drop policy if exists sinistre_documents_agency_storage on storage.objects;
create policy sinistre_documents_agency_storage on storage.objects
for all to authenticated
using (bucket_id = 'sinistre-documents' and (storage.foldername(name))[1] = public.current_agency())
with check (bucket_id = 'sinistre-documents' and (storage.foldername(name))[1] = public.current_agency());
