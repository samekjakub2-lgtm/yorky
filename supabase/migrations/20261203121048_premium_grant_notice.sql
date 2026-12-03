-- =============================================================================
-- Yorky – upozornenie na udelené prémium a jeho platnosť
--
-- Admin pri ručnom udelení prémia môže napísať správu pre používateľa (oddelenú od
-- interného dôvodu v audite). Používateľ dostane neutrálny Web Push { type: "premium" }
-- a v appke okno s dátumom konca a správou; v profile vidí, dokedy je prémium aktívne.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna (iba nové stĺpce v private.premium_grants, bez grantov klientom)
--   [x] väzba na profiles / auth.users cez on delete cascade (premium_grants už má)
--   [x] blokovanie oboma smermi: netýka sa (RPC iba o volajúcom)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/31_premium_grant_notice.test.sql
--   [x] spätne kompatibilná: admin_grant_premium má nový parameter s default null,
--       volanie bežiacej appky s tromi pomenovanými parametrami funguje ďalej
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Nové stĺpce
-- -----------------------------------------------------------------------------

alter table private.premium_grants
  add column user_message text check (char_length(user_message) <= 300),
  add column notice_seen_at timestamptz;

comment on column private.premium_grants.note is
  'Interný dôvod udelenia (audit) – používateľ ho nevidí.';
comment on column private.premium_grants.user_message is
  'Správa od admina pre používateľa (zobrazí sa v appke, nikdy v push notifikácii).';
comment on column private.premium_grants.notice_seen_at is
  'Kedy používateľ zavrel upozornenie na udelené prémium (null = ešte ho neuvidel).';

-- { "type": "premium" } – bez dátumu a správy (CLAUDE.md, pravidlo 6).
alter table private.push_outbox drop constraint push_outbox_type_check;
alter table private.push_outbox add constraint push_outbox_type_check
  check (type in ('message', 'like', 'match', 'tap', 'verification', 'premium'));

-- -----------------------------------------------------------------------------
-- 2. admin_grant_premium so správou pre používateľa
-- -----------------------------------------------------------------------------

drop function public.admin_grant_premium(uuid, timestamptz, text);

create function public.admin_grant_premium(
  p_user_id uuid,
  p_until timestamptz,
  p_reason text,
  p_user_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r text;
  msg text := nullif(btrim(p_user_message), '');
begin
  perform private.require_staff('admin');
  r := private.require_reason(p_reason);
  if p_until is null or p_until <= now() or p_until > now() + interval '366 days' then
    raise exception 'invalid date' using errcode = '22023';
  end if;
  if msg is not null and char_length(msg) > 300 then
    raise exception 'message too long' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  -- Každé udelenie / predĺženie = nové upozornenie (notice_seen_at sa vynuluje).
  insert into private.premium_grants (user_id, expires_at, granted_by, note, user_message)
  values (p_user_id, p_until, auth.uid(), r, msg)
  on conflict (user_id) do update
    set expires_at = excluded.expires_at, granted_by = excluded.granted_by,
        note = excluded.note, user_message = excluded.user_message,
        notice_seen_at = null, created_at = now();
  perform private.audit('premium_grant', p_user_id, null, r,
    jsonb_build_object('until', p_until, 'user_message', msg));
  perform private.enqueue_push(p_user_id, 'premium');
end;
$$;

revoke all on function public.admin_grant_premium(uuid, timestamptz, text, text) from public, anon;
grant execute on function public.admin_grant_premium(uuid, timestamptz, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. RPC pre používateľa – iba o volajúcom, nikdy interný dôvod ani granted_by
-- -----------------------------------------------------------------------------

-- source: 'stripe' | 'manual' | null (bez prémia). expires_at null pri Stripe =
-- bez známeho konca. Pri súbehu vyhrá zdroj s neskorším koncom; admin_message a
-- notice_unseen pochádzajú z aktívneho ručného udelenia.
create or replace function public.my_premium_details()
returns table (
  is_premium boolean,
  source text,
  expires_at timestamptz,
  admin_message text,
  notice_unseen boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s_active boolean := false;
  s_until timestamptz;
  g_until timestamptz;
  g_message text;
  g_seen timestamptz;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select true, e.expires_at into s_active, s_until
    from public.entitlements e
   where e.user_id = uid and e.is_premium and (e.expires_at is null or e.expires_at > now());
  s_active := coalesce(s_active, false);

  select g.expires_at, g.user_message, g.notice_seen_at into g_until, g_message, g_seen
    from private.premium_grants g
   where g.user_id = uid and g.expires_at > now();

  if s_active and (s_until is null or g_until is null or s_until >= g_until) then
    -- Súbežné ručné prémium: správu a upozornenie aj tak ukážeme.
    return query select true, 'stripe'::text, s_until, g_message,
      g_until is not null and g_seen is null;
  elsif g_until is not null then
    return query select true, 'manual'::text, g_until, g_message, g_seen is null;
  else
    return query select false, null::text, null::timestamptz, null::text, false;
  end if;
end;
$$;

create or replace function public.mark_premium_notice_seen()
returns void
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
  update private.premium_grants g
     set notice_seen_at = now()
   where g.user_id = uid and g.notice_seen_at is null;
end;
$$;

revoke all on function public.my_premium_details() from public, anon;
revoke all on function public.mark_premium_notice_seen() from public, anon;
grant execute on function public.my_premium_details() to authenticated;
grant execute on function public.mark_premium_notice_seen() to authenticated;
