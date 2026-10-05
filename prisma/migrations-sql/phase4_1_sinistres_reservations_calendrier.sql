-- Module Sinistres — phase 4.1 : réservations et calendrier
-- PostgreSQL / Supabase — migration additive et idempotente.
--
-- La période d'immobilisation appartient au sinistre (et non à la réservation) :
-- plusieurs réservations peuvent être alertées par un seul accident, sans être
-- modifiées ni annulées automatiquement. `Vehicle.status = out_of_service`
-- matérialise l'état « Immobilisé » dans la flotte existante.

alter table public.sinistres
  add column if not exists immobilisation_debut timestamptz,
  add column if not exists immobilisation_fin_prevue timestamptz,
  add column if not exists immobilisation_fin_reelle timestamptz;

comment on column public.sinistres.immobilisation_debut is
  'Début du blocage calendrier causé par le sinistre.';
comment on column public.sinistres.immobilisation_fin_prevue is
  'Fin estimée du blocage calendrier ; NULL signifie durée indéterminée.';
comment on column public.sinistres.immobilisation_fin_reelle is
  'Date de remise en circulation ; NULL signifie immobilisation non clôturée.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'sinistres_immobilisation_dates_check') then
    alter table public.sinistres
      add constraint sinistres_immobilisation_dates_check check (
        immobilisation_debut is null
        or (
          (immobilisation_fin_prevue is null or immobilisation_fin_prevue >= immobilisation_debut)
          and (immobilisation_fin_reelle is null or immobilisation_fin_reelle >= immobilisation_debut)
        )
      );
  end if;
end $$;

create index if not exists sinistres_vehicle_immobilisation_idx
  on public.sinistres (vehicle_id, immobilisation_debut, immobilisation_fin_prevue)
  where immobilisation_debut is not null;
