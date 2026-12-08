-- =============================================================================
-- Yorky – súkromné albumy viditeľné priamo v profile (v2.2)
--
-- 1. profiles.show_albums – vlastník môže albumy na profile skryť (predvolene zapnuté);
--    skryté albumy sa dajú stále zdieľať v chate.
-- 2. get_profile_albums(user) – dlaždice albumov v detaile profilu. Bez prístupu iba počet
--    fotiek (žiadne ID, názov ani cesty); s aktívnym prístupom názov, platnosť a cesty.
--    Súbory podpisuje Storage politika can_view_album_photo – bez zmeny.
-- 3. users_with_albums(ids) – odznak zámku v Okolí a Kartách (iba zoznam ID z požiadaných).
-- 4. Žiadosť o prístup = správa v chate (messages.album_request_status 'pending' / 'closed'),
--    iba cez RPC request_album_access; vlastník ju vybaví share_album alebo potichu zavrie
--    cez dismiss_album_request (žiadateľ rozdiel nevidí – oboje je 'closed').
-- 5. Push typ 'album_request' (payload iba typ + jazyk), list_conversations so žiadosťou,
--    unsend maže aj žiadosť, get_profile.private_photos_count rešpektuje show_albums.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna (nový stĺpec v profiles a messages)
--   [x] väzba na profiles / auth.users cez on delete cascade: žiadosti sú správy (kaskáda konverzácie)
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other) (aj ban)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/39_profile_albums_visibility.test.sql
--   [x] spätne kompatibilná: nové stĺpce majú default, get_profile/list_conversations/
--       share_album/unsend_message majú rovnakú signatúru
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Stĺpce
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column show_albums boolean not null default true;
comment on column public.profiles.show_albums is
  'Ukazovať súkromné albumy (zamknuté dlaždice) na profile. false = albumy sa dajú iba zdieľať v chate.';
grant update (show_albums) on public.profiles to authenticated;

alter table public.messages
  add column album_request_status text
    check (album_request_status in ('pending', 'closed'));
comment on column public.messages.album_request_status is
  'Žiadosť o prístup k albumom (iba RPC request_album_access). closed = zdieľané alebo potichu zavreté.';

-- Obsah: text / fotka / hlasovka / karta albumu / žiadosť o album; alebo zmazaná správa;
-- alebo zmiznutá jednorazová fotka. (Rozšírenie podmienky z 20261202194354.)
alter table public.messages drop constraint messages_content_check;
alter table public.messages add constraint messages_content_check check (
  (body is null or char_length(body) between 1 and 2000)
  and (album_expires_at is null or album_id is not null or album_revoked_at is not null)
  and (not view_once
       or (body is null and album_id is null and album_revoked_at is null and voice_path is null
           and album_request_status is null))
  and (
    (deleted_at is null
      and num_nonnulls(body, photo_path, voice_path,
                       coalesce(album_id::text, album_revoked_at::text),
                       album_request_status) = 1)
    or (deleted_at is not null
      and body is null and photo_path is null and voice_path is null
      and album_id is null and album_revoked_at is null and album_request_status is null)
    or (view_once and deleted_at is null and photo_path is null and voice_path is null
      and view_once_opened_at is not null)
  )
);

create index messages_album_request_idx on public.messages (conversation_id, sender_id, created_at)
  where album_request_status is not null;

-- Push: { "type": "album_request" } – bez mena a obsahu (CLAUDE.md, pravidlo 6).
alter table private.push_outbox drop constraint push_outbox_type_check;
alter table private.push_outbox add constraint push_outbox_type_check
  check (type in ('message', 'like', 'match', 'tap', 'verification', 'premium', 'album_request'));

-- -----------------------------------------------------------------------------
-- 2. Viditeľnosť albumov
-- -----------------------------------------------------------------------------

-- Albumy, ktoré smie volajúci vidieť na profile vlastníka: profil existuje, nie je inkognito,
-- má zapnuté show_albums, bez bloku/banu; album odomknutý (v limite vlastníka) a s aspoň
-- jednou odomknutou fotkou. Vlastník vidí svoje ako ostatní (náhľad).
create or replace function private.visible_albums_of(p_owner uuid)
returns table (album_id uuid, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.created_at
    from public.private_albums a
    join public.profiles p on p.id = a.user_id
   where auth.uid() is not null
     and a.user_id = p_owner
     and p.show_albums
     and (p.id = auth.uid() or (not p.is_incognito and not private.is_blocked_with(p.id)))
     and private.album_is_unlocked(a.id)
     and exists (
       select 1 from public.private_album_photos ph
        where ph.album_id = a.id and private.album_photo_unlocked(ph.id)
     );
$$;
revoke all on function private.visible_albums_of(uuid) from public, anon;
grant execute on function private.visible_albums_of(uuid) to authenticated;

-- Dlaždice albumov v detaile profilu. album_id, title, expires_at a photo_paths iba pri
-- aktívnom prístupe (has_album_access); inak iba počet fotiek. requested = volajúci poslal
-- tomuto človeku žiadosť za posledných 24 h (UI ukáže „Žiadosť odoslaná“).
create or replace function public.get_profile_albums(p_user_id uuid)
returns table (
  album_id uuid,
  title text,
  photo_count integer,
  has_access boolean,
  expires_at timestamptz,
  photo_paths text[],
  requested boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  asked boolean;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  asked := p_user_id <> uid and exists (
    select 1
      from public.messages m
      join public.conversations c on c.id = m.conversation_id
     where c.user_a = least(uid, p_user_id)
       and c.user_b = greatest(uid, p_user_id)
       and m.sender_id = uid
       and m.album_request_status is not null
       and m.created_at > now() - interval '24 hours'
  );

  return query
  select
    case when acc.ok then a.id end,
    case when acc.ok then a.title end,
    coalesce(array_length(paths.list, 1), 0),
    acc.ok,
    case when acc.ok then g.expires_at end,
    case when acc.ok then paths.list else '{}'::text[] end,
    asked
  from private.visible_albums_of(p_user_id) v
  join public.private_albums a on a.id = v.album_id
  cross join lateral (
    select p_user_id <> uid and private.has_album_access(a.id) as ok
  ) acc
  left join public.private_album_grants g
    on g.album_id = a.id and g.granted_to_user_id = uid
  cross join lateral (
    select coalesce(array_agg(ph.storage_path order by ph.position, ph.created_at, ph.id)
             filter (where private.album_photo_unlocked(ph.id)), '{}') as list
      from public.private_album_photos ph
     where ph.album_id = a.id
  ) paths
  -- Odomknuté najprv, potom od najstaršieho (rovnaké poradie ako limit).
  order by acc.ok desc, v.created_at, a.id;
end;
$$;
revoke all on function public.get_profile_albums(uuid) from public, anon;
grant execute on function public.get_profile_albums(uuid) to authenticated;

-- Odznak zámku v Okolí a Kartách: ktorí z požiadaných (max. 100) majú viditeľný album.
create or replace function public.users_with_albums(p_user_ids uuid[])
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_user_ids), 0) > 100 then
    raise exception 'too many ids' using errcode = '22023';
  end if;

  return query
  select u.id
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u(id)
   where u.id <> auth.uid()
     and exists (select 1 from private.visible_albums_of(u.id));
end;
$$;
revoke all on function public.users_with_albums(uuid[]) from public, anon;
grant execute on function public.users_with_albums(uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Žiadosť o prístup
-- -----------------------------------------------------------------------------

-- Pošle žiadosť (správu v chate) a vráti ID konverzácie. Jedna žiadosť tomu istému
-- človeku za 24 h (P0409), max. 20 žiadostí za hodinu, iba ak má viditeľný album,
-- ku ktorému volajúci ešte nemá prístup.
create or replace function public.request_album_access(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  conv_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = uid then
    raise exception 'invalid user' using errcode = '22023';
  end if;
  if private.is_blocked_with(p_user_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (
    select 1 from private.visible_albums_of(p_user_id) v
     where not private.has_album_access(v.album_id)
  ) then
    raise exception 'no album to request' using errcode = 'P0002';
  end if;

  conv_id := public.start_conversation(p_user_id);

  if exists (
    select 1 from public.messages m
     where m.conversation_id = conv_id
       and m.sender_id = uid
       and m.album_request_status is not null
       and m.created_at > now() - interval '24 hours'
  ) then
    raise exception 'already requested' using errcode = 'P0409';
  end if;

  perform private.check_rate_limit('album_request', 20, interval '1 hour');

  insert into public.messages (conversation_id, sender_id, album_request_status)
  values (conv_id, uid, 'pending');

  return conv_id;
end;
$$;
revoke all on function public.request_album_access(uuid) from public, anon;
grant execute on function public.request_album_access(uuid) to authenticated;

-- Vlastník (príjemca žiadosti) ju potichu zavrie. Žiadateľ vidí iba 'closed' – rovnako
-- ako po zdieľaní, takže odmietnutie sa nedá rozlíšiť.
create or replace function public.dismiss_album_request(p_message_id uuid)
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
     set album_request_status = 'closed'
    from public.conversations c
   where m.id = p_message_id
     and c.id = m.conversation_id
     and uid in (c.user_a, c.user_b)
     and m.sender_id <> uid
     and m.album_request_status = 'pending';
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.dismiss_album_request(uuid) from public, anon;
grant execute on function public.dismiss_album_request(uuid) to authenticated;

-- Zdieľanie albumu navyše zavrie otvorené žiadosti druhej strany (inak bez zmeny).
create or replace function public.share_album(
  p_conversation_id uuid,
  p_album_id uuid,
  p_duration text default 'forever'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  other uuid;
  expires timestamptz;
  message_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_duration is null or p_duration not in ('forever', '1h', '24h') then
    raise exception 'invalid duration' using errcode = '22023';
  end if;

  select case when c.user_a = uid then c.user_b else c.user_a end into other
    from public.conversations c
   where c.id = p_conversation_id and uid in (c.user_a, c.user_b);
  if other is null or private.is_blocked_with(other) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not private.owns_album(p_album_id) then
    raise exception 'album not found' using errcode = 'P0002';
  end if;
  if not private.album_is_unlocked(p_album_id) then
    raise exception 'album locked' using errcode = 'P0402';
  end if;
  if not exists (select 1 from public.private_album_photos ph where ph.album_id = p_album_id) then
    raise exception 'album empty' using errcode = '22023';
  end if;
  if p_duration <> 'forever' and not private.has_premium(uid) then
    raise exception 'premium required' using errcode = 'P0402';
  end if;

  perform private.check_rate_limit('share_album', 20, interval '1 hour');

  expires := case p_duration
    when '1h' then now() + interval '1 hour'
    when '24h' then now() + interval '24 hours'
  end;

  insert into public.private_album_grants (album_id, granted_to_user_id, granted_at, expires_at)
  values (p_album_id, other, now(), expires)
  on conflict (album_id, granted_to_user_id) do update
    set granted_at = excluded.granted_at, expires_at = excluded.expires_at;

  update public.messages m
     set album_revoked_at = now()
   where m.conversation_id = p_conversation_id
     and m.album_id = p_album_id
     and m.album_revoked_at is null;

  insert into public.messages (conversation_id, sender_id, album_id, album_expires_at)
  values (p_conversation_id, uid, p_album_id, expires)
  returning id into message_id;

  -- Zdieľanie vybaví otvorené žiadosti druhej strany v tejto konverzácii.
  update public.messages m
     set album_request_status = 'closed'
   where m.conversation_id = p_conversation_id
     and m.sender_id = other
     and m.album_request_status = 'pending';

  return message_id;
end;
$$;
revoke all on function public.share_album(uuid, uuid, text) from public, anon;
grant execute on function public.share_album(uuid, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Push, Unsend, zoznam konverzácií, get_profile
-- -----------------------------------------------------------------------------

-- Nová správa → upozorní druhého účastníka; žiadosť o album má vlastný typ.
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
    perform private.enqueue_push(
      recipient,
      case when new.album_request_status is not null then 'album_request' else 'message' end
    );
  end if;
  return null;
end;
$$;
revoke all on function private.push_on_message() from public, anon, authenticated;

-- Unsend (Prémium) vynuluje aj žiadosť o album.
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
         album_request_status = null,
         deleted_at = now()
   where m.id = p_message_id;
end;
$$;
revoke all on function public.unsend_message(uuid) from public, anon;
grant execute on function public.unsend_message(uuid) to authenticated;

-- Zoznam konverzácií: last_message_kind aj 'album_request'.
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
      when last_msg.album_request_status is not null then 'album_request'
      else 'album'
    end
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join lateral (
    select m.body, m.photo_path, m.voice_path, m.sender_id, m.view_once, m.deleted_at,
           m.album_request_status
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

-- get_profile: private_photos_count je 0, keď vlastník albumy na profile skryl.
create or replace function public.get_profile(p_user_id uuid)
returns table (
  id uuid,
  display_name text,
  age integer,
  bio text,
  height_cm smallint,
  distance_bucket_km smallint,
  photo_paths text[],
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  weight_kg smallint,
  penis_length_cm smallint,
  status_preset text,
  status_text text,
  can_tap boolean,
  is_verified boolean,
  prompts jsonb,
  private_photos_count integer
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
  if p_user_id <> uid and private.is_blocked_with(p_user_id) then
    return;
  end if;

  return query
  select
    p.id,
    p.display_name,
    extract(year from age(p.birth_date))::integer,
    p.bio,
    p.height_cm,
    case
      when p.hide_distance or p.id = uid then null
      else private.distance_bucket_km(extensions.st_distance(theirs.location, mine.location))
    end,
    coalesce(
      (select array_agg(ph.storage_path order by ph.position)
        from public.profile_photos ph where ph.user_id = p.id),
      '{}'::text[]
    ),
    private.is_online(p.last_active_at, p.is_incognito, p.hide_online),
    p.role,
    p.orientation,
    p.looking_for,
    p.weight_kg,
    p.penis_length_cm,
    case when p.status_expires_at > now() then p.status_preset end,
    case when p.status_expires_at > now() then p.status_text end,
    p.id <> uid and not exists (
      select 1 from public.taps t
      where t.sender_id = uid and t.receiver_id = p.id
        and t.created_at > now() - interval '24 hours'
    ),
    p.is_verified,
    p.prompts,
    case
      when p.id = uid or not p.show_albums then 0
      else (
        select count(*)::integer
          from public.private_album_photos ph
          join public.private_albums a on a.id = ph.album_id
         where a.user_id = p.id
           and private.album_photo_unlocked(ph.id)
           and not exists (
             select 1 from public.private_album_grants g
              where g.album_id = a.id
                and g.granted_to_user_id = uid
                and (g.expires_at is null or g.expires_at > now())
           )
      )
    end
  from public.profiles p
  left join private.user_locations theirs on theirs.user_id = p.id
  left join private.user_locations mine on mine.user_id = uid
  where p.id = p_user_id
    and (p.id = uid or not p.is_incognito);
end;
$$;
revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;
