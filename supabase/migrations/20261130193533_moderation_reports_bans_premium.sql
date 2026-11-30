-- =============================================================================
-- Yorky – stavy nahlásení, bany, zakázané e-maily a ručné prémium
--
-- 1. public.reports: stav (open → in_review → resolved / dismissed) a poznámka moderátora.
--    Nahlasujúci číta iba svoje nahlásenia a iba „bezpečné“ stĺpce (nie admin_note, resolved_by).
-- 2. private.user_bans: ban v dedikovanej tabuľke (nie v profile, ktorý si používateľ upravuje).
--    Ban je zapojený do private.is_blocked_with / is_blocked_between, takže zabanovaný
--    okamžite zmizne v Okolí, lajkoch, matchoch, chate, fotkách aj push upozorneniach
--    a sám nemôže písať, lajkovať ani začať konverzáciu.
-- 3. private.banned_email_hashes: iba HMAC-SHA-256 normalizovaného e-mailu (kľúč v Supabase
--    Vault, nie v repe). Trigger na auth.users nepustí registráciu ani zmenu na taký e-mail.
-- 4. private.premium_grants: ručné prémium od admina – oddelené od Stripe (entitlements),
--    aby si ich webhook a admin nikdy neprepísali. has_premium = Stripe ALEBO ručné.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nové tabuľky: enable row level security; politiky zámerne žiadne (klienti bez GRANT)
--   [x] väzba na auth.users cez on delete cascade (user_bans, premium_grants); hashe bez väzby
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other) – rozšírené o ban
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP testy 18_bans, 19_banned_emails, 20_reports_moderation
--   [x] spätne kompatibilné: nové stĺpce s defaultom, rovnaké signatúry funkcií
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Stavy nahlásení
-- -----------------------------------------------------------------------------

create type public.report_status as enum ('open', 'in_review', 'resolved', 'dismissed');

alter table public.reports
  add column status public.report_status not null default 'open',
  add column resolved_by uuid references auth.users (id) on delete set null,
  add column resolved_at timestamptz,
  add column admin_note text check (char_length(admin_note) <= 500);

create index reports_queue_idx on public.reports (status, created_at);
create index reports_reported_idx on public.reports (reported_id);

-- Nahlasujúci: číta iba bezpečné stĺpce a vkladá iba obsah nahlásenia (nie stav ani poznámku).
revoke select, insert, update, delete on public.reports from authenticated;
grant select (id, reporter_id, reported_id, reason, details, created_at, status)
  on public.reports to authenticated;
grant insert (reporter_id, reported_id, reason, details) on public.reports to authenticated;
-- update/delete: žiadny grant ani politika – stav mení iba admin RPC.

-- -----------------------------------------------------------------------------
-- 2. Bany
-- -----------------------------------------------------------------------------

create table private.user_bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  banned_at timestamptz not null default now(),
  reason text not null check (char_length(reason) between 3 and 500),
  banned_by uuid -- bez FK: ban platí, aj keď admin účet zmizne
);
alter table private.user_bans enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Zápis iba cez admin RPC.
revoke all on private.user_bans from public, anon, authenticated;
grant select on private.user_bans to service_role;

create or replace function private.is_banned(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.user_bans b where b.user_id = uid);
$$;
revoke all on function private.is_banned(uuid) from public, anon, authenticated;

-- Pre RLS politiky: iba o volajúcom (nedá sa ním zisťovať ban iných).
create or replace function private.am_i_banned()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_banned(auth.uid());
$$;
revoke all on function private.am_i_banned() from public, anon;
grant execute on function private.am_i_banned() to authenticated;

-- Stav vlastného účtu pre aplikáciu (obrazovka „Účet je pozastavený“).
create or replace function public.my_account_status()
returns table (is_banned boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_banned(auth.uid()) where auth.uid() is not null;
$$;
revoke all on function public.my_account_status() from public, anon;
grant execute on function public.my_account_status() to authenticated;

-- Blokovanie oboma smermi + ban ktorejkoľvek strany. Používajú ho politiky správ,
-- konverzácií, matchov, lajkov, fotiek a „Píše…“ aj RPC get_profile, like_profile,
-- start_conversation, list_matches, list_incoming_likes, list_conversations.
create or replace function private.is_blocked_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = other)
       or (b.blocker_id = other and b.blocked_id = auth.uid())
  )
  or exists (
    select 1 from private.user_bans ub where ub.user_id in (other, auth.uid())
  );
$$;

-- To isté medzi dvoma konkrétnymi používateľmi (push triggery).
create or replace function private.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks bl
     where (bl.blocker_id = a and bl.blocked_id = b)
        or (bl.blocker_id = b and bl.blocked_id = a)
  )
  or exists (
    select 1 from private.user_bans ub where ub.user_id in (a, b)
  );
$$;

-- Zabanovaný nemení polohu (rovnaké ako v init, navyše kontrola banu).
create or replace function public.update_my_location(lat double precision, lng double precision)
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
  if private.is_banned(uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'invalid coordinates' using errcode = '22023';
  end if;

  perform private.check_rate_limit('update_location', 6, interval '10 minutes');

  insert into private.user_locations (user_id, location, updated_at)
  values (uid, private.snap_to_grid(lat, lng), now())
  on conflict (user_id) do update
    set location = excluded.location, updated_at = excluded.updated_at;

  update public.profiles set last_active_at = now() where id = uid;
end;
$$;

-- Zabanovaný nemôže ďalej nahlasovať (spam nahláseniami).
alter policy reports_insert_own on public.reports
  with check (reporter_id = auth.uid() and not private.am_i_banned());

-- Okolie: rovnaké ako v 20261130155625, navyše skrytie zabanovaných a nič pre zabanovaného.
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
      p.looking_for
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

-- -----------------------------------------------------------------------------
-- 3. Zakázané e-maily (iba HMAC-SHA-256, žiadny čitateľný e-mail)
-- -----------------------------------------------------------------------------

create table private.banned_email_hashes (
  email_hash bytea primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 years'
);
alter table private.banned_email_hashes enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Zápis iba cez admin RPC.
revoke all on private.banned_email_hashes from public, anon, authenticated;

comment on table private.banned_email_hashes is
  'HMAC-SHA-256 normalizovaných e-mailov zabanovaných účtov (kľúč ban_email_pepper vo Vault). Bez väzby na účet, 5 rokov.';

-- Tajný kľúč (pepper) vznikne priamo v databáze, v repe nie je.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'ban_email_pepper') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'ban_email_pepper',
      'Kľúč pre HMAC zakázaných e-mailov (private.banned_email_hashes). Pri zmene prestanú platiť uložené hashe.'
    );
  end if;
end
$$;

-- Normalizácia: malé písmená, bez medzier, bez „+tag“, pri Gmaile aj bez bodiek.
create or replace function private.normalize_email(p_email text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  e text := lower(btrim(coalesce(p_email, '')));
  local_part text;
  domain text;
begin
  if position('@' in e) = 0 then
    return nullif(e, '');
  end if;
  local_part := split_part(e, '@', 1);
  domain := split_part(e, '@', 2);
  local_part := split_part(local_part, '+', 1);
  if domain in ('gmail.com', 'googlemail.com') then
    local_part := replace(local_part, '.', '');
    domain := 'gmail.com';
  end if;
  return local_part || '@' || domain;
end;
$$;
revoke all on function private.normalize_email(text) from public, anon, authenticated;

create or replace function private.email_hash(p_email text)
returns bytea
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pepper text;
  normalized text := private.normalize_email(p_email);
begin
  if normalized is null then
    return null;
  end if;
  select s.decrypted_secret into pepper
    from vault.decrypted_secrets s where s.name = 'ban_email_pepper';
  if pepper is null then
    raise exception 'ban_email_pepper missing' using errcode = 'P0001';
  end if;
  return extensions.hmac(convert_to(normalized, 'UTF8'), convert_to(pepper, 'UTF8'), 'sha256');
end;
$$;
revoke all on function private.email_hash(text) from public, anon, authenticated;

-- Registrácia (aj zmena e-mailu) na zakázaný e-mail zlyhá. Beží v databáze, lebo
-- registrácia ide z prehliadača priamo do Supabase Auth.
create or replace function private.reject_banned_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null
     and (tg_op = 'INSERT' or new.email is distinct from old.email)
     and exists (select 1 from private.banned_email_hashes limit 1)
     and exists (
       select 1 from private.banned_email_hashes h
        where h.email_hash = private.email_hash(new.email)
          and h.expires_at > now()
     )
  then
    raise exception 'registration not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.reject_banned_email() from public, anon, authenticated;

create trigger reject_banned_email
  before insert or update of email on auth.users
  for each row execute function private.reject_banned_email();

-- -----------------------------------------------------------------------------
-- 4. Ručné prémium (podpora, testovanie) – oddelené od Stripe
-- -----------------------------------------------------------------------------

create table private.premium_grants (
  user_id uuid primary key references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  granted_by uuid,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table private.premium_grants enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Zápis iba cez admin RPC.
revoke all on private.premium_grants from public, anon, authenticated;
grant select on private.premium_grants to service_role;

-- Zdroj pravdy: Stripe (entitlements) ALEBO aktívne ručné udelenie.
create or replace function private.has_premium(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select e.is_premium and (e.expires_at is null or e.expires_at > now())
    from public.entitlements e where e.user_id = uid
  ), false)
  or exists (
    select 1 from private.premium_grants g where g.user_id = uid and g.expires_at > now()
  );
$$;

-- -----------------------------------------------------------------------------
-- 5. Mazanie po uplynutí lehôt (audit 3 roky, hashe e-mailov 5 rokov).
--    Zatiaľ ručne: select private.purge_expired_moderation_data();
-- -----------------------------------------------------------------------------

create or replace function private.purge_expired_moderation_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.banned_email_hashes where expires_at <= now();
  perform set_config('yorky.audit_purge', 'on', true);
  delete from private.admin_audit_logs where created_at < now() - interval '3 years';
  perform set_config('yorky.audit_purge', 'off', true);
end;
$$;
revoke all on function private.purge_expired_moderation_data() from public, anon, authenticated;
