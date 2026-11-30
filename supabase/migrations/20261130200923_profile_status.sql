-- =============================================================================
-- Yorky – dočasný status „Práve teraz“
--
-- Používateľ si nastaví krátky status (predvoľba alebo vlastný text do 60 znakov) na 2 alebo
-- 4 hodiny. Zapisuje iba RPC set_my_status / clear_my_status – čas vypršania určuje server.
-- Ostatní vidia status iba cez discover_nearby (a get_profile, viď migráciu taps), a to iba
-- kým nevypršal; čas vypršania ostatným nevraciame.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna (nové stĺpce v profiles, bez grantu na update)
--   [x] väzba na profiles / auth.users cez on delete cascade (stĺpce profilu)
--   [x] blokovanie oboma smermi – discover_nearby ho už rieši; zabanovaný status nenastaví
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/21_profile_status.test.sql
--   [x] spätne kompatibilné: nové stĺpce s null, discover_nearby má rovnaké argumenty
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Stĺpce statusu
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column status_preset text
    constraint profiles_status_preset_valid
      check (status_preset in ('free_place', 'drinks', 'chat', 'gym', 'walk', 'coffee')),
  add column status_text text
    constraint profiles_status_text_valid
      check (char_length(status_text) between 1 and 60 and status_text !~ '[[:cntrl:]]'),
  add column status_expires_at timestamptz,
  add constraint profiles_status_shape check (
    (status_expires_at is null and status_preset is null and status_text is null)
    or (status_expires_at is not null and ((status_preset is null) <> (status_text is null)))
  );

comment on column public.profiles.status_preset is
  'Predvoľba statusu „Práve teraz“ (kľúč, text je v prekladoch). Zapisuje iba set_my_status.';
comment on column public.profiles.status_text is
  'Vlastný text statusu „Práve teraz“ (max. 60 znakov). Zapisuje iba set_my_status.';
comment on column public.profiles.status_expires_at is
  'Kedy status vyprší (2 alebo 4 h od nastavenia). Ostatným sa nikdy nevracia.';

-- Klient má na profiles tabuľkový INSERT – pri vzniku profilu si status nastaviť nesmie
-- (obišiel by limit 2/4 h). UPDATE týchto stĺpcov klient nemá (stĺpcové granty).
create or replace function private.profiles_no_status_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status_preset := null;
  new.status_text := null;
  new.status_expires_at := null;
  return new;
end;
$$;
revoke all on function private.profiles_no_status_on_insert() from public, anon, authenticated;

create trigger profiles_no_status_on_insert before insert on public.profiles
  for each row execute function private.profiles_no_status_on_insert();

-- -----------------------------------------------------------------------------
-- 2. RPC na nastavenie a zrušenie statusu
-- -----------------------------------------------------------------------------

-- Presne jedno z p_preset / p_text. Vráti čas vypršania (iba vlastníkovi).
create or replace function public.set_my_status(
  p_preset text default null,
  p_text text default null,
  p_hours integer default 2
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
  expires timestamptz;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if private.is_banned(uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (p_preset is null) = (clean is null)
     or (p_preset is not null
         and p_preset not in ('free_place', 'drinks', 'chat', 'gym', 'walk', 'coffee'))
     or (clean is not null and (char_length(clean) > 60 or clean ~ '[[:cntrl:]]'))
     or p_hours is null or p_hours not in (2, 4)
  then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  perform private.check_rate_limit('status', 20, interval '1 hour');

  update public.profiles p
     set status_preset = p_preset,
         status_text = clean,
         status_expires_at = now() + make_interval(hours => p_hours)
   where p.id = uid
  returning p.status_expires_at into expires;

  if expires is null then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;
  return expires;
end;
$$;

create or replace function public.clear_my_status()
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
  update public.profiles p
     set status_preset = null, status_text = null, status_expires_at = null
   where p.id = uid and p.status_expires_at is not null;
end;
$$;

revoke all on function public.set_my_status(text, text, integer) from public, anon;
revoke all on function public.clear_my_status() from public, anon;
grant execute on function public.set_my_status(text, text, integer) to authenticated;
grant execute on function public.clear_my_status() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Okolie so statusom (iba aktívny, bez času vypršania)
-- -----------------------------------------------------------------------------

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
  status_text text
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
      p.status_text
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
    case when c.status_active then c.status_text end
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
  status_text text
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
