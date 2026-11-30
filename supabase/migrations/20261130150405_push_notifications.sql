-- =============================================================================
-- Yorky – Web Push upozornenia na novú správu, nový like a nový match
--
-- Ako to funguje:
--   1. Trigger na messages / likes zapíše do fronty private.push_outbox IBA
--      (príjemca, typ udalosti) – nikdy text správy ani meno odosielateľa.
--   2. Cez pg_net „ťukne“ na Edge Function send-push (prázdne telo, žiadne údaje).
--   3. send-push si frontu vyzdvihne cez public.claim_push_outbox() (iba service_role)
--      a pošle na zariadenia payload { "type": "message" | "like" | "match" }.
--      Text notifikácie skladá service worker z prekladov (CLAUDE.md, pravidlo 6).
--
-- Rovnaká udalosť pre toho istého príjemcu sa vo fronte nezdvojí (unique),
-- takže dávka správ za sebou = jedno upozornenie.
--
-- Navyše RPC public.save_push_subscription – uloží odber prihláseného používateľa
-- a prevezme endpoint, ak na tom istom zariadení predtým bol prihlásený iný účet.
-- =============================================================================

-- pg_net (HTTP volania z DB) – na Supabase Cloud je k dispozícii. V lokálnych testoch
-- bez Dockeru nie je, vtedy sa iba plní fronta.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fronta upozornení (bez prístupu klientov)
-- -----------------------------------------------------------------------------

create table private.push_outbox (
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('message', 'like', 'match')),
  created_at timestamptz not null default now(),
  primary key (recipient_id, type)
);
alter table private.push_outbox enable row level security;
revoke all on private.push_outbox from public, anon, authenticated, service_role;
-- Žiadne politiky: select/insert/update/delete iba SECURITY DEFINER funkcie nižšie.

-- Adresa Edge Function send-push (ref projektu nie je tajomstvo).
create or replace function private.push_function_url()
returns text
language sql
immutable
set search_path = ''
as $$ select 'https://uywulupiovvzofbcrocj.supabase.co/functions/v1/send-push' $$;

-- Zaradí upozornenie, ak má príjemca aspoň jeden push odber, a zobudí send-push.
create or replace function private.enqueue_push(p_recipient uuid, p_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  queued boolean;
begin
  if not exists (select 1 from public.push_subscriptions s where s.user_id = p_recipient) then
    return;
  end if;

  insert into private.push_outbox (recipient_id, type) values (p_recipient, p_type)
  on conflict (recipient_id, type) do nothing
  returning true into queued;

  -- Už čaká rovnaké upozornenie, alebo pg_net nie je k dispozícii (lokálne testy).
  if queued is null or to_regnamespace('net') is null then
    return;
  end if;

  -- Telo je prázdne – send-push si údaje vyzdvihne z fronty sám.
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, '
       || 'headers := ''{"Content-Type": "application/json"}''::jsonb)'
    using private.push_function_url();
end;
$$;
revoke all on function private.enqueue_push(uuid, text) from public, anon, authenticated;

-- Blok oboma smermi medzi dvoma konkrétnymi používateľmi (trigger nemusí bežať pod auth.uid()).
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
$$;
revoke all on function private.is_blocked_between(uuid, uuid) from public, anon, authenticated;

-- Nová správa → upozorní druhého účastníka konverzácie.
create or replace function private.push_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient uuid;
begin
  select case when c.user_a = new.sender_id then c.user_b else c.user_a end
    into recipient
    from public.conversations c
   where c.id = new.conversation_id;
  if recipient is not null and not private.is_blocked_between(new.sender_id, recipient) then
    perform private.enqueue_push(recipient, 'message');
  end if;
  return null;
end;
$$;
revoke all on function private.push_on_message() from public, anon, authenticated;

-- Nový like → „niekto ťa lajkol“; ak je vzájomný, rovno „nový match“.
-- (Druhá strana matchu práve klikla na like a match vidí v aplikácii.)
create or replace function private.push_on_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_blocked_between(new.liker_id, new.likee_id) then
    return null;
  end if;
  if exists (
    select 1 from public.likes l where l.liker_id = new.likee_id and l.likee_id = new.liker_id
  ) then
    perform private.enqueue_push(new.likee_id, 'match');
  else
    perform private.enqueue_push(new.likee_id, 'like');
  end if;
  return null;
end;
$$;
revoke all on function private.push_on_like() from public, anon, authenticated;

create trigger messages_push_after_insert
  after insert on public.messages
  for each row execute function private.push_on_message();

create trigger likes_push_after_insert
  after insert on public.likes
  for each row execute function private.push_on_like();

-- -----------------------------------------------------------------------------
-- RPC pre Edge Function send-push (iba service_role)
-- -----------------------------------------------------------------------------

-- Vyzdvihne (a zmaže) čakajúce upozornenia a vráti odbery, kam ich poslať.
-- Nevracia nič o odosielateľovi – iba typ udalosti a technické údaje odberu.
create or replace function public.claim_push_outbox()
returns table (subscription_id uuid, endpoint text, p256dh text, auth text, type text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Iba server (service_role nemá auth.uid()); prihlásený klient nikdy.
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  with claimed as (
    delete from private.push_outbox o
    returning o.recipient_id, o.type
  )
  select s.id, s.endpoint, s.p256dh, s.auth, claimed.type
    from claimed
    join public.push_subscriptions s on s.user_id = claimed.recipient_id;
end;
$$;
revoke all on function public.claim_push_outbox() from public, anon, authenticated;
grant execute on function public.claim_push_outbox() to service_role;

-- -----------------------------------------------------------------------------
-- Uloženie odberu prihláseného používateľa
-- -----------------------------------------------------------------------------

-- Endpoint patrí zariadeniu. Ak sa na ňom predtým prihlásil iný účet, odber
-- prevezme aktuálny používateľ (inak by upozornenia chodili za cudzí účet).
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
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

  perform private.check_rate_limit('push_subscribe', 30, interval '1 hour');

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        created_at = now();
end;
$$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
