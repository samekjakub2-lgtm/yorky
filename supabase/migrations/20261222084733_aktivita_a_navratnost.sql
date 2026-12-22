-- =============================================================================
-- Yorky – aktivita a návratnosť (v3.2)
--
-- 1. Radenie ľudí so skrytou vzdialenosťou: v Okolí, Kartách aj Príbehoch idú na koniec.
--    Doteraz sa radili podľa skutočného pásma, takže sa dalo odhadnúť zo susedov v zozname.
-- 2. discover_farther – „Ďalej od teba (SK/CZ)“, keď je do 100 km menej ako 15 aktívnych ľudí.
-- 3. has_my_location – či mám uloženú polohu (iba áno/nie, iba o mne) pre dokončenie profilu.
-- 4. E-mail pri neprečítanej správe: profiles.email_notifications, stav odosielania, cron
--    yorky-message-email → Edge Function send-message-email (rovnaký vzor ako purge-storage).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nové tabuľky (private.message_email_state, private.message_email_daily): RLS, bez politík
--       a bez práv – iba SECURITY DEFINER funkcie nižšie
--   [x] väzba na profiles cez on delete cascade (message_email_daily nemá osobné údaje)
--   [x] blokovanie oboma smermi + ban: discovery_people, message_email_recipients
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou ani časom aktivity v návratových hodnotách RPC pre klientov
--   [x] pgTAP testy v supabase/tests/45_*.test.sql a 46_*.test.sql
--   [x] spätne kompatibilná: signatúry existujúcich RPC sa nemenia
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. + 2. Okolie a „Ďalej od teba“
-- -----------------------------------------------------------------------------

-- Spoločný výber ľudí pre Okolie (p_far = false: do 100 km) a „Ďalej od teba“ (p_far = true:
-- nad 100 km, v obdĺžniku okolo Slovenska a Česka). Podmienky viditeľnosti a filtre sú iba tu.
-- bucket je pri skrytej vzdialenosti null, takže ju neprezradí hodnota ani radenie.
-- activity_rank a is_active slúžia iba na radenie a počítanie na serveri.
create function private.discovery_people(
  p_uid uuid,
  p_far boolean,
  p_age_min integer,
  p_age_max integer,
  p_roles text[],
  p_looking_for text[],
  p_with_photo boolean,
  p_online_only boolean
)
returns table (
  id uuid,
  display_name text,
  age integer,
  bucket smallint,
  online boolean,
  activity_rank timestamptz,
  is_active boolean,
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
  my_location extensions.geography;
  roles text[] := nullif(p_roles, '{}'::text[]);
  wants text[] := nullif(p_looking_for, '{}'::text[]);
begin
  if p_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  perform private.assert_discovery_filters(p_age_min, p_age_max, roles, wants);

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
      case when p.hide_distance then null
           else private.distance_bucket_km(extensions.st_distance(l.location, my_location)) end as bucket,
      private.is_online(p.last_active_at, p.is_incognito, p.hide_online) as online,
      -- Pri skrytom online stave iba podľa dňa, aby poradie neprezrádzalo presný čas.
      case when p.hide_online then date_trunc('day', p.last_active_at)
           else p.last_active_at end as activity_rank,
      p.last_active_at > now() - interval '30 days' as is_active,
      p.role,
      p.orientation,
      p.looking_for,
      case when p.status_expires_at > now() then p.status_preset end as status_preset,
      case when p.status_expires_at > now() then p.status_text end as status_text,
      p.is_verified,
      left(p.bio, 90) as bio_preview,
      -- Iba áno/nie (profil mladší ako 7 dní), nikdy dátum vzniku.
      p.created_at > now() - interval '7 days' as is_new
    from public.profiles p
    join private.user_locations l on l.user_id = p.id
    where p.id <> p_uid
      and not p.is_incognito
      and case
            when p_far then
              not extensions.st_dwithin(l.location, my_location, 100000)
              and extensions.st_x(l.location::extensions.geometry) between 12.0 and 22.6
              and extensions.st_y(l.location::extensions.geometry) between 47.7 and 51.1
            else extensions.st_dwithin(l.location, my_location, 100000) -- max 100 km
          end
      and not exists (select 1 from private.user_bans ub where ub.user_id = p.id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = p_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = p_uid)
      )
      and (roles is null or p.role = any (roles))
      and (wants is null or p.looking_for && wants)
      and (not coalesce(p_with_photo, false)
           or exists (select 1 from public.profile_photos ph where ph.user_id = p.id))
  )
  select c.*
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online);
end;
$$;
revoke all on function private.discovery_people(uuid, boolean, integer, integer, text[], text[], boolean, boolean)
  from public, anon, authenticated;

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
  is_verified boolean,
  bio_preview text,
  is_new boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return query
  select
    c.id, c.display_name, c.age, c.bucket,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = c.id order by ph.position limit 1),
    c.online, c.role, c.orientation, c.looking_for, c.status_preset, c.status_text,
    c.is_verified, c.bio_preview, c.is_new
  from private.discovery_people(
    auth.uid(), false, p_age_min, p_age_max, p_roles, p_looking_for, p_with_photo, p_online_only
  ) c
  -- Skrytá vzdialenosť (bucket null) až na konci.
  order by c.bucket nulls last, c.activity_rank desc, c.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

-- Ľudia ďalej ako 100 km (SK/CZ) – iba ak je v Okolí s rovnakými filtrami menej ako 15 ľudí
-- aktívnych za posledných 30 dní. Rozhoduje server; počet ani dôvod klientovi nevracia.
create function public.discover_farther(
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
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('discover_farther', 30, interval '1 minute');

  if (select count(*) from private.discovery_people(
        uid, false, p_age_min, p_age_max, p_roles, p_looking_for, p_with_photo, p_online_only
      ) n where n.is_active) >= 15 then
    return;
  end if;

  return query
  select
    c.id, c.display_name, c.age, c.bucket,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = c.id order by ph.position limit 1),
    c.online, c.role, c.orientation, c.looking_for, c.status_preset, c.status_text,
    c.is_verified, c.bio_preview, c.is_new
  from private.discovery_people(
    uid, true, p_age_min, p_age_max, p_roles, p_looking_for, p_with_photo, p_online_only
  ) c
  order by c.bucket nulls last, c.activity_rank desc, c.id
  limit 24;
end;
$$;
revoke all on function public.discover_farther(integer, integer, text[], text[], boolean, boolean)
  from public, anon;
grant execute on function public.discover_farther(integer, integer, text[], text[], boolean, boolean)
  to authenticated;

-- Karty: rovnaké ako doteraz, iba radenie – skrytá vzdialenosť na konci.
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
  order by case when c.hide_distance then null else c.bucket end nulls last, c.activity_rank desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 20), 1), 20);
end;
$$;

-- Príbehy: rovnaké ako doteraz, iba radenie – skrytá vzdialenosť na konci.
create or replace function public.nearby_stories()
returns table (
  story_id uuid,
  user_id uuid,
  display_name text,
  age integer,
  avatar_path text,
  is_verified boolean,
  distance_bucket_km smallint,
  photo_path text,
  caption text,
  seen boolean,
  is_mine boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_location extensions.geography;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('stories', 30, interval '1 minute');

  if private.is_banned(uid) then
    return;
  end if;
  select l.location into my_location from private.user_locations l where l.user_id = uid;

  return query
  with visible as (
    select
      s.id,
      s.user_id,
      s.photo_path,
      s.caption,
      s.created_at,
      s.user_id = uid as mine,
      case when s.user_id = uid then null
           else private.distance_bucket_km(extensions.st_distance(l.location, my_location)) end as bucket,
      p.hide_distance,
      p.display_name,
      extract(year from age(p.birth_date))::integer as age,
      p.is_verified,
      s.user_id = uid
        or exists (select 1 from private.story_views v where v.story_id = s.id and v.viewer_id = uid) as seen
    from public.stories s
    join public.profiles p on p.id = s.user_id
    left join private.user_locations l on l.user_id = s.user_id
    where s.expires_at > now()
      and (
        s.user_id = uid
        or (
          my_location is not null
          and l.location is not null
          and not p.is_incognito
          and extensions.st_dwithin(l.location, my_location, 100000)
          and not exists (select 1 from private.user_bans ub where ub.user_id = s.user_id)
          and not exists (
            select 1 from public.blocks b
             where (b.blocker_id = uid and b.blocked_id = s.user_id)
                or (b.blocker_id = s.user_id and b.blocked_id = uid)
          )
        )
      )
  ),
  ranked as (
    select v.*,
           bool_and(v.seen) over (partition by v.user_id) as all_seen
      from visible v
  )
  select
    r.id,
    r.user_id,
    r.display_name,
    r.age,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = r.user_id order by ph.position limit 1),
    r.is_verified,
    case when r.hide_distance then null else r.bucket end,
    r.photo_path,
    r.caption,
    r.seen,
    r.mine
  from ranked r
  order by r.mine desc, r.all_seen, case when r.hide_distance then null else r.bucket end nulls last, r.user_id, r.created_at
  limit 150;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Dokončenie profilu: mám uloženú polohu?
-- -----------------------------------------------------------------------------

create function public.has_my_location()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return exists (select 1 from private.user_locations l where l.user_id = auth.uid());
end;
$$;
revoke all on function public.has_my_location() from public, anon;
grant execute on function public.has_my_location() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. E-mail pri neprečítanej správe
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column email_notifications boolean not null default true;
comment on column public.profiles.email_notifications is
  'Neutrálny e-mail o neprečítanej správe (bez mena a textu). Vypína vlastník alebo odkaz v e-maile.';
grant update (email_notifications) on public.profiles to authenticated;

-- Hľadanie neprečítaných správ za posledných 24 hodín.
create index messages_unread_created_idx on public.messages (created_at)
  where read_at is null and deleted_at is null;

-- Stav odosielania pre jedného príjemcu. Žiadna adresa ani odkaz na správu.
create table private.message_email_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Vie iba vypnúť tieto e-maily (odkaz v pätičke a hlavička List-Unsubscribe).
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  last_sent_at timestamptz,
  -- Počet e-mailov od posledného otvorenia appky.
  unanswered smallint not null default 0,
  -- Rozpracované odoslanie: rovnaké send_id pri opakovaní = Resend e-mail nezdvojí.
  send_id uuid,
  claimed_until timestamptz
);
alter table private.message_email_state enable row level security;
revoke all on private.message_email_state from public, anon, authenticated, service_role;

-- Denný počet odoslaných e-mailov (UTC deň ako limit Resendu). Bez údajov o používateľoch.
create table private.message_email_daily (
  day date primary key,
  sent integer not null default 0
);
alter table private.message_email_daily enable row level security;
revoke all on private.message_email_daily from public, anon, authenticated, service_role;
-- Žiadne politiky: select/insert/update/delete iba SECURITY DEFINER funkcie nižšie.

-- Koľko e-mailov ešte dnes smie odísť. Strop 60 necháva v limite Resendu (100/deň) miesto
-- pre registračné kódy.
create function private.message_email_budget()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(60 - coalesce(
    (select d.sent from private.message_email_daily d where d.day = (now() at time zone 'utc')::date), 0
  ), 0);
$$;
revoke all on function private.message_email_budget() from public, anon, authenticated;

-- Komu teraz treba poslať e-mail. Aktivitu berieme skutočnú (last_active_at), nie is_online –
-- ten je pri inkognite a skrytom online stave vždy false.
create function private.message_email_recipients()
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct p.id
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
    join public.profiles p
      on p.id = case when c.user_a = m.sender_id then c.user_b else c.user_a end
    join auth.users u on u.id = p.id
    left join private.message_email_state s on s.user_id = p.id
   where m.read_at is null
     and m.deleted_at is null
     and m.created_at <= now() - interval '20 minutes'
     and m.created_at > now() - interval '24 hours'
     and p.email_notifications
     and p.last_active_at < now() - interval '10 minutes'
     and u.email is not null
     and u.email_confirmed_at is not null
     -- Iba kto už potvrdil zásady, ktoré tieto e-maily opisujú (o e-mailoch sa dozvie vopred).
     and exists (
       select 1 from public.user_consents uc
        where uc.user_id = p.id and uc.kind = 'privacy' and uc.version >= '2026-12-22'
     )
     -- Blok oboma smermi aj ban jedného z nich.
     and not private.is_blocked_between(m.sender_id, p.id)
     -- Chat, ktorý si príjemca zmazal.
     and not exists (
       select 1 from public.conversation_user_state cs
        where cs.conversation_id = m.conversation_id
          and cs.user_id = p.id
          and cs.cleared_at >= m.created_at
     )
     and (s.claimed_until is null or s.claimed_until <= now())
     and (
       s.last_sent_at is null
       or (
         -- Na tú istú správu neupozorníme dvakrát.
         m.created_at > s.last_sent_at
         and case
               -- Od posledného e-mailu si appku otvoril: raz za 6 hodín.
               when p.last_active_at > s.last_sent_at then s.last_sent_at <= now() - interval '6 hours'
               -- Neotvoril: raz za 12 hodín a po 3 e-mailoch ticho.
               else s.last_sent_at <= now() - interval '12 hours' and s.unanswered < 3
             end
       )
     );
$$;
revoke all on function private.message_email_recipients() from public, anon, authenticated;

-- Pre send-message-email (iba service_role): vyzdvihne dávku a zamkne ju na 15 minút.
-- Nevracia nič o odosielateľovi, správe ani konverzácii.
create function public.claim_message_emails(p_limit integer default 20)
returns table (user_id uuid, send_id uuid, email text, lang text, unsubscribe_token uuid)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- Dva súbežné behy nesmú vybrať toho istého príjemcu.
  perform pg_advisory_xact_lock(hashtext('yorky-message-email'));

  return query
  with claimed as (
    insert into private.message_email_state as s (user_id, send_id, claimed_until)
    select r.user_id, gen_random_uuid(), now() + interval '15 minutes'
      from private.message_email_recipients() r
     limit least(greatest(coalesce(p_limit, 20), 1), 50, private.message_email_budget())
    on conflict on constraint message_email_state_pkey do update
      set send_id = coalesce(s.send_id, excluded.send_id),
          claimed_until = excluded.claimed_until
    returning s.user_id, s.send_id, s.unsubscribe_token
  )
  select cl.user_id, cl.send_id, u.email::text,
         coalesce(p.preferred_language, p.locale, 'sk'), cl.unsubscribe_token
    from claimed cl
    join public.profiles p on p.id = cl.user_id
    join auth.users u on u.id = cl.user_id;
end;
$$;
revoke all on function public.claim_message_emails(integer) from public, anon, authenticated;
grant execute on function public.claim_message_emails(integer) to service_role;

-- Potvrdí vybavené e-maily. Nepotvrdené sa po uplynutí zámku skúsia znova s rovnakým send_id.
create function public.finish_message_emails(p_send_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  finished integer;
begin
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update private.message_email_state s
     set unanswered = case
           when s.last_sent_at is null or p.last_active_at > s.last_sent_at then 1
           else s.unanswered + 1
         end,
         last_sent_at = now(),
         send_id = null,
         claimed_until = null
    from public.profiles p
   where p.id = s.user_id
     and s.send_id = any (p_send_ids);
  get diagnostics finished = row_count;

  if finished > 0 then
    insert into private.message_email_daily as d (day, sent)
    values ((now() at time zone 'utc')::date, finished)
    on conflict (day) do update set sent = d.sent + excluded.sent;
  end if;
end;
$$;
revoke all on function public.finish_message_emails(uuid[]) from public, anon, authenticated;
grant execute on function public.finish_message_emails(uuid[]) to service_role;

-- Pre email-unsubscribe (iba service_role): vypne e-maily podľa kľúča z e-mailu. Výsledok
-- neprezrádza, či kľúč existuje.
create function public.unsubscribe_message_emails(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.profiles p
     set email_notifications = false
    from private.message_email_state s
   where s.user_id = p.id
     and s.unsubscribe_token = p_token;
end;
$$;
revoke all on function public.unsubscribe_message_emails(uuid) from public, anon, authenticated;
grant execute on function public.unsubscribe_message_emails(uuid) to service_role;

-- Adresa Edge Function (ref projektu nie je tajomstvo).
create function private.message_email_function_url()
returns text
language sql
immutable
set search_path = ''
as $$ select 'https://uywulupiovvzofbcrocj.supabase.co/functions/v1/send-message-email' $$;

-- Cron každých 5 minút: von volá iba vtedy, keď je komu písať. Telo je prázdne.
create function private.message_email_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.message_email_daily d where d.day < (now() at time zone 'utc')::date - 7;
  if to_regnamespace('net') is null
     or private.message_email_budget() = 0
     or not exists (select 1 from private.message_email_recipients()) then
    return;
  end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, '
       || 'headers := ''{"Content-Type": "application/json"}''::jsonb)'
    using private.message_email_function_url();
end;
$$;
revoke all on function private.message_email_tick() from public, anon, authenticated;

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule('yorky-message-email', '*/5 * * * *', 'select private.message_email_tick();')
    $sql$;
  end if;
end;
$do$;

-- -----------------------------------------------------------------------------
-- Export dát (GDPR): doplnený stav e-mailov o neprečítanej správe, inak bez zmeny
-- -----------------------------------------------------------------------------

create or replace function public.export_my_engagement()
returns jsonb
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

  return jsonb_build_object(
    'taps_sent', coalesce((
      select jsonb_agg(jsonb_build_object(
               'type', t.tap_type,
               'created_at', t.created_at,
               'to_display_name', case when private.is_blocked_with(t.receiver_id) then null
                                       else p.display_name end)
             order by t.created_at)
        from public.taps t join public.profiles p on p.id = t.receiver_id
       where t.sender_id = uid), '[]'::jsonb),
    'taps_received', coalesce((
      select jsonb_agg(jsonb_build_object(
               'type', t.tap_type,
               'created_at', t.created_at,
               'from_display_name', case when private.is_blocked_with(t.sender_id) then null
                                         else p.display_name end)
             order by t.created_at)
        from public.taps t join public.profiles p on p.id = t.sender_id
       where t.receiver_id = uid), '[]'::jsonb),
    'profile_views_made', coalesce((
      select jsonb_agg(jsonb_build_object(
               'viewed_at', v.viewed_at,
               'display_name', case when private.is_blocked_with(v.viewed_id) then null
                                    else p.display_name end)
             order by v.viewed_at)
        from private.profile_views v join public.profiles p on p.id = v.viewed_id
       where v.viewer_id = uid), '[]'::jsonb),
    'profile_views_received_count', (
      select count(*) from private.profile_views v where v.viewed_id = uid),
    -- E-maily o neprečítanej správe: kedy odišiel posledný a koľko od otvorenia appky.
    'message_emails', (
      select jsonb_build_object('last_sent_at', s.last_sent_at, 'unanswered', s.unanswered)
        from private.message_email_state s where s.user_id = uid)
  );
end;
$$;
