-- =============================================================================
-- Yorky – jednorazové (miznúce) fotky a „Zmazať pre oboch“ (Unsend), obe Prémium
--
-- 1. messages: view_once, view_once_opened_at, deleted_at. Jednorazová fotka leží v buckete
--    chat-photos v podpriečinku "<conv>/<sender>/once/<uuid>.jpg"; bežná chatová politika ho
--    nečíta. Príjemca dostane prístup iba v 15-sekundovom okne po RPC open_view_once
--    (dá sa zavolať raz), odosielateľ iba kým fotka nie je otvorená.
-- 2. RPC open_view_once / finish_view_once / unsend_message (vlastníctvo + Prémium na serveri).
-- 3. Súbory nemôže zmazať SQL (storage.protect_delete) → fronta private.storage_purge_queue,
--    ktorú vyprázdňuje Edge Function purge-storage (pg_net hneď + pg_cron každú minútu).
--    Plnia ju triggery: fotka zmizla zo správy, zmazaná správa, zmazaná fotka albumu.
-- 4. Blok: jednorazové fotky medzi nimi zmiznú (a súbory idú do fronty).
-- 5. list_conversations: last_message_kind aj 'view_once' a 'deleted'.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka private.storage_purge_queue: enable row level security, bez politík
--       a grantov pre klientov (číta/maže iba service_role cez RPC)
--   [x] väzby: fronta zámerne bez FK (súbor sa musí zmazať aj po zmazaní účtu)
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/26_view_once_unsend.test.sql
--   [x] spätne kompatibilné: stará appka posiela text/fotku ako doteraz; zmazanú správu
--       zobrazí ako prázdnu bublinu, kým sa neobnoví
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. messages
-- -----------------------------------------------------------------------------

alter table public.messages
  add column view_once boolean not null default false,
  add column view_once_opened_at timestamptz,
  add column deleted_at timestamptz;

comment on column public.messages.view_once is
  'Jednorazová fotka (Prémium). Súbor v "<conv>/<sender>/once/"; po otvorení a 10 s zmizne.';
comment on column public.messages.deleted_at is
  'Unsend (Prémium): obsah je vymazaný, ostáva neutrálny záznam „Správa bola zmazaná“.';

-- Obsah: text / fotka / karta albumu; alebo zmazaná správa; alebo zmiznutá jednorazová fotka.
alter table public.messages drop constraint messages_content_check;
alter table public.messages add constraint messages_content_check check (
  (body is null or char_length(body) between 1 and 2000)
  and (album_expires_at is null or album_id is not null or album_revoked_at is not null)
  and (not view_once or (body is null and album_id is null and album_revoked_at is null))
  and (
    (deleted_at is null
      and num_nonnulls(body, photo_path, coalesce(album_id::text, album_revoked_at::text)) = 1)
    or (deleted_at is not null
      and body is null and photo_path is null and album_id is null and album_revoked_at is null)
    or (view_once and deleted_at is null and photo_path is null
      and view_once_opened_at is not null)
  )
);

-- Jednorazová fotka iba v podpriečinku once/, bežná mimo neho.
alter table public.messages drop constraint messages_photo_path_check;
alter table public.messages add constraint messages_photo_path_check check (
  photo_path is null
  or photo_path ~ ('^' || conversation_id::text || '/' || sender_id::text
                   || case when view_once then '/once' else '' end
                   || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
);

-- Klient smie navyše vložiť iba príznak view_once (Prémium overí trigger).
grant insert (view_once) on public.messages to authenticated;

-- Fotková správa: rate limit, súbor musí existovať; jednorazová iba s Prémiom.
create or replace function private.check_chat_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.view_once and not private.has_premium(new.sender_id) then
    raise exception 'premium required' using errcode = 'P0402';
  end if;
  perform private.check_rate_limit('chat_photo', 30, interval '1 hour');
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'chat-photos' and o.name = new.photo_path
  ) then
    raise exception 'chat photo not uploaded' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_chat_photo() from public, anon, authenticated;

-- view_once bez fotky nedáva zmysel – trigger vyššie beží iba pri photo_path.
create or replace function private.check_view_once_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.view_once and new.photo_path is null then
    raise exception 'view once requires photo' using errcode = '23514';
  end if;
  new.view_once_opened_at := null;
  new.deleted_at := null;
  return new;
end;
$$;
revoke all on function private.check_view_once_insert() from public, anon, authenticated;

create trigger messages_check_view_once
  before insert on public.messages
  for each row execute function private.check_view_once_insert();

-- -----------------------------------------------------------------------------
-- 2. Fronta mazania súborov (iba server)
-- -----------------------------------------------------------------------------

create table private.storage_purge_queue (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket in ('chat-photos', 'album-photos', 'profile-photos')),
  path text not null,
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (bucket, path)
);
create index storage_purge_queue_due_idx on private.storage_purge_queue (next_attempt_at);
alter table private.storage_purge_queue enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Vyberá iba service_role cez RPC.
revoke all on private.storage_purge_queue from public, anon, authenticated;
grant select, insert, update, delete on private.storage_purge_queue to service_role;

comment on table private.storage_purge_queue is
  'Súbory na zmazanie zo Storage (bez FK – musia zmiznúť aj po zmazaní účtu). '
  'Vyprázdňuje Edge Function purge-storage.';

create or replace function private.purge_function_url()
returns text
language sql
immutable
set search_path = ''
as $$ select 'https://uywulupiovvzofbcrocj.supabase.co/functions/v1/purge-storage' $$;

-- Zobudí purge-storage (najviac raz za transakciu). Bez pg_net (lokálne testy) nič.
create or replace function private.wake_storage_purge()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regnamespace('net') is null
     or current_setting('yorky.purge_woken', true) = '1' then
    return;
  end if;
  perform set_config('yorky.purge_woken', '1', true);
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, '
       || 'headers := ''{"Content-Type": "application/json"}''::jsonb)'
    using private.purge_function_url();
end;
$$;
revoke all on function private.wake_storage_purge() from public, anon, authenticated;

create or replace function private.enqueue_storage_purge(p_bucket text, p_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_path is null then
    return;
  end if;
  insert into private.storage_purge_queue (bucket, path)
  values (p_bucket, p_path)
  on conflict (bucket, path) do update set next_attempt_at = now();
  perform private.wake_storage_purge();
end;
$$;
revoke all on function private.enqueue_storage_purge(text, text) from public, anon, authenticated;

-- Fotka zmizla zo správy (jednorazová, Unsend, blok) alebo správa zanikla → súbor do fronty.
create or replace function private.purge_message_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.enqueue_storage_purge('chat-photos', old.photo_path);
    return old;
  end if;
  if old.photo_path is not null and new.photo_path is distinct from old.photo_path then
    perform private.enqueue_storage_purge('chat-photos', old.photo_path);
  end if;
  return new;
end;
$$;
revoke all on function private.purge_message_photo() from public, anon, authenticated;

create trigger messages_purge_photo_update
  after update of photo_path on public.messages
  for each row when (old.photo_path is not null)
  execute function private.purge_message_photo();
create trigger messages_purge_photo_delete
  after delete on public.messages
  for each row when (old.photo_path is not null)
  execute function private.purge_message_photo();

-- Zmazaná fotka albumu – poistka, ak by Server Action súbor nezmazala.
create or replace function private.purge_album_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_storage_purge('album-photos', old.storage_path);
  return old;
end;
$$;
revoke all on function private.purge_album_photo() from public, anon, authenticated;

create trigger private_album_photos_purge
  after delete on public.private_album_photos
  for each row execute function private.purge_album_photo();

-- Pre purge-storage (iba service_role): vyzdvihne dávku a odloží ju o 5 min (ak by zlyhala).
create or replace function public.claim_storage_purge(p_limit integer default 200)
returns table (id bigint, bucket text, path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  update private.storage_purge_queue q
     set attempts = q.attempts + 1,
         next_attempt_at = now() + interval '5 minutes'
   where q.id in (
     select q2.id from private.storage_purge_queue q2
      where q2.next_attempt_at <= now()
      order by q2.id
      limit least(greatest(coalesce(p_limit, 200), 1), 1000)
      for update skip locked
   )
  returning q.id, q.bucket, q.path;
end;
$$;
revoke all on function public.claim_storage_purge(integer) from public, anon, authenticated;
grant execute on function public.claim_storage_purge(integer) to service_role;

create or replace function public.finish_storage_purge(p_ids bigint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from private.storage_purge_queue q where q.id = any (p_ids);
end;
$$;
revoke all on function public.finish_storage_purge(bigint[]) from public, anon, authenticated;
grant execute on function public.finish_storage_purge(bigint[]) to service_role;

-- Otvorené jednorazové fotky, ktoré príjemca nezavrel (zatvoril appku), zmiznú samé.
create or replace function private.expire_view_once()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.messages m
     set photo_path = null
   where m.view_once
     and m.photo_path is not null
     and m.view_once_opened_at < now() - interval '15 seconds';
$$;
revoke all on function private.expire_view_once() from public, anon, authenticated;

create or replace function private.storage_purge_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.expire_view_once();
  if exists (select 1 from private.storage_purge_queue q where q.next_attempt_at <= now()) then
    perform private.wake_storage_purge();
  end if;
end;
$$;
revoke all on function private.storage_purge_tick() from public, anon, authenticated;

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule('yorky-storage-purge', '* * * * *', 'select private.storage_purge_tick();')
    $sql$;
  end if;
end;
$do$;

-- -----------------------------------------------------------------------------
-- 3. Storage: jednorazové fotky v chat-photos/<conv>/<sender>/once/
-- -----------------------------------------------------------------------------

-- Je bežná chatová fotka v živej správe? Po Unsend (photo_path = null) už nie – súbor potom
-- do zmazania z fronty nepodpíše nikto okrem odosielateľa.
create or replace function private.chat_photo_in_message(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.messages m where m.photo_path = object_name and not m.view_once
    )
$$;
revoke all on function private.chat_photo_in_message(text) from public, anon;
grant execute on function private.chat_photo_in_message(text) to authenticated;

-- Bežná chatová politika nesmie čítať once/ – inak by si príjemca fotku podpísal kedykoľvek –
-- a druhá strana číta iba fotky, ktoré sú v živej správe.
drop policy chat_photos_storage_select on storage.objects;
create policy chat_photos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-photos'
    and coalesce((storage.foldername(name))[3], '') <> 'once'
    and private.is_conversation_member(private.chat_photo_conversation(name))
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or private.chat_photo_in_message(name)
    )
  );

-- Smie volajúci podpísať jednorazovú fotku? Odosielateľ, kým nie je otvorená; príjemca iba
-- 15 s po otvorení (open_view_once). Nikdy pri bloku/bane alebo po Unsend.
create or replace function private.can_view_once_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
     where m.photo_path = object_name
       and m.view_once
       and m.deleted_at is null
       and auth.uid() in (c.user_a, c.user_b)
       and not private.is_blocked_with(case when c.user_a = auth.uid() then c.user_b else c.user_a end)
       and (
         (m.sender_id = auth.uid() and m.view_once_opened_at is null)
         or (m.sender_id <> auth.uid()
             and m.view_once_opened_at is not null
             and m.view_once_opened_at > now() - interval '15 seconds')
       )
  );
$$;
revoke all on function private.can_view_once_photo(text) from public, anon;
grant execute on function private.can_view_once_photo(text) to authenticated;

create policy chat_once_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-photos'
    and (storage.foldername(name))[3] = 'once'
    and private.can_view_once_photo(name)
  );

create policy chat_once_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/once/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.is_conversation_member(private.chat_photo_conversation(name))
    and private.has_premium((select auth.uid()))
  );
-- update: zámerne žiadna politika. delete: existujúca chat_photos_storage_delete (iba vlastná
-- „sirota“ bez správy); všetko ostatné maže purge-storage.

-- -----------------------------------------------------------------------------
-- 4. RPC
-- -----------------------------------------------------------------------------

-- Príjemca otvorí jednorazovú fotku (raz). Vráti cestu; podpísať ju smie 15 s.
create or replace function public.open_view_once(p_message_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  path text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.messages m
      join public.conversations c on c.id = m.conversation_id
     where m.id = p_message_id
       and m.view_once
       and m.sender_id <> uid
       and uid in (c.user_a, c.user_b)
       and not private.is_blocked_with(m.sender_id)
  ) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  update public.messages m
     set view_once_opened_at = now()
   where m.id = p_message_id
     and m.view_once_opened_at is null
     and m.photo_path is not null
     and m.deleted_at is null
  returning m.photo_path into path;

  if path is null then
    raise exception 'already viewed' using errcode = 'P0410';
  end if;
  return path;
end;
$$;
revoke all on function public.open_view_once(uuid) from public, anon;
grant execute on function public.open_view_once(uuid) to authenticated;

-- Príjemca zavrel náhľad alebo uplynulo 10 s → fotka zmizne (súbor ide do fronty).
create or replace function public.finish_view_once(p_message_id uuid)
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
  update public.messages m
     set photo_path = null
    from public.conversations c
   where m.id = p_message_id
     and c.id = m.conversation_id
     and uid in (c.user_a, c.user_b)
     and m.sender_id <> uid
     and m.view_once
     and m.view_once_opened_at is not null
     and m.photo_path is not null;
end;
$$;
revoke all on function public.finish_view_once(uuid) from public, anon;
grant execute on function public.finish_view_once(uuid) to authenticated;

-- Zmazať pre oboch (Prémium, iba vlastná správa). Karta albumu zároveň odoberie prístup.
create or replace function public.unsend_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  msg record;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.id, m.album_id, c.user_a, c.user_b into msg
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
   where m.id = p_message_id and m.sender_id = uid and m.deleted_at is null;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if not private.has_premium(uid) then
    raise exception 'premium required' using errcode = 'P0402';
  end if;

  if msg.album_id is not null then
    delete from public.private_album_grants g
     where g.album_id = msg.album_id
       and g.granted_to_user_id = case when msg.user_a = uid then msg.user_b else msg.user_a end;
  end if;

  update public.messages m
     set body = null,
         photo_path = null,
         album_id = null,
         album_expires_at = null,
         album_revoked_at = null,
         deleted_at = now()
   where m.id = p_message_id;
end;
$$;
revoke all on function public.unsend_message(uuid) from public, anon;
grant execute on function public.unsend_message(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Blok: jednorazové fotky medzi nimi zmiznú
-- -----------------------------------------------------------------------------

create or replace function private.cleanup_view_once_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messages m
     set photo_path = null,
         view_once_opened_at = coalesce(m.view_once_opened_at, now())
    from public.conversations c
   where m.conversation_id = c.id
     and c.user_a = least(new.blocker_id, new.blocked_id)
     and c.user_b = greatest(new.blocker_id, new.blocked_id)
     and m.view_once
     and m.photo_path is not null;
  return new;
end;
$$;
revoke all on function private.cleanup_view_once_on_block() from public, anon, authenticated;

create trigger blocks_cleanup_view_once after insert on public.blocks
  for each row execute function private.cleanup_view_once_on_block();

-- -----------------------------------------------------------------------------
-- 6. list_conversations: last_message_kind aj 'view_once' a 'deleted'
-- -----------------------------------------------------------------------------

create or replace function public.list_conversations(p_conversation_id uuid default null)
returns table (
  conversation_id uuid,
  user_id uuid,
  display_name text,
  last_message_body text,
  last_message_is_photo boolean,
  last_message_from_me boolean,
  last_message_at timestamptz,
  unread_count integer,
  primary_photo_path text,
  profile_visible boolean,
  last_message_kind text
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
  select
    c.id,
    p.id,
    p.display_name,
    left(last_msg.body, 120),
    coalesce(last_msg.photo_path is not null and not last_msg.view_once, false),
    last_msg.sender_id = uid,
    c.last_message_at,
    (select count(*)::integer from public.messages m
      where m.conversation_id = c.id and m.sender_id <> uid and m.read_at is null),
    case when p.is_incognito then null else (
      select ph.storage_path from public.profile_photos ph
       where ph.user_id = p.id order by ph.position limit 1
    ) end,
    not p.is_incognito,
    case
      when last_msg.sender_id is null then null
      when last_msg.deleted_at is not null then 'deleted'
      when last_msg.view_once then 'view_once'
      when last_msg.photo_path is not null then 'photo'
      when last_msg.body is not null then 'text'
      else 'album'
    end
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join lateral (
    select m.body, m.photo_path, m.sender_id, m.view_once, m.deleted_at from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc, m.id desc
    limit 1
  ) last_msg on true
  where uid in (c.user_a, c.user_b)
    and not private.is_blocked_with(p.id)
    and (p_conversation_id is null or c.id = p_conversation_id)
  order by c.last_message_at desc nulls last, c.created_at desc
  limit 200;
end;
$$;
