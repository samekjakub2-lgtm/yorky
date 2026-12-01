-- =============================================================================
-- Yorky – swipovanie profilov („Karty“, stránka /swipe)
--
-- 1. public.profile_passes: „preskočiť“ profil na 30 dní. Zápis iba cez RPC record_swipe,
--    klient číta a maže iba vlastné. Expirované passy denne maže pg_cron.
-- 2. get_swipe_deck: dávka kariet s rovnakými podmienkami ako Okolie (nearby_profiles –
--    do 100 km, bez inkognita, banov a blokov oboma smermi, rovnaké filtre a radenie
--    podľa pásma vzdialenosti a aktivity) a navyše bez lajknutých, matchov a aktívnych passov.
--    Ľudia, ktorí ma lajkli, sa zámerne nezvýhodňujú (prezradilo by to prémiovú funkciu).
-- 3. record_swipe (like = existujúci like_profile, pass = upsert), rewind_last_swipe
--    (iba Prémium, server overuje private.has_premium), reset_passes.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security + politiky select/delete vlastných;
--       insert/update zámerne bez politiky a grantu (zápis iba RPC record_swipe)
--   [x] väzba na profiles cez on delete cascade (oba smery – zmazanie účtu zmaže passy)
--   [x] blokovanie oboma smermi (bloky + bany ako v nearby_profiles, private.is_blocked_with)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou ani časom aktivity v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/28_swipe.test.sql
--   [x] spätne kompatibilné: iba nové objekty, existujúce funkcie sa nemenia
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabuľka profile_passes
-- -----------------------------------------------------------------------------

create table public.profile_passes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  passed_user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  primary key (user_id, passed_user_id),
  constraint profile_passes_not_self check (user_id <> passed_user_id),
  constraint profile_passes_expiry check (expires_at > created_at)
);

create index profile_passes_recent_idx on public.profile_passes (user_id, created_at desc);
create index profile_passes_target_idx on public.profile_passes (passed_user_id);
create index profile_passes_expiry_idx on public.profile_passes (expires_at);

alter table public.profile_passes enable row level security;

comment on table public.profile_passes is
  'Preskočené profily (swipe vľavo) na 30 dní. Zápis iba RPC record_swipe, mazanie '
  'vlastník, reset_passes, rewind_last_swipe, kaskáda a denné čistenie expirovaných.';

create policy "profile_passes: select own" on public.profile_passes
  for select to authenticated
  using (user_id = (select auth.uid()));
-- insert: zámerne bez politiky a grantu – iba RPC record_swipe (kontrola cieľa, expirácia).
-- update: zámerne bez politiky a grantu – obnovu expirácie robí iba record_swipe.
create policy "profile_passes: delete own" on public.profile_passes
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.profile_passes from anon, authenticated;
grant select, delete on public.profile_passes to authenticated;
grant select, insert, update, delete on public.profile_passes to service_role;

-- -----------------------------------------------------------------------------
-- 2. Spoločné pomocné funkcie
-- -----------------------------------------------------------------------------

-- Rovnaká validácia filtrov ako v nearby_profiles.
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
         and not p_roles <@ array['top', 'bottom', 'versatile', 'side']::text[])
     or (p_looking_for is not null
         and not p_looking_for <@ array['relationship', 'right_now', 'casual', 'chat', 'friends']::text[])
  then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
end;
$$;
revoke all on function private.assert_discovery_filters(integer, integer, text[], text[])
  from public, anon, authenticated;

-- Karty pre používateľa p_uid. Ak je p_only zadané, vráti iba ten jeden profil (rewind),
-- inak dávku. Volajú ju iba RPC nižšie (kontrola auth.uid() je tam); klient ju volať nemôže.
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

  select l.location into my_location from private.user_locations l where l.user_id = p_uid;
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
    join private.user_locations l on l.user_id = p.id
    where p.id <> p_uid
      and (p_only is null or p.id = p_only)
      and not (p.id = any (excluded))
      and not p.is_incognito
      and extensions.st_dwithin(l.location, my_location, 100000) -- max 100 km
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
  order by c.bucket, c.activity_rank desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 20);
end;
$$;
revoke all on function private.swipe_cards(uuid, integer, uuid[], integer, integer, text[], text[], boolean, boolean, uuid)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. RPC get_swipe_deck
-- -----------------------------------------------------------------------------

create or replace function public.get_swipe_deck(
  p_limit integer default 20,
  p_exclude uuid[] default null,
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
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  roles text[] := nullif(p_roles, '{}'::text[]);
  wants text[] := nullif(p_looking_for, '{}'::text[]);
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.assert_discovery_filters(p_age_min, p_age_max, roles, wants);
  if coalesce(cardinality(p_exclude), 0) > 40 then
    raise exception 'too many excluded' using errcode = '22023';
  end if;

  -- Proti scrapovaniu: max. 12 dávok (240 kariet) za minútu.
  perform private.check_rate_limit('swipe_deck', 12, interval '1 minute');

  return query select * from private.swipe_cards(
    uid, p_limit, p_exclude, p_age_min, p_age_max, roles, wants, p_with_photo, p_online_only
  );
end;
$$;
revoke all on function public.get_swipe_deck(integer, uuid[], integer, integer, text[], text[], boolean, boolean)
  from public, anon;
grant execute on function public.get_swipe_deck(integer, uuid[], integer, integer, text[], text[], boolean, boolean)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 4. RPC record_swipe
-- -----------------------------------------------------------------------------

create or replace function public.record_swipe(p_target uuid, p_direction text)
returns table (is_match boolean, match_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  new_match uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_target is null or p_target = uid or p_direction is null
     or p_direction not in ('like', 'pass') then
    raise exception 'invalid swipe' using errcode = '22023';
  end if;

  if p_direction = 'like' then
    -- Rovnaká logika ako bežný like (blok, inkognito, rate limit, match, push).
    new_match := public.like_profile(p_target);
    delete from public.profile_passes pp where pp.user_id = uid and pp.passed_user_id = p_target;
    return query select new_match is not null, new_match;
    return;
  end if;

  if private.is_blocked_with(p_target) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_target) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.check_rate_limit('swipe_pass', 600, interval '1 hour');

  insert into public.profile_passes as pp (user_id, passed_user_id, created_at, expires_at)
  values (uid, p_target, now(), now() + interval '30 days')
  on conflict (user_id, passed_user_id) do update
    set created_at = excluded.created_at, expires_at = excluded.expires_at;

  return query select false, null::uuid;
end;
$$;
revoke all on function public.record_swipe(uuid, text) from public, anon;
grant execute on function public.record_swipe(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. RPC rewind_last_swipe (Prémium)
-- -----------------------------------------------------------------------------

-- Vráti posledný pass z posledných 24 h späť do balíčka. Prémium overuje server
-- (private.has_premium = Stripe alebo ručné od admina); Free dostane P0402.
-- Ak profil medzičasom nie je viditeľný (blok, ban, inkognito), pass sa zmaže,
-- ale karta sa nevráti (prázdny výsledok).
create or replace function public.rewind_last_swipe()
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
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  target uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not private.has_premium(uid) then
    raise exception 'premium required' using errcode = 'P0402';
  end if;

  perform private.check_rate_limit('swipe_rewind', 60, interval '1 hour');

  delete from public.profile_passes pp
   where (pp.user_id, pp.passed_user_id) = (
     select p2.user_id, p2.passed_user_id from public.profile_passes p2
      where p2.user_id = uid and p2.created_at > now() - interval '24 hours'
      order by p2.created_at desc
      limit 1
   )
  returning pp.passed_user_id into target;

  if target is null then
    raise exception 'nothing to rewind' using errcode = 'P0002';
  end if;

  return query select * from private.swipe_cards(
    uid, 1, null, null, null, null, null, false, false, target
  );
end;
$$;
revoke all on function public.rewind_last_swipe() from public, anon;
grant execute on function public.rewind_last_swipe() to authenticated;

-- -----------------------------------------------------------------------------
-- 6. RPC reset_passes
-- -----------------------------------------------------------------------------

-- Zmaže všetky vlastné passy (prázdny balíček → „Zobraziť preskočené profily znova“).
create or replace function public.reset_passes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  removed integer;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('swipe_reset', 10, interval '1 hour');
  delete from public.profile_passes pp where pp.user_id = uid;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function public.reset_passes() from public, anon;
grant execute on function public.reset_passes() to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Denné čistenie expirovaných passov
-- -----------------------------------------------------------------------------

create or replace function private.purge_expired_passes()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.profile_passes pp where pp.expires_at < now();
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function private.purge_expired_passes() from public, anon, authenticated;

-- Denne o 3:27 UTC. pg_cron je v Supabase k dispozícii; v lokálnych testoch nie je – preskočí sa.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule('yorky-passes-purge', '27 3 * * *', 'select private.purge_expired_passes();')
    $sql$;
  end if;
end;
$do$;
