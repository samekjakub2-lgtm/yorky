-- =============================================================================
-- Yorky – hlasové správy v chate (zadarmo pre všetkých, max. 60 s)
--
-- 1. messages: voice_path (súbor v privátnom buckete chat-voice, cesta
--    "<conversation_id>/<sender_id>/<uuid>.<m4a|webm|ogg>") a voice_duration_ms (1–60 s).
--    Správa je práve jedno z: text / fotka / album / hlasovka. Súbor musí existovať,
--    rate limit 30 hlasoviek za hodinu.
-- 2. Storage bucket chat-voice (súkromný, 1 MB, iba audio/mp4|webm|ogg): čítajú iba účastníci
--    konverzácie bez bloku (druhá strana iba súbor zo živej správy), nahráva odosielateľ
--    do vlastného priečinka, nikto neprepisuje, mazať sa dá iba vlastná „sirota“.
-- 3. Unsend a fronta mazania: hlasovka zmizne zo správy → súbor do storage_purge_queue.
-- 4. list_conversations: last_message_kind = 'voice'.
--
-- Push upozornenia sa nemenia (trigger posiela iba {"type":"message"}).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] žiadna nová tabuľka (nové stĺpce v public.messages, RLS už platí)
--   [x] väzba: správy zmiznú kaskádou so zmazaním účtu, súbory maže _shared/delete-user.ts
--   [x] blokovanie oboma smermi cez private.is_conversation_member → private.is_blocked_with
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/30_voice_messages.test.sql
--   [x] spätne kompatibilné: stará appka posiela text/fotku ako doteraz; hlasovku zobrazí
--       ako prázdnu bublinu, kým sa neobnoví
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. messages
-- -----------------------------------------------------------------------------

alter table public.messages
  add column voice_path text,
  add column voice_duration_ms integer;

comment on column public.messages.voice_path is
  'Cesta hlasovky v privátnom buckete chat-voice; null = iný druh správy alebo zmazaná.';
comment on column public.messages.voice_duration_ms is
  'Dĺžka hlasovky v ms (1–60 s), meria klient pri nahrávaní; iba na zobrazenie.';

-- Dĺžka existuje práve vtedy, keď existuje súbor (Unsend vynuluje oboje).
alter table public.messages add constraint messages_voice_duration_check check (
  (voice_path is null and voice_duration_ms is null)
  or (voice_path is not null and voice_duration_ms is not null
      and voice_duration_ms between 1000 and 60000)
);

-- Obsah: text / fotka / karta albumu / hlasovka; alebo zmazaná správa; alebo zmiznutá
-- jednorazová fotka. (Rozšírenie podmienky z 20261201041634 o voice_path.)
alter table public.messages drop constraint messages_content_check;
alter table public.messages add constraint messages_content_check check (
  (body is null or char_length(body) between 1 and 2000)
  and (album_expires_at is null or album_id is not null or album_revoked_at is not null)
  and (not view_once
       or (body is null and album_id is null and album_revoked_at is null and voice_path is null))
  and (
    (deleted_at is null
      and num_nonnulls(body, photo_path, voice_path,
                       coalesce(album_id::text, album_revoked_at::text)) = 1)
    or (deleted_at is not null
      and body is null and photo_path is null and voice_path is null
      and album_id is null and album_revoked_at is null)
    or (view_once and deleted_at is null and photo_path is null and voice_path is null
      and view_once_opened_at is not null)
  )
);

-- Hlasovka musí ležať v priečinku tejto konverzácie a tohto odosielateľa.
alter table public.messages add constraint messages_voice_path_check check (
  voice_path is null
  or voice_path ~ ('^' || conversation_id::text || '/' || sender_id::text
                   || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|webm|ogg)$')
);

create unique index messages_voice_path_key on public.messages (voice_path)
  where voice_path is not null;

-- Klient smie navyše vložiť iba hlasovku a jej dĺžku.
grant insert (voice_path, voice_duration_ms) on public.messages to authenticated;

-- Hlasová správa: rate limit a súbor musí naozaj existovať v Storage.
create or replace function private.check_chat_voice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_rate_limit('chat_voice', 30, interval '1 hour');
  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'chat-voice' and o.name = new.voice_path
  ) then
    raise exception 'chat voice not uploaded' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.check_chat_voice() from public, anon, authenticated;

create trigger messages_check_chat_voice
  before insert on public.messages
  for each row when (new.voice_path is not null)
  execute function private.check_chat_voice();

-- -----------------------------------------------------------------------------
-- 2. Storage: bucket chat-voice
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-voice', 'chat-voice', false, 1048576,
        array['audio/mp4', 'audio/webm', 'audio/ogg'])
on conflict (id) do nothing;

-- Je hlasovka v živej správe? Po Unsend (voice_path = null) už nie – súbor potom do zmazania
-- z fronty nepodpíše druhá strana.
create or replace function private.chat_voice_in_message(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from public.messages m where m.voice_path = object_name)
$$;
revoke all on function private.chat_voice_in_message(text) from public, anon;
grant execute on function private.chat_voice_in_message(text) to authenticated;

create policy chat_voice_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-voice'
    and private.is_conversation_member(private.chat_photo_conversation(name))
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or private.chat_voice_in_message(name)
    )
  );

create policy chat_voice_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-voice'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|webm|ogg)$'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.is_conversation_member(private.chat_photo_conversation(name))
  );

-- update: zámerne žiadna politika – hlasovku nikto neprepíše.

-- Mazať smie odosielateľ iba „sirotu“ po neúspešnom odoslaní; zvyšok maže purge-storage.
create policy chat_voice_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chat-voice'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and not private.chat_voice_in_message(name)
  );

-- -----------------------------------------------------------------------------
-- 3. Fronta mazania a Unsend
-- -----------------------------------------------------------------------------

alter table private.storage_purge_queue drop constraint storage_purge_queue_bucket_check;
alter table private.storage_purge_queue add constraint storage_purge_queue_bucket_check
  check (bucket in ('chat-photos', 'chat-voice', 'album-photos', 'profile-photos',
                    'verification-selfies'));

-- Hlasovka zmizla zo správy (Unsend) alebo správa zanikla → súbor do fronty.
create or replace function private.purge_message_voice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.enqueue_storage_purge('chat-voice', old.voice_path);
    return old;
  end if;
  if new.voice_path is distinct from old.voice_path then
    perform private.enqueue_storage_purge('chat-voice', old.voice_path);
  end if;
  return new;
end;
$$;
revoke all on function private.purge_message_voice() from public, anon, authenticated;

create trigger messages_purge_voice_update
  after update of voice_path on public.messages
  for each row when (old.voice_path is not null)
  execute function private.purge_message_voice();
create trigger messages_purge_voice_delete
  after delete on public.messages
  for each row when (old.voice_path is not null)
  execute function private.purge_message_voice();

-- Zmazať pre oboch (Prémium, iba vlastná správa) – navyše vymaže hlasovku.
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
         voice_path = null,
         voice_duration_ms = null,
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
-- 4. list_conversations: last_message_kind aj 'voice'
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
      when last_msg.voice_path is not null then 'voice'
      when last_msg.body is not null then 'text'
      else 'album'
    end
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join lateral (
    select m.body, m.photo_path, m.voice_path, m.sender_id, m.view_once, m.deleted_at
      from public.messages m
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
