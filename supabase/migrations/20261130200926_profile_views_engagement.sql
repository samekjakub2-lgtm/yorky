-- =============================================================================
-- Yorky – kto si pozrel tvoj profil, stav prémia, export a čistenie
--
-- 1. private.profile_views: návšteva cudzieho profilu (dedup 6 h cez exclusion constraint).
--    Tabuľka je v schéme private bez akéhokoľvek grantu pre klientov – Free ani Prémium ju
--    nečíta priamo. Zápis iba record_profile_view: ak je volajúci v inkognite, NIČ sa nezapíše.
--    Zoznam návštevníkov (7 dní) iba RPC list_profile_views po overení private.has_premium;
--    profile_views_summary vracia každému iba počet.
-- 2. my_premium_status(): stav prémia o volajúcom (Stripe ALEBO ručné od admina) pre UI.
-- 3. export_my_engagement(): žmurknutia a návštevy do GDPR exportu (iba o volajúcom).
-- 4. private.purge_engagement_data(): tapy > 30 dní, návštevy > 7 dní, vypršané statusy;
--    denne cez pg_cron (ak je rozšírenie k dispozícii) spolu s čistením moderácie.
-- 5. Admin: admin_get_user vracia aktívny status, admin_clear_status ho zmaže (s auditom).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security; politiky zámerne žiadne (klienti bez GRANT)
--   [x] väzba na profiles cez on delete cascade (zmazanie účtu zmaže návštevy oboch smerov)
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/23_profile_views.test.sql
--   [x] spätne kompatibilné: admin_get_user má rovnaký argument, nové stĺpce navyše
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Návštevy profilu
-- -----------------------------------------------------------------------------

create table private.profile_views (
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  constraint profile_views_not_self check (viewer_id <> viewed_id),
  -- Ten istý návštevník najviac 1 záznam za 6 h.
  constraint profile_views_dedup_6h exclude using gist (
    viewer_id with =,
    viewed_id with =,
    private.hours_window(viewed_at, 6) with &&
  )
);

create index profile_views_viewed_idx on private.profile_views (viewed_id, viewed_at desc);
create index profile_views_viewed_at_idx on private.profile_views (viewed_at);

alter table private.profile_views enable row level security;
-- Politiky zámerne žiadne a žiadny grant: klienti (anon, authenticated) tabuľku nečítajú
-- ani nezapisujú. Prístup iba cez SECURITY DEFINER RPC nižšie.
revoke all on private.profile_views from public, anon, authenticated;

comment on table private.profile_views is
  'Návštevy cudzích profilov. Zápis iba record_profile_view (nie v inkognite, dedup 6 h), '
  'zoznam iba list_profile_views s prémiom, uchováva sa 7 dní (purge_engagement_data).';

-- Zaznamená návštevu cudzieho profilu. Nič nevracia a nikdy nehlási chybu podľa stavu
-- druhej strany (nedá sa ním zisťovať, kto existuje alebo kto ma blokuje).
create or replace function public.record_profile_view(p_user_id uuid)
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
  -- KRITICKÉ: inkognito nezanecháva žiadnu stopu – kontrola ešte pred čímkoľvek iným.
  if exists (select 1 from public.profiles p where p.id = uid and p.is_incognito) then
    return;
  end if;
  if p_user_id is null or p_user_id = uid then
    return;
  end if;
  -- Blok oboma smermi alebo ban ktorejkoľvek strany.
  if private.is_blocked_with(p_user_id) then
    return;
  end if;
  -- Cieľ musí existovať a nebyť v inkognite (taký profil sa ani nedá otvoriť).
  if not exists (select 1 from public.profiles p where p.id = p_user_id and not p.is_incognito) then
    return;
  end if;

  -- Tichý limit proti hromadnému „prechádzaniu“ – nad limit sa návšteva nezapíše.
  begin
    perform private.check_rate_limit('profile_view', 300, interval '1 hour');
  exception when sqlstate 'P0429' then
    return;
  end;

  -- Deduplikácia 6 h: exclusion constraint + on conflict do nothing.
  insert into private.profile_views (viewer_id, viewed_id) values (uid, p_user_id)
  on conflict do nothing;
end;
$$;

-- Pre každého: iba počet rôznych návštevníkov za 7 dní. Žiadne ID, mená ani časy.
create or replace function public.profile_views_summary()
returns table (viewer_count integer)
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
  select count(distinct v.viewer_id)::integer
    from private.profile_views v
    join public.profiles p on p.id = v.viewer_id
   where v.viewed_id = uid
     and v.viewed_at > now() - interval '7 days'
     and not p.is_incognito
     and not private.is_blocked_with(v.viewer_id);
end;
$$;

-- Prémium: kto si pozrel môj profil za 7 dní (posledná návšteva od každého).
create or replace function public.list_profile_views()
returns table (
  user_id uuid,
  display_name text,
  age integer,
  primary_photo_path text,
  viewed_at timestamptz,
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
  -- Prémium overuje iba server (Stripe ALEBO ručné od admina).
  if not private.has_premium(uid) then
    raise exception 'premium required' using errcode = '42501';
  end if;

  return query
  select * from (
    select distinct on (v.viewer_id)
      p.id,
      p.display_name,
      extract(year from age(p.birth_date))::integer,
      (select ph.storage_path from public.profile_photos ph
        where ph.user_id = p.id order by ph.position limit 1),
      -- Čas zaokrúhlený na 5 minút.
      to_timestamp(floor(extract(epoch from v.viewed_at) / 300) * 300) as rounded_at,
      not exists (
        select 1 from public.taps t
        where t.sender_id = uid and t.receiver_id = p.id
          and t.created_at > now() - interval '24 hours'
      )
    from private.profile_views v
    join public.profiles p on p.id = v.viewer_id
    where v.viewed_id = uid
      and v.viewed_at > now() - interval '7 days'
      and not p.is_incognito
      and not private.is_blocked_with(v.viewer_id)
    order by v.viewer_id, v.viewed_at desc
  ) latest
  order by latest.rounded_at desc
  limit 200;
end;
$$;

revoke all on function public.record_profile_view(uuid) from public, anon;
revoke all on function public.profile_views_summary() from public, anon;
revoke all on function public.list_profile_views() from public, anon;
grant execute on function public.record_profile_view(uuid) to authenticated;
grant execute on function public.profile_views_summary() to authenticated;
grant execute on function public.list_profile_views() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Stav prémia o volajúcom (UI) – rovnaký zdroj pravdy ako server
-- -----------------------------------------------------------------------------

create or replace function public.my_premium_status()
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
  return private.has_premium(auth.uid());
end;
$$;

revoke all on function public.my_premium_status() from public, anon;
grant execute on function public.my_premium_status() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. GDPR export žmurknutí a návštev (iba o volajúcom)
-- -----------------------------------------------------------------------------

-- Meno druhej strany bez ID (ako pri konverzáciách); pri bloku/bane bez mena.
-- Z návštev môjho profilu iba počet – kto si ma pozrel, je prémiová funkcia a údaj
-- o tretej osobe.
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
      select count(*) from private.profile_views v where v.viewed_id = uid)
  );
end;
$$;

revoke all on function public.export_my_engagement() from public, anon;
grant execute on function public.export_my_engagement() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Čistenie: tapy > 30 dní, návštevy > 7 dní, vypršané statusy
-- -----------------------------------------------------------------------------

create or replace function private.purge_engagement_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.taps t where t.created_at < now() - interval '30 days';
  delete from private.profile_views v where v.viewed_at < now() - interval '7 days';
  update public.profiles p
     set status_preset = null, status_text = null, status_expires_at = null
   where p.status_expires_at <= now();
end;
$$;
revoke all on function private.purge_engagement_data() from public, anon, authenticated;

-- Denne o 3:17 UTC. pg_cron je v Supabase k dispozícii; v lokálnych testoch nie je – preskočí sa.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule(
        'yorky-daily-purge',
        '17 3 * * *',
        'select private.purge_engagement_data(); select private.purge_expired_moderation_data();'
      )
    $sql$;
  end if;
end;
$do$;

-- -----------------------------------------------------------------------------
-- 5. Admin: status v detaile používateľa a jeho zmazanie
-- -----------------------------------------------------------------------------

drop function public.admin_get_user(uuid);

create function public.admin_get_user(p_user_id uuid)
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
  photo_count bigint,
  status_preset text,
  status_text text,
  status_expires_at timestamptz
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
    (select count(*) from public.profile_photos ph where ph.user_id = u.id),
    case when p.status_expires_at > now() then p.status_preset end,
    case when p.status_expires_at > now() then p.status_text end,
    case when p.status_expires_at > now() then p.status_expires_at end
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join private.user_bans b on b.user_id = u.id
  left join private.premium_grants g on g.user_id = u.id
  where u.id = p_user_id;
end;
$$;

create or replace function public.admin_clear_status(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
begin
  perform private.require_staff('moderator');
  r := private.require_reason(p_reason);
  update public.profiles p
     set status_preset = null, status_text = null, status_expires_at = null
   where p.id = p_user_id and p.status_expires_at is not null;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.audit('status_clear', p_user_id, null, r);
end;
$$;

revoke all on function public.admin_get_user(uuid) from public, anon;
revoke all on function public.admin_clear_status(uuid, text) from public, anon;
grant execute on function public.admin_get_user(uuid) to authenticated;
grant execute on function public.admin_clear_status(uuid, text) to authenticated;
