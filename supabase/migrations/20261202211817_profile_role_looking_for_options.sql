-- =============================================================================
-- Yorky – nové možnosti „Pozícia“ a „Čo hľadám“
--
-- Pozícia: odstránené Side, Univerzál premenovaný na Versatil (hodnota 'versatile' ostáva),
-- pridané Ženáč ('married'), Hovnožrúť ('scat'), Fejkový gay ('fake_gay').
-- Čo hľadám: odstránené Hneď teraz ('right_now'), pridané Úlet ('fling'), Rimming,
-- Facesitting, Gloryhole. Existujúcim profilom sa odstránené hodnoty vyčistia.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [-] nová tabuľka: žiadna
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = '' (nezmenené)
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC (nearby_profiles má rovnaký tvar)
--   [x] pgTAP test v supabase/tests/13_profile_attributes_filters.test.sql
--   [~] spätná kompatibilita: stará verzia appky pri uložení 'side'/'right_now' dostane
--       chybu validácie, kým sa nenasadí nová verzia (nasadzujú sa zhruba súčasne)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Obmedzenia na profiles + vyčistenie odstránených hodnôt
-- -----------------------------------------------------------------------------

alter table public.profiles
  drop constraint profiles_role_check,
  drop constraint profiles_looking_for_check;

update public.profiles set role = null where role = 'side';

update public.profiles
   set looking_for = array_remove(looking_for, 'right_now')
 where 'right_now' = any (looking_for);

alter table public.profiles
  add constraint profiles_role_check
    check (role in ('top', 'bottom', 'versatile', 'married', 'scat', 'fake_gay')),
  add constraint profiles_looking_for_check check (
    looking_for <@ array['relationship', 'casual', 'chat', 'friends',
                         'fling', 'rimming', 'facesitting', 'gloryhole']::text[]
    and cardinality(looking_for) <= 8
  );

-- -----------------------------------------------------------------------------
-- 2. Validácia filtrov (Okolie aj Karty) – jediné miesto so zoznamom hodnôt
-- -----------------------------------------------------------------------------

create or replace function private.assert_discovery_filters(
  p_age_min integer,
  p_age_max integer,
  p_roles text[],
  p_looking_for text[]
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if (p_age_min is not null and p_age_min not between 18 and 99)
     or (p_age_max is not null and p_age_max not between 18 and 99)
     or (p_age_min is not null and p_age_max is not null and p_age_min > p_age_max)
     or (p_roles is not null
         and not p_roles <@ array['top', 'bottom', 'versatile', 'married', 'scat', 'fake_gay']::text[])
     or (p_looking_for is not null
         and not p_looking_for <@ array['relationship', 'casual', 'chat', 'friends',
                                        'fling', 'rimming', 'facesitting', 'gloryhole']::text[])
  then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Okolie: nearby_profiles používa spoločnú validáciu (telo inak nezmenené
--    oproti 20261201123019_profile_verification.sql; práva ostávajú)
-- -----------------------------------------------------------------------------

create or replace function public.nearby_profiles(
  p_limit integer default 60,
  p_offset integer default 0,
  p_age_min integer default null,
  p_age_max integer default null,
  p_roles text[] default null,
  p_looking_for text[] default null,
  p_with_photo boolean default false,
  p_online_only boolean default false
)
returns table (
  id uuid,
  display_name text,
  age integer,
  distance_bucket_km smallint,
  primary_photo_path text,
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  status_preset text,
  status_text text,
  is_verified boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_location extensions.geography;
  roles text[] := nullif(p_roles, '{}'::text[]);
  wants text[] := nullif(p_looking_for, '{}'::text[]);
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  perform private.assert_discovery_filters(p_age_min, p_age_max, roles, wants);

  -- Zabanovaný používateľ nevidí nikoho.
  if private.is_banned(uid) then
    return;
  end if;

  select l.location into my_location from private.user_locations l where l.user_id = uid;
  if my_location is null then
    return;
  end if;

  return query
  with candidates as (
    select
      p.id,
      p.display_name,
      extract(year from age(p.birth_date))::integer as age,
      p.hide_distance,
      private.distance_bucket_km(extensions.st_distance(l.location, my_location)) as bucket,
      private.is_online(p.last_active_at, p.is_incognito, p.hide_online) as online,
      -- Radenie podľa aktivity; pri skrytom online stave iba podľa dňa, aby poradie
      -- neprezrádzalo presný čas.
      case when p.hide_online then date_trunc('day', p.last_active_at)
           else p.last_active_at end as activity_rank,
      p.role,
      p.orientation,
      p.looking_for,
      p.status_expires_at > now() as status_active,
      p.status_preset,
      p.status_text,
      p.is_verified
    from public.profiles p
    join private.user_locations l on l.user_id = p.id
    where p.id <> uid
      and not p.is_incognito
      and extensions.st_dwithin(l.location, my_location, 100000) -- max 100 km
      and not exists (select 1 from private.user_bans ub where ub.user_id = p.id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = uid)
      )
      and (roles is null or p.role = any (roles))
      and (wants is null or p.looking_for && wants)
      and (not coalesce(p_with_photo, false)
           or exists (select 1 from public.profile_photos ph where ph.user_id = p.id))
  )
  select
    c.id,
    c.display_name,
    c.age,
    case when c.hide_distance then null else c.bucket end,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = c.id order by ph.position limit 1),
    c.online,
    c.role,
    c.orientation,
    c.looking_for,
    case when c.status_active then c.status_preset end,
    case when c.status_active then c.status_text end,
    c.is_verified
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online)
  order by c.bucket, c.activity_rank desc, c.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;
