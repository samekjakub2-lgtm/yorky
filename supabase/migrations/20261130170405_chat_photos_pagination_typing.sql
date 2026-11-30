-- =============================================================================
-- Yorky – fotky v chate, stránkovanie správ a indikátor „Píše…“
--
-- 1. messages: správa je buď text, alebo fotka (photo_path v buckete chat-photos,
--    cesta "<conversation_id>/<sender_id>/<uuid>.jpg"); rate limit na fotky;
--    index pre cursor-based stránkovanie (created_at, id).
-- 2. Storage bucket chat-photos (súkromný): čítajú iba dvaja účastníci konverzácie
--    bez blokovania, nahráva iba odosielateľ do vlastného priečinka.
-- 3. list_conversations: nový stĺpec last_message_is_photo (náhľad „Fotka“).
-- 4. Realtime Broadcast „Píše…“ na súkromnom kanáli "conversation:<id>" – RLS na
--    realtime.messages pustí iba účastníkov; posielať nesmie, kto má skrytý online
--    stav alebo inkognito. Nič sa neukladá do DB.
--
-- Spätne kompatibilné: stará verzia appky posiela iba text a funguje ďalej.
-- Push upozornenia (trigger push_on_message) sa nemenia – fotka = {"type":"message"}.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. messages
-- -----------------------------------------------------------------------------

alter table public.messages add column photo_path text;
alter table public.messages alter column body drop not null;
alter table public.messages drop constraint messages_body_check;

-- Správa je buď text (1–2000 znakov), alebo fotka bez popisu.
alter table public.messages add constraint messages_content_check check (
  (photo_path is null and body is not null and char_length(body) between 1 and 2000)
  or (photo_path is not null and body is null)
);

-- Fotka musí ležať v priečinku tejto konverzácie a tohto odosielateľa –
-- do správy sa nedá podstrčiť cudzí súbor.
alter table public.messages add constraint messages_photo_path_check check (
  photo_path is null
  or photo_path ~ ('^' || conversation_id::text || '/' || sender_id::text
                   || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
);

create unique index messages_photo_path_key on public.messages (photo_path)
  where photo_path is not null;

comment on column public.messages.photo_path is
  'Cesta fotky v privátnom buckete chat-photos; null = textová správa.';

-- Stránkovanie podľa (created_at, id) – stabilné aj pri rovnakom čase.
create index messages_conversation_cursor_idx
  on public.messages (conversation_id, created_at desc, id desc);
drop index public.messages_conversation_created_idx;

-- Fotková správa: rate limit a súbor musí naozaj existovať v Storage.
create or replace function private.check_chat_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

create trigger messages_check_chat_photo
  before insert on public.messages
  for each row when (new.photo_path is not null)
  execute function private.check_chat_photo();

-- -----------------------------------------------------------------------------
-- 2. Storage: bucket chat-photos
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Konverzácia z prvého priečinka cesty; neplatná cesta = null (nie chyba pri pretypovaní).
create or replace function private.chat_photo_conversation(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
    then left(object_name, 36)::uuid
  end
$$;
revoke all on function private.chat_photo_conversation(text) from public, anon;
grant execute on function private.chat_photo_conversation(text) to authenticated;

-- Súbor, na ktorý už odkazuje správa, sa nesmie zmazať (mazať sa dá iba „sirota“
-- po neúspešnom odoslaní). Definer, aby rozhodnutie nezáviselo od RLS na messages.
create or replace function private.chat_photo_in_use(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (select 1 from public.messages m where m.photo_path = object_name)
$$;
revoke all on function private.chat_photo_in_use(text) from public, anon;
grant execute on function private.chat_photo_in_use(text) to authenticated;

create policy chat_photos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-photos'
    and private.is_conversation_member(private.chat_photo_conversation(name))
  );

create policy chat_photos_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (storage.foldername(name))[2] = auth.uid()::text
    and private.is_conversation_member(private.chat_photo_conversation(name))
  );

-- update: zámerne žiadna politika – fotku v chate nikto neprepíše.

create policy chat_photos_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chat-photos'
    and (storage.foldername(name))[2] = auth.uid()::text
    and not private.chat_photo_in_use(name)
  );

-- -----------------------------------------------------------------------------
-- 3. list_conversations + last_message_is_photo
-- -----------------------------------------------------------------------------

drop function public.list_conversations(uuid);

create function public.list_conversations(p_conversation_id uuid default null)
returns table (
  conversation_id uuid,
  user_id uuid,
  display_name text,
  last_message_body text,
  last_message_is_photo boolean,
  last_message_from_me boolean,
  last_message_at timestamptz,
  unread_count integer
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
    coalesce(last_msg.photo_path is not null, false),
    last_msg.sender_id = uid,
    c.last_message_at,
    (select count(*)::integer from public.messages m
      where m.conversation_id = c.id and m.sender_id <> uid and m.read_at is null)
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join lateral (
    select m.body, m.photo_path, m.sender_id from public.messages m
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

revoke all on function public.list_conversations(uuid) from public, anon;
grant execute on function public.list_conversations(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Realtime Broadcast „Píše…“ (súkromný kanál, nič sa neukladá)
-- -----------------------------------------------------------------------------

-- "conversation:<uuid>" → uuid; iný tvar témy = null.
create or replace function private.typing_topic_conversation(topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when topic ~ '^conversation:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then substr(topic, 14)::uuid
  end
$$;
revoke all on function private.typing_topic_conversation(text) from public, anon;
grant execute on function private.typing_topic_conversation(text) to authenticated;

-- Smiem zdieľať svoju aktivitu („Píše…“)? Nie pri skrytom online stave ani inkognite.
create or replace function private.can_share_activity()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.profiles p
       where p.id = auth.uid() and not p.hide_online and not p.is_incognito
    )
$$;
revoke all on function private.can_share_activity() from public, anon;
grant execute on function private.can_share_activity() to authenticated;

create policy chat_typing_receive on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and private.is_conversation_member(private.typing_topic_conversation(realtime.topic()))
  );

create policy chat_typing_send on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and private.is_conversation_member(private.typing_topic_conversation(realtime.topic()))
    and private.can_share_activity()
  );
