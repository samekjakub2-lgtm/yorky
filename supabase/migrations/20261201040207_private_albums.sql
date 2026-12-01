-- =============================================================================
-- Yorky – súkromné albumy
--
-- 1. Tabuľky private_albums, private_album_photos, private_album_grants. Limity vynucuje
--    databáza (trigger + advisory lock): Free 1 album / 3 fotky, Prémium 3 albumy / 6 fotiek.
--    Po poklese z Prémia sa nič nemaže – nadlimitné albumy a fotky sú „zamknuté“
--    (grantee ich nevidí, nedajú sa zdieľať) a odomknú sa s Prémiom.
-- 2. Súkromný bucket album-photos (cesta "<user_id>/<album_id>/<uuid>.jpg", iba JPEG).
--    Súbor smie podpísať iba vlastník alebo používateľ s aktívnym grantom bez bloku/banu.
-- 3. Karta albumu v chate = správa s album_id (+ album_expires_at, album_revoked_at).
--    Zdieľa/odoberá iba RPC share_album / revoke_album_access; zmena karty príde cez
--    Realtime (UPDATE riadku messages). Klient nesmie album_* stĺpce zapisovať.
-- 4. Blok zmaže granty oboma smermi a deaktivuje karty; ban rieši private.is_blocked_with.
-- 5. list_conversations: nový stĺpec last_message_kind ('text' | 'photo' | 'album').
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nové tabuľky: enable row level security + politiky select/insert/update/delete
--       (chýbajúce politiky sú zámerné a okomentované)
--   [x] väzba na profiles cez on delete cascade (zmazanie účtu); súbory maže delete-user.ts
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/25_private_albums.test.sql
--   [x] spätne kompatibilné: stará appka posiela text/fotku ako doteraz, nové stĺpce
--       list_conversations sú na konci
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabuľky
-- -----------------------------------------------------------------------------

create table public.private_albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  created_at timestamptz not null default now()
);
create index private_albums_user_idx on public.private_albums (user_id, created_at, id);
alter table public.private_albums enable row level security;

create table public.private_album_photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.private_albums (id) on delete cascade,
  storage_path text not null unique,
  position smallint not null default 0 check (position between 0 and 5),
  created_at timestamptz not null default now(),
  unique (album_id, position)
);
alter table public.private_album_photos enable row level security;

create table public.private_album_grants (
  album_id uuid not null references public.private_albums (id) on delete cascade,
  granted_to_user_id uuid not null references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (album_id, granted_to_user_id)
);
create index private_album_grants_grantee_idx on public.private_album_grants (granted_to_user_id);
alter table public.private_album_grants enable row level security;

comment on table public.private_albums is
  'Súkromné albumy. Free 1 / Prémium 3 (trigger). Cudzí iba cez RPC get_shared_album.';
comment on table public.private_album_photos is
  'Fotky albumu v privátnom buckete album-photos ("<user_id>/<album_id>/<uuid>.jpg"). Free 3 / Prémium 6.';
comment on table public.private_album_grants is
  'Prístup k albumu (null expires_at = navždy). Zápis iba RPC share_album / revoke_album_access.';

-- Karta albumu v chate.
alter table public.messages
  add column album_id uuid references public.private_albums (id) on delete set null,
  add column album_expires_at timestamptz,
  add column album_revoked_at timestamptz;
create index messages_album_idx on public.messages (album_id) where album_id is not null;

comment on column public.messages.album_id is
  'Karta súkromného albumu (iba RPC share_album). Po zmazaní albumu null + album_revoked_at.';

-- Správa je práve jedno z: text, fotka, karta albumu (aktívna alebo ukončená).
alter table public.messages drop constraint messages_content_check;
alter table public.messages add constraint messages_content_check check (
  num_nonnulls(body, photo_path, coalesce(album_id::text, album_revoked_at::text)) = 1
  and (body is null or char_length(body) between 1 and 2000)
  and (album_expires_at is null or album_id is not null or album_revoked_at is not null)
);

-- Klient vkladá iba text alebo fotku; album_* stĺpce zapisuje iba RPC (security definer).
revoke insert on public.messages from authenticated;
grant insert (id, conversation_id, sender_id, body, photo_path, created_at)
  on public.messages to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Limity a pomocné funkcie
-- -----------------------------------------------------------------------------

create or replace function private.album_limit(uid uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.has_premium(uid) then 3 else 1 end;
$$;

create or replace function private.album_photo_limit(uid uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.has_premium(uid) then 6 else 3 end;
$$;

-- Je album v rámci limitu vlastníka? (najstaršie albumy majú prednosť)
create or replace function private.album_is_unlocked(p_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select ranked.rn <= private.album_limit(ranked.user_id)
      from (
        select a.id, a.user_id,
               row_number() over (order by a.created_at, a.id) as rn
          from public.private_albums a
         where a.user_id = (select a2.user_id from public.private_albums a2 where a2.id = p_album_id)
      ) ranked
     where ranked.id = p_album_id
  ), false);
$$;

-- Je fotka v odomknutom albume a v rámci limitu fotiek? (prvé podľa poradia)
create or replace function private.album_photo_unlocked(p_photo_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.album_is_unlocked(ranked.album_id)
           and ranked.rn <= private.album_photo_limit(ranked.user_id)
      from (
        select ph.id, ph.album_id, a.user_id,
               row_number() over (order by ph.position, ph.created_at, ph.id) as rn
          from public.private_album_photos ph
          join public.private_albums a on a.id = ph.album_id
         where ph.album_id = (select p2.album_id from public.private_album_photos p2 where p2.id = p_photo_id)
      ) ranked
     where ranked.id = p_photo_id
  ), false);
$$;

-- Má volajúci aktívny prístup k cudziemu albumu? (grant platí, bez bloku/banu, album odomknutý)
create or replace function private.has_album_access(p_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
      from public.private_album_grants g
      join public.private_albums a on a.id = g.album_id
     where g.album_id = p_album_id
       and g.granted_to_user_id = auth.uid()
       and (g.expires_at is null or g.expires_at > now())
       and not private.is_blocked_with(a.user_id)
       and private.album_is_unlocked(a.id)
  );
$$;

create or replace function private.owns_album(p_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.private_albums a where a.id = p_album_id and a.user_id = auth.uid()
  );
$$;

-- Album z cesty "<user_id>/<album_id>/<uuid>.jpg"; neplatná cesta = null (nie chyba pretypovania).
create or replace function private.album_photo_album(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    then substr(object_name, 38, 36)::uuid
  end
$$;

-- Smie volajúci podpísať súbor albumu? Vlastník, alebo aktívny grant a fotka je odomknutá.
create or replace function private.can_view_album_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1
      from public.private_album_photos ph
      join public.private_albums a on a.id = ph.album_id
     where ph.storage_path = object_name
       and (
         a.user_id = auth.uid()
         or (private.has_album_access(a.id) and private.album_photo_unlocked(ph.id))
       )
  );
$$;

revoke all on function private.album_limit(uuid) from public, anon;
revoke all on function private.album_photo_limit(uuid) from public, anon;
revoke all on function private.album_is_unlocked(uuid) from public, anon;
revoke all on function private.album_photo_unlocked(uuid) from public, anon;
revoke all on function private.has_album_access(uuid) from public, anon;
revoke all on function private.owns_album(uuid) from public, anon;
revoke all on function private.album_photo_album(text) from public, anon;
revoke all on function private.can_view_album_photo(text) from public, anon;
grant execute on function private.album_limit(uuid) to authenticated;
grant execute on function private.album_photo_limit(uuid) to authenticated;
grant execute on function private.album_is_unlocked(uuid) to authenticated;
grant execute on function private.album_photo_unlocked(uuid) to authenticated;
grant execute on function private.has_album_access(uuid) to authenticated;
grant execute on function private.owns_album(uuid) to authenticated;
grant execute on function private.album_photo_album(text) to authenticated;
grant execute on function private.can_view_album_photo(text) to authenticated;

-- Limit albumov (advisory lock: dva súbežné inserty limit neprekročia).
create or replace function private.check_album_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('private_albums:' || new.user_id::text, 0));
  if (select count(*) from public.private_albums a where a.user_id = new.user_id)
     >= private.album_limit(new.user_id) then
    raise exception 'album limit reached' using errcode = 'P0413';
  end if;
  new.title := btrim(new.title);
  new.created_at := now();
  return new;
end;
$$;
revoke all on function private.check_album_limit() from public, anon, authenticated;

create trigger private_albums_check_limit
  before insert on public.private_albums
  for each row execute function private.check_album_limit();

-- Limit fotiek, cesta a existencia súboru; pozíciu prideľuje server (prvý voľný slot).
create or replace function private.check_album_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
  free_slot smallint;
begin
  select a.user_id into owner_id from public.private_albums a where a.id = new.album_id;
  if owner_id is null then
    raise exception 'album not found' using errcode = 'P0002';
  end if;
  if private.album_photo_album(new.storage_path) is distinct from new.album_id
     or split_part(new.storage_path, '/', 1) <> owner_id::text then
    raise exception 'invalid album photo path' using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('private_album_photos:' || new.album_id::text, 0));
  if (select count(*) from public.private_album_photos ph where ph.album_id = new.album_id)
     >= private.album_photo_limit(owner_id) then
    raise exception 'album photo limit reached' using errcode = 'P0413';
  end if;

  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'album-photos' and o.name = new.storage_path
  ) then
    raise exception 'album photo not uploaded' using errcode = '23514';
  end if;

  select min(s.slot)::smallint into free_slot
    from generate_series(0, 5) as s (slot)
   where not exists (
     select 1 from public.private_album_photos ph
      where ph.album_id = new.album_id and ph.position = s.slot
   );
  new.position := free_slot;
  new.created_at := now();
  return new;
end;
$$;
revoke all on function private.check_album_photo() from public, anon, authenticated;

create trigger private_album_photos_check
  before insert on public.private_album_photos
  for each row execute function private.check_album_photo();

-- Zmazanie albumu ukončí jeho karty v chate (FK potom nastaví album_id na null).
create or replace function private.end_album_cards_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messages m
     set album_revoked_at = now()
   where m.album_id = old.id and m.album_revoked_at is null;
  return old;
end;
$$;
revoke all on function private.end_album_cards_on_delete() from public, anon, authenticated;

create trigger private_albums_end_cards
  before delete on public.private_albums
  for each row execute function private.end_album_cards_on_delete();

-- -----------------------------------------------------------------------------
-- 3. RLS a práva
-- -----------------------------------------------------------------------------

-- private_albums: vlastník priamo; cudzie albumy iba cez RPC get_shared_album.
create policy private_albums_select_own on public.private_albums
  for select to authenticated using (user_id = (select auth.uid()));
create policy private_albums_insert_own on public.private_albums
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy private_albums_update_own on public.private_albums
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy private_albums_delete_own on public.private_albums
  for delete to authenticated using (user_id = (select auth.uid()));

-- private_album_photos: vlastník albumu.
create policy private_album_photos_select_own on public.private_album_photos
  for select to authenticated using (private.owns_album(album_id));
create policy private_album_photos_insert_own on public.private_album_photos
  for insert to authenticated with check (private.owns_album(album_id));
-- update: zámerne bez politiky a grantu – poradie prideľuje server, fotka sa nemení.
create policy private_album_photos_delete_own on public.private_album_photos
  for delete to authenticated using (private.owns_album(album_id));

-- private_album_grants: vidí vlastník albumu aj príjemca (iba svoje riadky).
create policy private_album_grants_select on public.private_album_grants
  for select to authenticated
  using (granted_to_user_id = (select auth.uid()) or private.owns_album(album_id));
-- insert / update / delete: zámerne bez politiky a grantu – iba RPC share_album a
-- revoke_album_access (overia Prémium pre časovač, blok, konverzáciu a upravia karty).

revoke all on public.private_albums, public.private_album_photos, public.private_album_grants
  from anon, authenticated;
grant select, insert, delete on public.private_albums to authenticated;
grant update (title) on public.private_albums to authenticated;
grant select, insert, delete on public.private_album_photos to authenticated;
grant select on public.private_album_grants to authenticated;
grant select, insert, update, delete on
  public.private_albums, public.private_album_photos, public.private_album_grants
  to service_role;

-- -----------------------------------------------------------------------------
-- 4. Storage: bucket album-photos
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('album-photos', 'album-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy album_photos_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'album-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or private.can_view_album_photo(name)
    )
  );

create policy album_photos_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'album-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.owns_album(private.album_photo_album(name))
  );

-- update: zámerne žiadna politika – fotku albumu nikto neprepíše.

create policy album_photos_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'album-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- -----------------------------------------------------------------------------
-- 5. RPC
-- -----------------------------------------------------------------------------

-- Zdieľa album v konverzácii: upsert grantu, staršie karty albumu v konverzácii ukončí
-- a vloží novú kartu. p_duration: 'forever' | '1h' | '24h' (časovač iba s Prémiom).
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

  return message_id;
end;
$$;
revoke all on function public.share_album(uuid, uuid, text) from public, anon;
grant execute on function public.share_album(uuid, uuid, text) to authenticated;

-- Odoberie prístup k albumu a ukončí jeho karty v konverzácii s daným človekom.
create or replace function public.revoke_album_access(p_album_id uuid, p_user_id uuid)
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
  if not private.owns_album(p_album_id) then
    raise exception 'album not found' using errcode = 'P0002';
  end if;

  delete from public.private_album_grants g
   where g.album_id = p_album_id and g.granted_to_user_id = p_user_id;

  update public.messages m
     set album_revoked_at = now()
    from public.conversations c
   where m.conversation_id = c.id
     and c.user_a = least(uid, p_user_id)
     and c.user_b = greatest(uid, p_user_id)
     and m.album_id = p_album_id
     and m.album_revoked_at is null;
end;
$$;
revoke all on function public.revoke_album_access(uuid, uuid) from public, anon;
grant execute on function public.revoke_album_access(uuid, uuid) to authenticated;

-- Obsah karty albumu v chate. status: 'active' | 'expired' | 'revoked'.
-- Názov a cesty fotiek iba vlastníkovi alebo príjemcovi s aktívnym prístupom.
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
     and (m.album_id is not null or m.album_revoked_at is not null);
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
revoke all on function public.get_shared_album(uuid) from public, anon;
grant execute on function public.get_shared_album(uuid) to authenticated;

-- Komu som dal prístup k albumu (iba aktívne granty, bez blokovaných) – pre správu v Profile.
create or replace function public.list_album_grants(p_album_id uuid)
returns table (
  user_id uuid,
  display_name text,
  granted_at timestamptz,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not private.owns_album(p_album_id) then
    raise exception 'album not found' using errcode = 'P0002';
  end if;

  return query
  select p.id, p.display_name, g.granted_at, g.expires_at
    from public.private_album_grants g
    join public.profiles p on p.id = g.granted_to_user_id
   where g.album_id = p_album_id
     and (g.expires_at is null or g.expires_at > now())
     and not private.is_blocked_with(p.id)
   order by g.granted_at desc;
end;
$$;
revoke all on function public.list_album_grants(uuid) from public, anon;
grant execute on function public.list_album_grants(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Blokovanie: granty oboma smermi preč, karty v ich konverzácii ukončené
-- -----------------------------------------------------------------------------

create or replace function private.cleanup_albums_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.private_album_grants g
   using public.private_albums a
   where a.id = g.album_id
     and ((a.user_id = new.blocker_id and g.granted_to_user_id = new.blocked_id)
       or (a.user_id = new.blocked_id and g.granted_to_user_id = new.blocker_id));

  update public.messages m
     set album_revoked_at = now()
    from public.conversations c
   where m.conversation_id = c.id
     and c.user_a = least(new.blocker_id, new.blocked_id)
     and c.user_b = greatest(new.blocker_id, new.blocked_id)
     and m.album_id is not null
     and m.album_revoked_at is null;
  return new;
end;
$$;
revoke all on function private.cleanup_albums_on_block() from public, anon, authenticated;

create trigger blocks_cleanup_albums after insert on public.blocks
  for each row execute function private.cleanup_albums_on_block();

-- Vypršané granty netreba držať (prístup aj tak nedávajú) – čistenie raz za hodinu.
create or replace function private.purge_expired_album_grants()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.private_album_grants where expires_at is not null and expires_at <= now();
$$;
revoke all on function private.purge_expired_album_grants() from public, anon, authenticated;

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule(
        'yorky-album-grants-purge',
        '41 * * * *',
        'select private.purge_expired_album_grants();'
      )
    $sql$;
  end if;
end;
$do$;

-- -----------------------------------------------------------------------------
-- 7. list_conversations + last_message_kind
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
    coalesce(last_msg.photo_path is not null, false),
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
      when last_msg.photo_path is not null then 'photo'
      when last_msg.body is not null then 'text'
      else 'album'
    end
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
