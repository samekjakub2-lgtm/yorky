-- =============================================================================
-- Yorky – profilové atribúty, online stav a filtre v Okolí
--
-- 1. profiles: nepovinné role / orientation / looking_for + prepínač hide_online.
-- 2. public.touch_activity(): šetrný zápis last_active_at (najviac raz za 4 min).
-- 3. discover_nearby / nearby_profiles: serverové filtre (vek, rola, čo hľadá,
--    s fotkou, online) a namiesto presného času aktivity iba is_online (áno/nie).
-- 4. get_profile: nové atribúty + is_online.
--
-- Hodnoty sú text + check (nie enum) – check sa dá v ďalšej migrácii ľahko zmeniť.
-- Žiadna nová tabuľka; RLS politiky profiles platia aj pre nové stĺpce.
-- Spätne kompatibilné: bežiaca appka volá discover_nearby(p_limit) a stĺpec
-- last_active_at z RPC nepoužíva.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Nové stĺpce profilu
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column role text
    constraint profiles_role_check check (role in ('top', 'bottom', 'versatile', 'side')),
  add column orientation text
    constraint profiles_orientation_check check (orientation in ('gay', 'bi', 'curious')),
  add column looking_for text[] not null default '{}'
    constraint profiles_looking_for_check check (
      looking_for <@ array['relationship', 'right_now', 'casual', 'chat', 'friends']::text[]
      and cardinality(looking_for) <= 5
    ),
  add column hide_online boolean not null default false;

comment on column public.profiles.role is 'Pozícia; null = Neuvádzam.';
comment on column public.profiles.orientation is 'Orientácia; null = Neuvádzam.';
comment on column public.profiles.looking_for is 'Čo hľadám (multi-select); prázdne = nič.';
comment on column public.profiles.hide_online is 'Ostatní nevidia môj online stav.';

-- Tabuľkový UPDATE je odobratý (20261130000001), pridávame iba stĺpcové právo.
grant update (role, orientation, looking_for, hide_online) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Online stav
-- -----------------------------------------------------------------------------

-- Jediné miesto, kde sa rozhoduje „online“ (aktivita za posledných 10 minút).
-- Inkognito a skrytý online stav = nikdy online.
create or replace function private.is_online(
  p_last_active timestamptz,
  p_incognito boolean,
  p_hide_online boolean
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not p_incognito
    and not p_hide_online
    and p_last_active > now() - interval '10 minutes';
$$;
revoke all on function private.is_online(timestamptz, boolean, boolean)
  from public, anon, authenticated;

-- Zapíše moju aktivitu. Ak bol zápis pred menej ako 4 min, UPDATE nenájde riadok
-- a nič nezapíše – klient môže volať častejšie bez záťaže DB.
create or replace function public.touch_activity()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  update public.profiles
     set last_active_at = now()
   where id = uid
     and last_active_at < now() - interval '4 minutes';
end;
$$;
revoke all on function public.touch_activity() from public, anon;
grant execute on function public.touch_activity() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Okolie s filtrami (mení sa návratový typ → drop + create)
-- -----------------------------------------------------------------------------

drop function public.discover_nearby(integer, integer);
drop function public.nearby_profiles(integer, integer);

-- Ľudia v okolí. Vracia iba pásmo vzdialenosti (nikdy súradnice ani presné metre)
-- a iba is_online (nikdy čas aktivity). Filtre sa vyhodnocujú tu, na serveri.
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
  looking_for text[]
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

  if (p_age_min is not null and p_age_min not between 18 and 99)
     or (p_age_max is not null and p_age_max not between 18 and 99)
     or (p_age_min is not null and p_age_max is not null and p_age_min > p_age_max)
     or (roles is not null
         and not roles <@ array['top', 'bottom', 'versatile', 'side']::text[])
     or (wants is not null
         and not wants <@ array['relationship', 'right_now', 'casual', 'chat', 'friends']::text[])
  then
    raise exception 'invalid filter' using errcode = '22023';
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
      p.looking_for
    from public.profiles p
    join private.user_locations l on l.user_id = p.id
    where p.id <> uid
      and not p.is_incognito
      and extensions.st_dwithin(l.location, my_location, 100000) -- max 100 km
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
    c.looking_for
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online)
  order by c.bucket, c.activity_rank desc, c.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

-- nearby_profiles je STABLE, preto rate limit kontroluje samostatný wrapper.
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
  looking_for text[]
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

-- -----------------------------------------------------------------------------
-- 4. Detail profilu s atribútmi a online stavom
-- -----------------------------------------------------------------------------

drop function public.get_profile(uuid);

-- Detail cudzieho profilu. Prázdny výsledok, ak je blokovaný alebo neexistuje.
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
  looking_for text[]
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
    p.looking_for
  from public.profiles p
  left join private.user_locations theirs on theirs.user_id = p.id
  left join private.user_locations mine on mine.user_id = uid
  where p.id = p_user_id
    and (p.id = uid or not p.is_incognito);
end;
$$;

revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;
