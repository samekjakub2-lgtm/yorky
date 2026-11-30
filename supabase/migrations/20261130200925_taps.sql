-- =============================================================================
-- Yorky – žmurknutia (taps)
--
-- Tap = krátke „žmurknutie“ (wave / fire / eyes). Vzniká iba cez RPC send_tap; rovnakému
-- človeku najviac 1× za 24 h – vynucuje to priamo databáza (exclusion constraint), takže
-- limit neobídu ani súbežné požiadavky. Blokovanie a ban oboma smermi. Príjemcovi príde
-- diskrétne push upozornenie { "type": "tap" } bez mena. Zobrazuje sa posledných 30 dní,
-- staršie maže private.purge_engagement_data (ďalšia migrácia).
--
-- Navyše get_profile vracia aktívny status a can_tap.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security + politika select; insert/update/delete
--       zámerne bez politiky a bez grantu (zápis iba RPC, mazanie kaskáda a čistenie)
--   [x] väzba na profiles cez on delete cascade (zmazanie účtu zmaže tapy oboch smerov)
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/22_taps.test.sql
--   [x] spätne kompatibilné: get_profile má rovnaký argument, nové stĺpce navyše
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- Časové okno [ts, ts + h hodín). Pripočítanie hodín nezávisí od časového pásma, preto
-- je funkcia naozaj immutable (vstavaný operátor timestamptz + interval je iba stable).
create or replace function private.hours_window(ts timestamptz, h integer)
returns tstzrange
language sql
immutable
parallel safe
set search_path = ''
as $$
  select tstzrange(ts, ts + make_interval(hours => h), '[)');
$$;
revoke all on function private.hours_window(timestamptz, integer) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 1. Tabuľka
-- -----------------------------------------------------------------------------

create type public.tap_type as enum ('wave', 'fire', 'eyes');

create table public.taps (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  tap_type public.tap_type not null,
  created_at timestamptz not null default now(),
  constraint taps_not_self check (sender_id <> receiver_id),
  -- Rovnakému človeku najviac 1× za 24 h (aj iným typom).
  constraint taps_once_per_day exclude using gist (
    sender_id with =,
    receiver_id with =,
    private.hours_window(created_at, 24) with &&
  )
);

create index taps_receiver_created_idx on public.taps (receiver_id, created_at desc);
create index taps_created_idx on public.taps (created_at);

alter table public.taps enable row level security;

comment on table public.taps is
  'Žmurknutia. Zápis iba RPC send_tap (1× za 24 h tomu istému), zobrazujú sa 30 dní, '
  'staršie maže private.purge_engagement_data. Mená a fotky iných iba cez RPC list_taps.';

-- Klient číta iba vlastné tapy (odoslané aj prijaté) bez blokovaných a max. 30 dní.
-- Vracia iba ID a typ – meno a fotku druhej strany dá iba RPC.
create policy "taps: select own" on public.taps
  for select to authenticated
  using (
    (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()))
    and created_at > now() - interval '30 days'
    and not private.is_blocked_with(
      case when sender_id = (select auth.uid()) then receiver_id else sender_id end)
  );
-- insert: zámerne bez politiky a grantu – iba RPC send_tap (blok, inkognito, limity).
-- update: zámerne bez politiky a grantu – tap sa nemení.
-- delete: zámerne bez politiky a grantu – maže kaskáda pri zmazaní účtu a 30-dňové čistenie.

revoke all on public.taps from anon, authenticated;
grant select on public.taps to authenticated;
grant select, insert, update, delete on public.taps to service_role;

-- -----------------------------------------------------------------------------
-- 2. Odoslanie žmurknutia
-- -----------------------------------------------------------------------------

create or replace function public.send_tap(p_user_id uuid, p_type public.tap_type)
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
  if p_user_id is null or p_type is null or p_user_id = uid then
    raise exception 'invalid tap' using errcode = '22023';
  end if;
  -- Blok oboma smermi + ban ktorejkoľvek strany.
  if private.is_blocked_with(p_user_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Rovnako ako like_profile: profil v inkognite iba ak ten človek oslovil mňa.
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id
      and (
        not p.is_incognito
        or exists (select 1 from public.likes l where l.liker_id = p_user_id and l.likee_id = uid)
        or exists (select 1 from public.taps t where t.sender_id = p_user_id and t.receiver_id = uid)
      )
  ) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.check_rate_limit('tap', 60, interval '1 hour');

  begin
    insert into public.taps (sender_id, receiver_id, tap_type) values (uid, p_user_id, p_type);
  exception when exclusion_violation then
    raise exception 'tap cooldown' using errcode = 'P0409';
  end;
end;
$$;

revoke all on function public.send_tap(uuid, public.tap_type) from public, anon;
grant execute on function public.send_tap(uuid, public.tap_type) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Prijaté žmurknutia (posledné od každého za 30 dní)
-- -----------------------------------------------------------------------------

create or replace function public.list_taps()
returns table (
  tap_id uuid,
  user_id uuid,
  display_name text,
  age integer,
  primary_photo_path text,
  tap_type public.tap_type,
  created_at timestamptz,
  can_tap_back boolean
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

  return query
  select * from (
    select distinct on (t.sender_id)
      t.id,
      p.id,
      p.display_name,
      extract(year from age(p.birth_date))::integer,
      (select ph.storage_path from public.profile_photos ph
        where ph.user_id = p.id order by ph.position limit 1),
      t.tap_type,
      t.created_at as tapped_at,
      not exists (
        select 1 from public.taps mine
        where mine.sender_id = uid and mine.receiver_id = p.id
          and mine.created_at > now() - interval '24 hours'
      )
    from public.taps t
    join public.profiles p on p.id = t.sender_id
    where t.receiver_id = uid
      and t.created_at > now() - interval '30 days'
      and not private.is_blocked_with(t.sender_id)
    order by t.sender_id, t.created_at desc
  ) latest
  order by latest.tapped_at desc
  limit 200;
end;
$$;

revoke all on function public.list_taps() from public, anon;
grant execute on function public.list_taps() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Push upozornenie { "type": "tap" } – bez mena a obsahu
-- -----------------------------------------------------------------------------

alter table private.push_outbox drop constraint push_outbox_type_check;
alter table private.push_outbox add constraint push_outbox_type_check
  check (type in ('message', 'like', 'match', 'tap'));

create or replace function private.push_on_tap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_blocked_between(new.sender_id, new.receiver_id) then
    perform private.enqueue_push(new.receiver_id, 'tap');
  end if;
  return null;
end;
$$;
revoke all on function private.push_on_tap() from public, anon, authenticated;

create trigger taps_push after insert on public.taps
  for each row execute function private.push_on_tap();

-- -----------------------------------------------------------------------------
-- 5. Detail profilu: aktívny status a či mu môžem žmurknúť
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
  penis_length_cm smallint,
  status_preset text,
  status_text text,
  can_tap boolean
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
    p.penis_length_cm,
    case when p.status_expires_at > now() then p.status_preset end,
    case when p.status_expires_at > now() then p.status_text end,
    p.id <> uid and not exists (
      select 1 from public.taps t
      where t.sender_id = uid and t.receiver_id = p.id
        and t.created_at > now() - interval '24 hours'
    )
  from public.profiles p
  left join private.user_locations theirs on theirs.user_id = p.id
  left join private.user_locations mine on mine.user_id = uid
  where p.id = p_user_id
    and (p.id = uid or not p.is_incognito);
end;
$$;

revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;
