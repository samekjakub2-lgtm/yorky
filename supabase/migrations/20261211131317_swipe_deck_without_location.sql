-- =============================================================================
-- Yorky – Karty aj bez povolenej polohy
--
-- Doteraz private.swipe_cards vrátila prázdny balíček, keď volajúci nemal uloženú polohu
-- (nepovolil ju). Teraz mu ukáže profily bez ohľadu na vzdialenosť, zoradené iba podľa
-- aktivity, a distance_bucket_km je vždy null – bez polohy volajúceho sa žiadna vzdialenosť
-- nepočíta ani nevracia. Vtedy sa ukážu aj ľudia, ktorí sami polohu nemajú.
-- S uloženou polohou sa správanie nemení (do 100 km, radenie podľa pásma a aktivity).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] väzba na profiles / auth.users: bez zmeny
--   [x] blokovanie oboma smermi + bany: rovnaké podmienky ako doteraz
--   [x] security definer funkcia: kontrola p_uid (auth.uid() overujú volajúce RPC), set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC (rovnaká signatúra)
--   [x] pgTAP test v supabase/tests/42_swipe_without_location.test.sql
--   [x] spätne kompatibilné: rovnaká signatúra, stará appka iba dostane karty namiesto prázdna
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

create or replace function private.swipe_cards(
  p_uid uuid,
  p_limit integer,
  p_exclude uuid[],
  p_age_min integer,
  p_age_max integer,
  p_roles text[],
  p_looking_for text[],
  p_with_photo boolean,
  p_online_only boolean,
  p_only uuid default null
)
returns table (
  id uuid,
  display_name text,
  age integer,
  distance_bucket_km smallint,
  photo_paths text[],
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  status_preset text,
  status_text text,
  is_verified boolean,
  bio_preview text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  my_location extensions.geography;
  excluded uuid[] := coalesce(p_exclude, '{}'::uuid[]);
begin
  if p_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Zabanovaný používateľ nevidí nikoho.
  if private.is_banned(p_uid) then
    return;
  end if;

  -- Bez polohy (nepovolená) je my_location null: karty bez obmedzenia vzdialenosti,
  -- bez pásma a radené iba podľa aktivity.
  select l.location into my_location from private.user_locations l where l.user_id = p_uid;

  return query
  with candidates as (
    select
      p.id,
      p.display_name,
      extract(year from age(p.birth_date))::integer as age,
      p.hide_distance,
      case when my_location is not null
           then private.distance_bucket_km(extensions.st_distance(l.location, my_location))
      end as bucket,
      private.is_online(p.last_active_at, p.is_incognito, p.hide_online) as online,
      -- Pri skrytom online stave iba podľa dňa, aby poradie neprezrádzalo presný čas.
      case when p.hide_online then date_trunc('day', p.last_active_at)
           else p.last_active_at end as activity_rank,
      p.role,
      p.orientation,
      p.looking_for,
      p.status_expires_at > now() as status_active,
      p.status_preset,
      p.status_text,
      p.is_verified,
      p.bio
    from public.profiles p
    left join private.user_locations l on l.user_id = p.id
    where p.id <> p_uid
      and (p_only is null or p.id = p_only)
      and not (p.id = any (excluded))
      and not p.is_incognito
      and (my_location is null
           or (l.location is not null
               and extensions.st_dwithin(l.location, my_location, 100000))) -- max 100 km
      and not exists (select 1 from private.user_bans ub where ub.user_id = p.id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = p_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = p_uid)
      )
      -- Už lajknutí, matche a aktívne passy.
      and not exists (select 1 from public.likes lk where lk.liker_id = p_uid and lk.likee_id = p.id)
      and not exists (
        select 1 from public.matches m
        where m.user_a = least(p_uid, p.id) and m.user_b = greatest(p_uid, p.id)
      )
      and not exists (
        select 1 from public.profile_passes pp
        where pp.user_id = p_uid and pp.passed_user_id = p.id and pp.expires_at > now()
      )
      and (p_roles is null or p.role = any (p_roles))
      and (p_looking_for is null or p.looking_for && p_looking_for)
      and (not coalesce(p_with_photo, false)
           or exists (select 1 from public.profile_photos ph where ph.user_id = p.id))
  )
  select
    c.id,
    c.display_name,
    c.age,
    case when c.hide_distance then null else c.bucket end,
    coalesce(
      (select array_agg(x.storage_path order by x.position)
         from (select ph.storage_path, ph.position from public.profile_photos ph
                where ph.user_id = c.id order by ph.position limit 6) x),
      '{}'::text[]
    ),
    c.online,
    c.role,
    c.orientation,
    c.looking_for,
    case when c.status_active then c.status_preset end,
    case when c.status_active then c.status_text end,
    c.is_verified,
    left(c.bio, 140)
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online)
  order by c.bucket nulls last, c.activity_rank desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 20);
end;
$$;
revoke all on function private.swipe_cards(uuid, integer, uuid[], integer, integer, text[], text[], boolean, boolean, uuid)
  from public, anon, authenticated;
