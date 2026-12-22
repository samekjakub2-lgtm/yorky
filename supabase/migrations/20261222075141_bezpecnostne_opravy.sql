-- =============================================================================
-- Yorky – bezpečnostné opravy: zoznam zablokovaných, limit textových správ a nových
-- chatov, upozornenie moderátorom na nové nahlásenie
--
-- 1. RPC list_blocked_users – iba koho som zablokoval ja (meno a dátum), aby sa dal blok
--    v appke zrušiť. Samotné odblokovanie = DELETE vlastného riadka (politika blocks_delete_own).
-- 2. Textové správy: 30 za minútu a 600 za hodinu. Nový chat: účet mladší ako 24 h najviac 15;
--    otvorenie existujúceho chatu sa do limitu už nepočíta.
-- 3. Nové nahlásenie → neutrálny push { type: "report" } adminom a moderátorom; nahlásení
--    je najviac 20 za hodinu, aby sa nimi nedalo spamovať.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] blokovanie: list_blocked_users vracia iba bloky volajúceho, nikdy kto zablokoval jeho
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/43_safety_fixes.test.sql
--   [x] spätne kompatibilná: podpisy existujúcich RPC sa nemenia
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Zablokovaní ľudia
-- -----------------------------------------------------------------------------

-- Bez fotky, veku a vzdialenosti: zablokovaný profil ostáva neviditeľný, meno stačí na rozpoznanie.
create function public.list_blocked_users()
returns table (user_id uuid, display_name text, blocked_at timestamptz)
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
  select p.id, p.display_name, b.created_at
    from public.blocks b
    join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = uid
   order by b.created_at desc, p.id;
end;
$$;
revoke all on function public.list_blocked_users() from public, anon;
grant execute on function public.list_blocked_users() to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Limity proti spamu
-- -----------------------------------------------------------------------------

create function private.check_chat_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Bez relácie (service_role, SQL správa) sa limit neuplatňuje; klient ju má vždy (RLS).
  if auth.uid() is not null then
    perform private.check_rate_limit('chat_text_minute', 30, interval '1 minute');
    perform private.check_rate_limit('chat_text_hour', 600, interval '1 hour');
  end if;
  return new;
end;
$$;
revoke all on function private.check_chat_text() from public, anon, authenticated;

create trigger messages_check_chat_text
  before insert on public.messages
  for each row when (new.body is not null)
  execute function private.check_chat_text();

create or replace function public.start_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  a uuid;
  b uuid;
  conv_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_other = uid then
    raise exception 'cannot start conversation with yourself' using errcode = '22023';
  end if;
  if private.is_blocked_with(p_other) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_other) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  a := least(uid, p_other);
  b := greatest(uid, p_other);

  -- Existujúci chat sa iba otvorí – do limitu nových chatov sa nepočíta.
  select c.id into conv_id from public.conversations c where c.user_a = a and c.user_b = b;
  if conv_id is not null then
    return conv_id;
  end if;

  perform private.check_rate_limit('start_conversation', 30, interval '1 hour');
  if exists (
    select 1 from public.profiles p
     where p.id = uid and p.created_at > now() - interval '24 hours'
  ) then
    perform private.check_rate_limit('start_conversation_new', 15, interval '24 hours');
  end if;

  insert into public.conversations (user_a, user_b) values (a, b)
  on conflict (user_a, user_b) do nothing
  returning id into conv_id;

  if conv_id is null then
    select c.id into conv_id from public.conversations c where c.user_a = a and c.user_b = b;
  end if;
  return conv_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Upozornenie na nové nahlásenie
-- -----------------------------------------------------------------------------

alter table private.push_outbox drop constraint push_outbox_type_check;
alter table private.push_outbox add constraint push_outbox_type_check
  check (type in ('message', 'like', 'match', 'tap', 'verification', 'premium', 'album_request',
                  'report'));

create function private.limit_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    perform private.check_rate_limit('report', 20, interval '1 hour');
  end if;
  return new;
end;
$$;
revoke all on function private.limit_reports() from public, anon, authenticated;

create trigger reports_rate_limit
  before insert on public.reports
  for each row execute function private.limit_reports();

-- Payload nesie iba typ – ani dôvod, ani kto koho nahlásil (CLAUDE.md, pravidlo 6).
-- Správca, ktorého sa nahlásenie týka, upozornenie nedostane.
create function private.push_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff uuid;
begin
  for staff in
    select a.user_id
      from private.admin_users a
      join public.profiles p on p.id = a.user_id
     where a.user_id not in (new.reporter_id, new.reported_id)
  loop
    perform private.enqueue_push(staff, 'report');
  end loop;
  return null;
end;
$$;
revoke all on function private.push_on_report() from public, anon, authenticated;

create trigger reports_push_after_insert
  after insert on public.reports
  for each row execute function private.push_on_report();
