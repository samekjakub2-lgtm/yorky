-- =============================================================================
-- Yorky – RPC pre admin a moderačný panel
--
-- Každá funkcia public.admin_* začína private.require_staff(...) (rola + 2. faktor aal2),
-- inak vyhodí 42501 – aj keby niekto obišiel aplikáciu a volal databázu priamo.
-- Každá zmena (a otvorenie detailu, hľadanie) sa zapíše do private.admin_audit_logs
-- v tej istej transakcii. Žiadna funkcia nevracia polohu ani čas aktivity.
-- Kroky mimo databázy (súbor v Storage, ban v Supabase Auth, zmazanie účtu) robí server
-- až po úspešnej RPC.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] väzba na profiles / auth.users: netýka sa
--   [x] blokovanie: admin vidí aj blokovaných/zabanovaných (moderácia), bežní používatelia nič
--   [x] security definer funkcie: kontrola auth.uid() (require_staff) a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/17_admin_rbac.test.sql, 20_reports_moderation.test.sql
--   [x] spätne kompatibilné: iba nové funkcie
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Pomocné funkcie
-- -----------------------------------------------------------------------------

-- Povinný dôvod akcie: 3–500 znakov.
create or replace function private.require_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  r text := btrim(coalesce(p_reason, ''));
begin
  if char_length(r) not between 3 and 500 then
    raise exception 'reason required' using errcode = '22023';
  end if;
  return r;
end;
$$;
revoke all on function private.require_reason(text) from public, anon, authenticated;

-- j•••@g•••.com – moderátor nevidí celý e-mail.
create or replace function private.mask_email(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_email is null or position('@' in p_email) = 0 then null
    else left(split_part(p_email, '@', 1), 1) || '•••@'
      || left(split_part(p_email, '@', 2), 1) || '•••.'
      || regexp_replace(split_part(p_email, '@', 2), '^.*\.', '')
  end;
$$;
revoke all on function private.mask_email(text) from public, anon, authenticated;

-- Ban bez auditu (spoločný pre admin_ban_user a admin_begin_wipe). Vráti počet
-- uzavretých nahlásení.
create or replace function private.ban_user(p_user_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_email text;
  closed integer;
begin
  if p_user_id = auth.uid() then
    raise exception 'cannot ban yourself' using errcode = '22023';
  end if;
  if private.staff_role(p_user_id) is not null then
    raise exception 'cannot ban staff' using errcode = '42501';
  end if;
  select u.email into user_email from auth.users u where u.id = p_user_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  insert into private.user_bans (user_id, reason, banned_by)
  values (p_user_id, p_reason, auth.uid())
  on conflict (user_id) do nothing;

  if user_email is not null then
    insert into private.banned_email_hashes (email_hash)
    values (private.email_hash(user_email))
    on conflict (email_hash) do update set expires_at = now() + interval '5 years';
  end if;

  -- Refresh tokeny prestanú platiť – session sa nedá obnoviť.
  delete from auth.sessions s where s.user_id = p_user_id;

  update public.reports r
     set status = 'resolved', resolved_by = auth.uid(), resolved_at = now(),
         admin_note = coalesce(r.admin_note, left('Ban: ' || p_reason, 500))
   where r.reported_id = p_user_id and r.status in ('open', 'in_review');
  get diagnostics closed = row_count;
  return closed;
end;
$$;
revoke all on function private.ban_user(uuid, text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Prehľad
-- -----------------------------------------------------------------------------

create or replace function public.admin_dashboard_stats()
returns table (
  total_users bigint,
  new_24h bigint,
  new_7d bigint,
  active_24h bigint,
  premium_active bigint,
  open_reports bigint,
  open_underage_reports bigint,
  banned_users bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select
    (select count(*) from public.profiles),
    (select count(*) from public.profiles p where p.created_at > now() - interval '24 hours'),
    (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
    (select count(*) from public.profiles p where p.last_active_at > now() - interval '24 hours'),
    (select count(*) from public.profiles p where private.has_premium(p.id)),
    (select count(*) from public.reports r where r.status in ('open', 'in_review')),
    (select count(*) from public.reports r
      where r.status in ('open', 'in_review') and r.reason = 'underage'),
    (select count(*) from private.user_bans);
end;
$$;

-- -----------------------------------------------------------------------------
-- Nahlásenia
-- -----------------------------------------------------------------------------

-- Fronta: „neplnoletá osoba“ vždy hore, potom najstaršie. Vyriešené od najnovších.
create or replace function public.admin_list_reports(
  p_status public.report_status default 'open',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  reason public.report_reason,
  details text,
  status public.report_status,
  created_at timestamptz,
  resolved_at timestamptz,
  admin_note text,
  reporter_id uuid,
  reported_id uuid,
  reported_name text,
  reported_age integer,
  reported_total_reports bigint,
  reported_is_banned boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select
    r.id, r.reason, r.details, r.status, r.created_at, r.resolved_at, r.admin_note,
    r.reporter_id, r.reported_id,
    p.display_name,
    extract(year from age(p.birth_date))::integer,
    (select count(*) from public.reports r2 where r2.reported_id = r.reported_id),
    private.is_banned(r.reported_id)
  from public.reports r
  join public.profiles p on p.id = r.reported_id
  where r.status = p_status
  order by
    case when p_status in ('open', 'in_review') and r.reason = 'underage' then 0 else 1 end,
    case when p_status in ('open', 'in_review') then r.created_at end asc,
    r.resolved_at desc nulls last,
    r.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

-- Detail nahlásenia. Otvorené prepne na „rieši sa“; otvorenie sa zapíše do auditu.
create or replace function public.admin_get_report(p_report_id uuid)
returns table (
  id uuid,
  reason public.report_reason,
  details text,
  status public.report_status,
  created_at timestamptz,
  resolved_at timestamptz,
  admin_note text,
  reporter_id uuid,
  reporter_name text,
  reported_id uuid,
  reported_total_reports bigint,
  resolved_by_name text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');

  update public.reports r set status = 'in_review'
   where r.id = p_report_id and r.status = 'open';

  if not exists (select 1 from public.reports r where r.id = p_report_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.audit('report_open',
    (select r.reported_id from public.reports r where r.id = p_report_id), p_report_id);

  return query
  select
    r.id, r.reason, r.details, r.status, r.created_at, r.resolved_at, r.admin_note,
    r.reporter_id, rp.display_name,
    r.reported_id,
    (select count(*) from public.reports r2 where r2.reported_id = r.reported_id),
    rb.display_name
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  left join public.profiles rb on rb.id = r.resolved_by
  where r.id = p_report_id;
end;
$$;

-- Zmena stavu: rieši sa / vyriešené / zamietnuté. Pri uzavretí je poznámka povinná.
create or replace function public.admin_set_report_status(
  p_report_id uuid,
  p_status public.report_status,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  note text;
  target uuid;
begin
  perform private.require_staff('moderator');
  if p_status = 'open' then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  if p_status in ('resolved', 'dismissed') then
    note := private.require_reason(p_note);
  end if;

  update public.reports r
     set status = p_status,
         admin_note = coalesce(note, r.admin_note),
         resolved_by = case when p_status in ('resolved', 'dismissed') then auth.uid() end,
         resolved_at = case when p_status in ('resolved', 'dismissed') then now() end
   where r.id = p_report_id
  returning r.reported_id into target;
  if target is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.audit('report_' || p_status::text, target, p_report_id, note);
end;
$$;

-- -----------------------------------------------------------------------------
-- Používatelia
-- -----------------------------------------------------------------------------

-- Hľadanie podľa presného UUID, presného e-mailu (normalizovaného) alebo začiatku mena.
-- Max. 20 výsledkov, 120 hľadaní za hodinu. Do auditu ide iba druh hľadania, nie text.
create or replace function public.admin_search_users(p_query text)
returns table (
  id uuid,
  display_name text,
  age integer,
  email_masked text,
  is_banned boolean,
  is_premium boolean,
  created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  q text := btrim(coalesce(p_query, ''));
  kind text;
  found_count integer;
begin
  perform private.require_staff('moderator');
  if char_length(q) not between 2 and 254 then
    raise exception 'invalid query' using errcode = '22023';
  end if;
  perform private.check_rate_limit('admin_search', 120, interval '1 hour');

  kind := case
    when q ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then 'uuid'
    when position('@' in q) > 0 then 'email'
    else 'name'
  end;

  return query
  select u.id, p.display_name, extract(year from age(p.birth_date))::integer,
         private.mask_email(u.email), private.is_banned(u.id), private.has_premium(u.id),
         u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
   where case kind
           when 'uuid' then u.id = q::uuid
           when 'email' then private.normalize_email(u.email) = private.normalize_email(q)
           else p.display_name ilike replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%'
         end
   order by p.display_name nulls last, u.id
   limit 20;

  get diagnostics found_count = row_count;
  perform private.audit('user_search', null, null, null,
    jsonb_build_object('kind', kind, 'results', found_count));
end;
$$;

-- Detail používateľa: profil, stav, prémium, nahlásenia. Celý e-mail iba pre rolu admin.
create or replace function public.admin_get_user(p_user_id uuid)
returns table (
  id uuid,
  display_name text,
  age integer,
  bio text,
  height_cm smallint,
  weight_kg smallint,
  penis_length_cm smallint,
  role text,
  orientation text,
  looking_for text[],
  locale text,
  is_incognito boolean,
  hide_online boolean,
  hide_distance boolean,
  registered_at timestamptz,
  email_masked text,
  email text,
  is_banned boolean,
  banned_at timestamptz,
  ban_reason text,
  premium_source text,
  premium_until timestamptz,
  reports_received bigint,
  reports_open bigint,
  photo_count bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  my_role text;
begin
  my_role := private.require_staff('moderator');
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.audit('user_view', p_user_id);

  return query
  select
    u.id, p.display_name, extract(year from age(p.birth_date))::integer,
    p.bio, p.height_cm, p.weight_kg, p.penis_length_cm, p.role, p.orientation,
    coalesce(p.looking_for, '{}'::text[]), p.locale,
    coalesce(p.is_incognito, false), coalesce(p.hide_online, false), coalesce(p.hide_distance, false),
    u.created_at,
    private.mask_email(u.email),
    case when my_role = 'admin' then u.email::text end,
    b.user_id is not null, b.banned_at, b.reason,
    case
      when exists (select 1 from public.entitlements e where e.user_id = u.id and e.is_premium
                     and (e.expires_at is null or e.expires_at > now())) then 'stripe'
      when g.expires_at > now() then 'manual'
    end,
    case
      when exists (select 1 from public.entitlements e where e.user_id = u.id and e.is_premium
                     and (e.expires_at is null or e.expires_at > now()))
        then (select e.expires_at from public.entitlements e where e.user_id = u.id)
      when g.expires_at > now() then g.expires_at
    end,
    (select count(*) from public.reports r where r.reported_id = u.id),
    (select count(*) from public.reports r
      where r.reported_id = u.id and r.status in ('open', 'in_review')),
    (select count(*) from public.profile_photos ph where ph.user_id = u.id)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join private.user_bans b on b.user_id = u.id
  left join private.premium_grants g on g.user_id = u.id
  where u.id = p_user_id;
end;
$$;

-- Cesty k fotkám používateľa (podpísané URL na 60 s vytvorí server).
create or replace function public.admin_list_user_photos(p_user_id uuid)
returns table (id uuid, storage_path text, "position" smallint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select ph.id, ph.storage_path, ph.position, ph.created_at
    from public.profile_photos ph
   where ph.user_id = p_user_id
   order by ph.position;
end;
$$;

-- -----------------------------------------------------------------------------
-- Moderačné akcie
-- -----------------------------------------------------------------------------

-- Zmaže jednu fotku (riadok). Vráti cestu – súbor v Storage zmaže server.
create or replace function public.admin_delete_photo(
  p_photo_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
  owner uuid;
  path text;
  pos smallint;
begin
  perform private.require_staff('moderator');
  r := private.require_reason(p_reason);

  delete from public.profile_photos ph where ph.id = p_photo_id
  returning ph.user_id, ph.storage_path, ph.position into owner, path, pos;
  if owner is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.audit('photo_delete', owner, p_report_id, r,
    jsonb_build_object('position', pos));
  return path;
end;
$$;

-- Ban: záznam, hash e-mailu, zmazanie session, uzavretie nahlásení. Ban v Supabase Auth
-- (ban_duration) nastaví server cez Admin API.
create or replace function public.admin_ban_user(
  p_user_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
  closed integer;
begin
  perform private.require_staff('moderator');
  r := private.require_reason(p_reason);
  if private.is_banned(p_user_id) then
    raise exception 'already banned' using errcode = '23505';
  end if;
  closed := private.ban_user(p_user_id, r);
  perform private.audit('user_ban', p_user_id, p_report_id, r,
    jsonb_build_object('closed_reports', closed));
end;
$$;

-- Pred úplným zmazaním účtu (Edge Function admin-delete-user): ban (ak ešte nie je)
-- a anonymizovaný záznam do auditu – iba kategórie, počty a vekové pásmo účtu.
create or replace function public.admin_begin_wipe(
  p_user_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
  registered timestamptz;
begin
  perform private.require_staff('admin');
  r := private.require_reason(p_reason);
  select u.created_at into registered from auth.users u where u.id = p_user_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if not private.is_banned(p_user_id) then
    perform private.ban_user(p_user_id, r);
  end if;

  perform private.audit('user_wipe', p_user_id, p_report_id, r, jsonb_build_object(
    'report_reasons', coalesce((
      select jsonb_object_agg(x.reason, x.n)
        from (select rr.reason::text as reason, count(*) as n
                from public.reports rr where rr.reported_id = p_user_id
               group by rr.reason) x
    ), '{}'::jsonb),
    'photo_count', (select count(*) from public.profile_photos ph where ph.user_id = p_user_id),
    'account_age', case
      when registered > now() - interval '7 days' then 'lt_7d'
      when registered > now() - interval '30 days' then 'lt_30d'
      when registered > now() - interval '1 year' then 'lt_1y'
      else 'gte_1y'
    end
  ));
end;
$$;

-- Odbanovanie: zruší ban aj hash e-mailu. Iba admin.
create or replace function public.admin_unban_user(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
  user_email text;
begin
  perform private.require_staff('admin');
  r := private.require_reason(p_reason);
  delete from private.user_bans b where b.user_id = p_user_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  select u.email into user_email from auth.users u where u.id = p_user_id;
  if user_email is not null then
    delete from private.banned_email_hashes h where h.email_hash = private.email_hash(user_email);
  end if;
  perform private.audit('user_unban', p_user_id, null, r);
end;
$$;

-- Ručné prémium do zvoleného dátumu (max. 1 rok). Iba admin.
create or replace function public.admin_grant_premium(
  p_user_id uuid,
  p_until timestamptz,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
begin
  perform private.require_staff('admin');
  r := private.require_reason(p_reason);
  if p_until is null or p_until <= now() or p_until > now() + interval '366 days' then
    raise exception 'invalid date' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  insert into private.premium_grants (user_id, expires_at, granted_by, note)
  values (p_user_id, p_until, auth.uid(), r)
  on conflict (user_id) do update
    set expires_at = excluded.expires_at, granted_by = excluded.granted_by,
        note = excluded.note, created_at = now();
  perform private.audit('premium_grant', p_user_id, null, r,
    jsonb_build_object('until', p_until));
end;
$$;

create or replace function public.admin_revoke_premium(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
begin
  perform private.require_staff('admin');
  r := private.require_reason(p_reason);
  delete from private.premium_grants g where g.user_id = p_user_id;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.audit('premium_revoke', p_user_id, null, r);
end;
$$;

-- -----------------------------------------------------------------------------
-- Audit log
-- -----------------------------------------------------------------------------

create or replace function public.admin_list_audit(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id bigint,
  created_at timestamptz,
  admin_id uuid,
  admin_name text,
  action text,
  target_user_id uuid,
  target_name text,
  report_id uuid,
  reason text,
  metadata jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select l.id, l.created_at, l.admin_id, ap.display_name, l.action,
         l.target_user_id, tp.display_name, l.report_id, l.reason, l.metadata
    from private.admin_audit_logs l
    left join public.profiles ap on ap.id = l.admin_id
    left join public.profiles tp on tp.id = l.target_user_id
   order by l.created_at desc, l.id desc
   limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

-- -----------------------------------------------------------------------------
-- Práva: iba authenticated (a aj tak ich zastaví require_staff), nikdy anon.
-- -----------------------------------------------------------------------------

revoke all on function public.admin_dashboard_stats() from public, anon;
revoke all on function public.admin_list_reports(public.report_status, integer, integer) from public, anon;
revoke all on function public.admin_get_report(uuid) from public, anon;
revoke all on function public.admin_set_report_status(uuid, public.report_status, text) from public, anon;
revoke all on function public.admin_search_users(text) from public, anon;
revoke all on function public.admin_get_user(uuid) from public, anon;
revoke all on function public.admin_list_user_photos(uuid) from public, anon;
revoke all on function public.admin_delete_photo(uuid, text, uuid) from public, anon;
revoke all on function public.admin_ban_user(uuid, text, uuid) from public, anon;
revoke all on function public.admin_begin_wipe(uuid, text, uuid) from public, anon;
revoke all on function public.admin_unban_user(uuid, text) from public, anon;
revoke all on function public.admin_grant_premium(uuid, timestamptz, text) from public, anon;
revoke all on function public.admin_revoke_premium(uuid, text) from public, anon;
revoke all on function public.admin_list_audit(integer, integer) from public, anon;

grant execute on function public.admin_dashboard_stats() to authenticated;
grant execute on function public.admin_list_reports(public.report_status, integer, integer) to authenticated;
grant execute on function public.admin_get_report(uuid) to authenticated;
grant execute on function public.admin_set_report_status(uuid, public.report_status, text) to authenticated;
grant execute on function public.admin_search_users(text) to authenticated;
grant execute on function public.admin_get_user(uuid) to authenticated;
grant execute on function public.admin_list_user_photos(uuid) to authenticated;
grant execute on function public.admin_delete_photo(uuid, text, uuid) to authenticated;
grant execute on function public.admin_ban_user(uuid, text, uuid) to authenticated;
grant execute on function public.admin_begin_wipe(uuid, text, uuid) to authenticated;
grant execute on function public.admin_unban_user(uuid, text) to authenticated;
grant execute on function public.admin_grant_premium(uuid, timestamptz, text) to authenticated;
grant execute on function public.admin_revoke_premium(uuid, text) to authenticated;
grant execute on function public.admin_list_audit(integer, integer) to authenticated;
