-- =============================================================================
-- Yorky – hmotnosť a dĺžka penisu v profile
--
-- Dva nepovinné údaje v profile: weight_kg (40–200) a penis_length_cm (5–30).
-- Vlastník ich nastaví, zmení aj vymaže (null); ostatní ich vidia iba v detaile
-- profilu cez RPC get_profile. Do discover_nearby (mriežka Okolie) sa nepridávajú.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna (iba nové stĺpce v public.profiles, RLS sa nemení)
--   [x] väzba na profiles: stĺpce v profiles → zmažú sa s účtom
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other) – get_profile bez zmeny logiky
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/16_profile_body_metrics.test.sql
--   [x] spätne kompatibilné: nové nullable stĺpce; get_profile vracia stĺpce navyše
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

alter table public.profiles
  add column weight_kg smallint
    constraint profiles_weight_kg_range check (weight_kg between 40 and 200),
  add column penis_length_cm smallint
    constraint profiles_penis_length_cm_range check (penis_length_cm between 5 and 30);

comment on column public.profiles.weight_kg is
  'Nepovinná hmotnosť v kg (40–200). Ostatní ju vidia iba cez get_profile.';
comment on column public.profiles.penis_length_cm is
  'Nepovinná dĺžka penisu v cm (5–30) – údaj o sexuálnom živote (čl. 9 GDPR). Ostatní ju vidia iba cez get_profile.';

-- Profiles nemá tabuľkový UPDATE grant, iba stĺpcové – pridaj nové stĺpce.
grant update (weight_kg, penis_length_cm) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Detail cudzieho profilu – rovnaké ako v 20261130155625, navyše weight_kg a penis_length_cm.
-- Zmena návratového typu vyžaduje drop + create.
-- -----------------------------------------------------------------------------

drop function public.get_profile(uuid);

create function public.get_profile(p_user_id uuid)
returns table (
  id uuid,
  display_name text,
  age integer,
  bio text,
  height_cm smallint,
  distance_bucket_km smallint,
  photo_paths text[],
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  weight_kg smallint,
  penis_length_cm smallint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_user_id <> uid and private.is_blocked_with(p_user_id) then
    return;
  end if;

  return query
  select
    p.id,
    p.display_name,
    extract(year from age(p.birth_date))::integer,
    p.bio,
    p.height_cm,
    case
      when p.hide_distance or p.id = uid then null
      else private.distance_bucket_km(extensions.st_distance(theirs.location, mine.location))
    end,
    coalesce(
      (select array_agg(ph.storage_path order by ph.position)
        from public.profile_photos ph where ph.user_id = p.id),
      '{}'::text[]
    ),
    private.is_online(p.last_active_at, p.is_incognito, p.hide_online),
    p.role,
    p.orientation,
    p.looking_for,
    p.weight_kg,
    p.penis_length_cm
  from public.profiles p
  left join private.user_locations theirs on theirs.user_id = p.id
  left join private.user_locations mine on mine.user_id = uid
  where p.id = p_user_id
    and (p.id = uid or not p.is_incognito);
end;
$$;

revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;
