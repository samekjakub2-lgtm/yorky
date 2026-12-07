-- =============================================================================
-- Yorky – bohatšie dlaždice v Okolí (úryvok bio, štítok NOVÝ)
--
-- discover_nearby (a interná nearby_profiles) vracia navyše bio_preview (prvých 90 znakov
-- bio – rovnako ako get_swipe_deck vracia 140) a is_new (profil mladší ako 7 dní, iba
-- boolean – dátum vzniku sa nikdy nevracia). Filtre, radenie, blokovanie, ban, inkognito,
-- rate limit aj práva ostávajú bez zmeny.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] väzba na profiles / auth.users cez on delete cascade: netýka sa
--   [x] blokovanie oboma smermi: rovnaké podmienky ako doteraz (blocks + user_bans)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou ani časom aktivity/vzniku v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/32_discover_tile_extras.test.sql
--   [x] spätne kompatibilná: rovnaké parametre, nové stĺpce iba na konci výsledku
--       (bežiaca appka ich ignoruje)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- Návratový typ sa mení, preto drop + create (create or replace by zlyhalo).
drop function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean);
drop function public.nearby_profiles(integer, integer, integer, integer, text[], text[], boolean, boolean);

create function public.nearby_profiles(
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
  is_verified boolean,
  bio_preview text,
  is_new boolean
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
      p.is_verified,
      p.bio,
      p.created_at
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
    c.is_verified,
    left(c.bio, 90),
    -- Iba áno/nie (profil mladší ako 7 dní), nikdy dátum vzniku.
    c.created_at > now() - interval '7 days'
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online)
  order by c.bucket, c.activity_rank desc, c.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

create function public.discover_nearby(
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
  is_verified boolean,
  bio_preview text,
  is_new boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('discover', 30, interval '1 minute');
  return query select * from public.nearby_profiles(
    p_limit, p_offset, p_age_min, p_age_max, p_roles, p_looking_for, p_with_photo, p_online_only
  );
end;
$$;

revoke all on function public.nearby_profiles(integer, integer, integer, integer, text[], text[], boolean, boolean)
  from public, anon, authenticated;
revoke all on function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean)
  from public, anon;
grant execute on function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean)
  to authenticated;
