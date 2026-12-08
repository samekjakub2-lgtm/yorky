-- =============================================================================
-- Yorky – mazanie a archivácia chatov (v2.5)
--
-- Obe akcie platia iba pre volajúceho, druhá strana o nič nepríde:
-- 1. public.conversation_user_state – môj stav konverzácie (archived_at, cleared_at).
--    Zápis iba RPC set_conversation_archived / delete_conversation_for_me.
-- 2. Archív: chat je archivovaný, kým nepríde nová správa (archived_at >= last_message_at).
-- 3. Zmazanie: správy staršie ako cleared_at skryje už RLS (messages, Realtime) a Storage
--    politiky (chat-photos vrátane once/, chat-voice); skryjú sa aj v get_shared_album
--    a open_view_once. Nová správa chat znova otvorí, iba s novými správami.
--    Voliteľne zruší prístup druhej strany k mojim albumom. Keď chat zmažú obaja, správy
--    do staršieho z oboch časov sa naozaj zmažú (súbory cez storage_purge_queue triggermi).
-- 4. list_conversations vracia is_archived a skryje zmazaný chat bez nových správ.
-- 5. export_cleared_sent_messages – GDPR export mojich odoslaných správ, ktoré som si
--    zmazal, ale u druhej strany ostávajú uložené.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security + politiky (select vlastník; zápis iba RPC)
--   [x] väzba na profiles / conversations cez on delete cascade (zmazanie účtu)
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/40_chat_delete_archive.test.sql
--   [x] spätne kompatibilná: list_conversations má rovnaký parameter (nový stĺpec navyše),
--       get_shared_album / open_view_once rovnakú signatúru
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabuľka
-- -----------------------------------------------------------------------------

create table public.conversation_user_state (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  archived_at timestamptz,
  cleared_at timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_user_state_user_idx on public.conversation_user_state (user_id);
alter table public.conversation_user_state enable row level security;

comment on table public.conversation_user_state is
  'Môj stav konverzácie: archived_at (archív do novej správy), cleared_at (správy do tohto času '
  'pre mňa zmazané). Zápis iba RPC set_conversation_archived / delete_conversation_for_me.';

create policy conversation_user_state_select_own on public.conversation_user_state
  for select to authenticated using (user_id = (select auth.uid()));
-- insert / update / delete: zámerne žiadna politika – zapisujú iba RPC (security definer),
-- riadok zmizne kaskádou so zmazaním konverzácie alebo účtu.

grant select on public.conversation_user_state to authenticated;
grant select, insert, update, delete on public.conversation_user_state to service_role;

-- -----------------------------------------------------------------------------
-- 2. Pomocné funkcie viditeľnosti
-- -----------------------------------------------------------------------------

-- Do kedy mám konverzáciu zmazanú (null = nikdy).
create or replace function private.chat_cleared_at(conv uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select s.cleared_at
    from public.conversation_user_state s
   where s.conversation_id = conv and s.user_id = auth.uid()
$$;
revoke all on function private.chat_cleared_at(uuid) from public, anon;
grant execute on function private.chat_cleared_at(uuid) to authenticated;

-- Vidím správu s týmto časom (nie je v časti, ktorú som si zmazal)?
create or replace function private.message_visible_to_me(conv uuid, created timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select created > coalesce(private.chat_cleared_at(conv), '-infinity'::timestamptz)
$$;
revoke all on function private.message_visible_to_me(uuid, timestamptz) from public, anon;
grant execute on function private.message_visible_to_me(uuid, timestamptz) to authenticated;

-- Patrí súbor správe, ktorú som si zmazal? Vtedy ho nepodpíšem ani ako odosielateľ.
create or replace function private.chat_file_cleared_for_me(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.messages m
       where m.photo_path = object_name
         and not private.message_visible_to_me(m.conversation_id, m.created_at))
    or exists (
      select 1 from public.messages m
       where m.voice_path = object_name
         and not private.message_visible_to_me(m.conversation_id, m.created_at))
$$;
revoke all on function private.chat_file_cleared_for_me(text) from public, anon;
grant execute on function private.chat_file_cleared_for_me(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. RLS správ a súborov
-- -----------------------------------------------------------------------------

drop policy messages_select_member on public.messages;
create policy messages_select_member on public.messages
  for select to authenticated
  using (
    private.is_conversation_member(conversation_id)
    and private.message_visible_to_me(conversation_id, created_at)
  );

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
    and not private.chat_file_cleared_for_me(name)
  );

drop policy chat_voice_storage_select on storage.objects;
create policy chat_voice_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-voice'
    and private.is_conversation_member(private.chat_photo_conversation(name))
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or private.chat_voice_in_message(name)
    )
    and not private.chat_file_cleared_for_me(name)
  );

-- Jednorazová fotka: ako doteraz + nie v časti, ktorú som si zmazal.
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
       and private.message_visible_to_me(m.conversation_id, m.created_at)
       and (
         (m.sender_id = auth.uid() and m.view_once_opened_at is null)
         or (m.sender_id <> auth.uid()
             and m.view_once_opened_at is not null
             and m.view_once_opened_at > now() - interval '15 seconds')
       )
  );
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC: archív a zmazanie
-- -----------------------------------------------------------------------------

create or replace function public.set_conversation_archived(
  p_conversation_id uuid,
  p_archived boolean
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
  -- is_conversation_member: účastník a bez bloku (aj banu) oboma smermi.
  if p_archived is null or not private.is_conversation_member(p_conversation_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  insert into public.conversation_user_state as s (conversation_id, user_id, archived_at)
  values (p_conversation_id, uid, case when p_archived then now() end)
  on conflict (conversation_id, user_id)
    do update set archived_at = excluded.archived_at;
end;
$$;
revoke all on function public.set_conversation_archived(uuid, boolean) from public, anon;
grant execute on function public.set_conversation_archived(uuid, boolean) to authenticated;

-- Zmaže chat pre mňa. p_revoke_albums: zruší druhej strane prístup k mojim albumom
-- (karty albumov, ktoré som poslal, sa zmenia na „odobraté“). Keď je chat zmazaný u oboch,
-- správy do staršieho z oboch časov sa vymažú naozaj (súbory zaradia triggery do fronty).
create or replace function public.delete_conversation_for_me(
  p_conversation_id uuid,
  p_revoke_albums boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  other uuid;
  other_cleared timestamptz;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select case when c.user_a = uid then c.user_b else c.user_a end
    into other
    from public.conversations c
   where c.id = p_conversation_id and uid in (c.user_a, c.user_b);
  if other is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  -- Pri bloku chat nie je vidieť – zmazať ho pre seba je však v poriadku (menej dát).

  insert into public.conversation_user_state as s
    (conversation_id, user_id, cleared_at, archived_at)
  values (p_conversation_id, uid, now(), null)
  on conflict (conversation_id, user_id)
    do update set cleared_at = excluded.cleared_at, archived_at = null;

  if coalesce(p_revoke_albums, true) then
    delete from public.private_album_grants g
     using public.private_albums a
     where a.id = g.album_id
       and a.user_id = uid
       and g.granted_to_user_id = other;

    update public.messages m
       set album_revoked_at = now()
     where m.conversation_id = p_conversation_id
       and m.sender_id = uid
       and m.album_id is not null
       and m.album_revoked_at is null;
  end if;

  select s.cleared_at into other_cleared
    from public.conversation_user_state s
   where s.conversation_id = p_conversation_id and s.user_id = other;
  if other_cleared is not null then
    delete from public.messages m
     where m.conversation_id = p_conversation_id
       and m.created_at <= least(now(), other_cleared);
  end if;
end;
$$;
revoke all on function public.delete_conversation_for_me(uuid, boolean) from public, anon;
grant execute on function public.delete_conversation_for_me(uuid, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. list_conversations – is_archived, zmazané časti sa nepočítajú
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
  unread_count integer,
  primary_photo_path text,
  profile_visible boolean,
  last_message_kind text,
  is_archived boolean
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
    last_msg.created_at,
    (select count(*)::integer from public.messages m
      where m.conversation_id = c.id and m.sender_id <> uid and m.read_at is null
        and m.created_at > coalesce(st.cleared_at, '-infinity'::timestamptz)),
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
      when last_msg.album_request_status is not null then 'album_request'
      else 'album'
    end,
    -- Nová správa po archivácii chat z archívu vytiahne.
    coalesce(st.archived_at is not null
             and (c.last_message_at is null or st.archived_at >= c.last_message_at), false)
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join public.conversation_user_state st
    on st.conversation_id = c.id and st.user_id = uid
  left join lateral (
    select m.body, m.photo_path, m.voice_path, m.sender_id, m.view_once, m.deleted_at,
           m.album_request_status, m.created_at
      from public.messages m
     where m.conversation_id = c.id
       and m.created_at > coalesce(st.cleared_at, '-infinity'::timestamptz)
     order by m.created_at desc, m.id desc
     limit 1
  ) last_msg on true
  where uid in (c.user_a, c.user_b)
    and not private.is_blocked_with(p.id)
    and (p_conversation_id is null or c.id = p_conversation_id)
    -- Zmazaný chat bez nových správ v zozname nie je; priamo (hlavička chatu) áno,
    -- aby sa dalo znova napísať.
    and (p_conversation_id is not null or st.cleared_at is null or last_msg.sender_id is not null)
  order by c.last_message_at desc nulls last, c.created_at desc
  limit 200;
end;
$$;
revoke all on function public.list_conversations(uuid) from public, anon;
grant execute on function public.list_conversations(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Karta albumu a jednorazová fotka rešpektujú zmazanie
-- -----------------------------------------------------------------------------

create or replace function public.get_shared_album(p_message_id uuid)
returns table (
  album_id uuid,
  status text,
  title text,
  photo_count integer,
  expires_at timestamptz,
  photo_paths text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  msg record;
  other uuid;
  is_owner boolean;
  card_status text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select m.sender_id, m.album_id, m.album_expires_at, m.album_revoked_at, c.user_a, c.user_b
    into msg
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
   where m.id = p_message_id
     and uid in (c.user_a, c.user_b)
     and (m.album_id is not null or m.album_revoked_at is not null)
     and private.message_visible_to_me(m.conversation_id, m.created_at);
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  other := case when msg.user_a = uid then msg.user_b else msg.user_a end;
  if private.is_blocked_with(other) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  is_owner := msg.sender_id = uid;
  card_status := case
    when msg.album_revoked_at is not null or msg.album_id is null then 'revoked'
    when msg.album_expires_at is not null and msg.album_expires_at <= now() then 'expired'
    when is_owner and private.album_is_unlocked(msg.album_id) then 'active'
    when not is_owner and private.has_album_access(msg.album_id) then 'active'
    else 'revoked'
  end;

  if card_status <> 'active' then
    return query select null::uuid, card_status, null::text, null::integer,
                        msg.album_expires_at, null::text[];
    return;
  end if;

  return query
  select a.id,
         card_status,
         a.title,
         coalesce(array_length(paths.list, 1), 0),
         msg.album_expires_at,
         paths.list
    from public.private_albums a
    cross join lateral (
      select coalesce(array_agg(ph.storage_path order by ph.position, ph.created_at, ph.id)
               filter (where private.album_photo_unlocked(ph.id)), '{}') as list
        from public.private_album_photos ph
       where ph.album_id = a.id
    ) paths
   where a.id = msg.album_id;
end;
$$;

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
       and private.message_visible_to_me(m.conversation_id, m.created_at)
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

-- -----------------------------------------------------------------------------
-- 7. GDPR export – moje odoslané správy v časti, ktorú som si zmazal
-- -----------------------------------------------------------------------------

-- U druhej strany sú stále uložené, preto patria do exportu (čl. 15 GDPR). Bez súborov
-- (tie si po zmazaní nepodpíšem), iba text a druh prílohy. Bez blokovaných (ako zoznam).
create or replace function public.export_cleared_sent_messages()
returns table (
  conversation_id uuid,
  with_display_name text,
  cleared_at timestamptz,
  created_at timestamptz,
  body text,
  has_photo boolean,
  has_voice boolean,
  deleted_at timestamptz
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
  select c.id, p.display_name, st.cleared_at, m.created_at, m.body,
         m.photo_path is not null, m.voice_path is not null, m.deleted_at
    from public.conversation_user_state st
    join public.conversations c on c.id = st.conversation_id
    join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
    join public.messages m on m.conversation_id = c.id
   where st.user_id = uid
     and st.cleared_at is not null
     and m.sender_id = uid
     and m.created_at <= st.cleared_at
     and not private.is_blocked_with(p.id)
   order by c.id, m.created_at, m.id;
end;
$$;
revoke all on function public.export_cleared_sent_messages() from public, anon;
grant execute on function public.export_cleared_sent_messages() to authenticated;
