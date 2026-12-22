-- =============================================================================
-- Yorky – limit na otváranie profilov, výkon RLS, indexy, uvoľnenie push endpointu
--
-- 1. get_profile a get_profile_albums majú limit proti hromadnému sťahovaniu profilov
--    (30/min, 300/hod, 1000/deň; účet do 24 h 15/min, 60/hod, 200/deň). Vlastný profil sa
--    nepočíta. Dátum vzniku profilu nastavuje server – klient by ním obišiel limity nových účtov.
-- 2. RLS: auth.uid() → (select auth.uid()), aby sa vyhodnotilo raz na dotaz, nie na riadok.
--    Podmienky prístupu sa nemenia (Supabase Advisor auth_rls_initplan + rovnaké prípady v Storage).
-- 3. Indexy na cudzích kľúčoch (Advisor unindexed_foreign_keys).
-- 4. release_push_endpoint: nový človek na zdieľanom zariadení zmaže odber predchádzajúceho
--    účtu hneď po prihlásení (save_push_subscription ho prevezme až s hotovým profilom).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] blokovanie: get_profile a get_profile_albums bez zmeny logiky
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test supabase/tests/44_profile_limits_rls_push.test.sql
--   [x] spätne kompatibilná: rovnaké argumenty aj návratové stĺpce RPC
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Limit na otvorenie cudzieho profilu
-- -----------------------------------------------------------------------------

-- profiles má tabuľkový INSERT pre authenticated → vek účtu si nikto nesmie vymyslieť.
create or replace function private.profiles_created_at_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    new.created_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.profiles_created_at_on_insert() from public, anon, authenticated;

create trigger profiles_created_at_on_insert before insert on public.profiles
  for each row execute function private.profiles_created_at_on_insert();

-- Účet bez profilu alebo s profilom mladším ako 24 h má prísnejší limit.
create or replace function private.check_profile_open_limit(p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  established boolean;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  established := exists (
    select 1 from public.profiles p
     where p.id = uid and p.created_at <= now() - interval '24 hours'
  );
  perform private.check_rate_limit(p_action || '_minute',
    case when established then 30 else 15 end, interval '1 minute');
  perform private.check_rate_limit(p_action || '_hour',
    case when established then 300 else 60 end, interval '1 hour');
  perform private.check_rate_limit(p_action || '_day',
    case when established then 1000 else 200 end, interval '24 hours');
end;
$$;
revoke all on function private.check_profile_open_limit(text) from public, anon, authenticated;

-- VOLATILE: počítadlo zapisuje (stable RPC spúšťa PostgREST v transakcii iba na čítanie).
-- Limit sa počíta aj pri zablokovanom či neexistujúcom profile, aby sa nedali skúšať ID.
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
  if p_user_id is distinct from uid then
    perform private.check_profile_open_limit('profile_open');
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
volatile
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

  if p_user_id is distinct from uid then
    perform private.check_profile_open_limit('profile_albums');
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

-- -----------------------------------------------------------------------------
-- 2. RLS: auth.uid() raz na dotaz
-- -----------------------------------------------------------------------------

alter policy blocks_select_own on public.blocks
  using (blocker_id = (select auth.uid()));

alter policy blocks_insert_own on public.blocks
  with check (blocker_id = (select auth.uid()));

alter policy blocks_delete_own on public.blocks
  using (blocker_id = (select auth.uid()));

alter policy entitlements_select_own on public.entitlements
  using (user_id = (select auth.uid()));

alter policy likes_select_outgoing on public.likes
  using (liker_id = (select auth.uid()));

alter policy likes_select_incoming_premium on public.likes
  using (
    likee_id = (select auth.uid())
    and private.has_premium((select auth.uid()))
    and not private.is_blocked_with(liker_id)
  );

alter policy likes_delete_own on public.likes
  using (liker_id = (select auth.uid()));

alter policy matches_select_member on public.matches
  using (
    ((select auth.uid()) = user_a or (select auth.uid()) = user_b)
    and not private.is_blocked_with(case when user_a = (select auth.uid()) then user_b else user_a end)
  );

alter policy messages_insert_member on public.messages
  with check (sender_id = (select auth.uid()) and private.is_conversation_member(conversation_id));

alter policy messages_update_recipient on public.messages
  using (sender_id <> (select auth.uid()) and private.is_conversation_member(conversation_id))
  with check (sender_id <> (select auth.uid()) and private.is_conversation_member(conversation_id));

alter policy profile_photos_select_own on public.profile_photos
  using (user_id = (select auth.uid()));

alter policy profile_photos_insert_own on public.profile_photos
  with check (user_id = (select auth.uid()) and storage_path like (select auth.uid())::text || '/%');

alter policy profile_photos_update_own on public.profile_photos
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy profile_photos_delete_own on public.profile_photos
  using (user_id = (select auth.uid()));

alter policy profiles_select_own on public.profiles
  using (id = (select auth.uid()));

alter policy profiles_insert_own on public.profiles
  with check (id = (select auth.uid()));

alter policy profiles_update_own on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

alter policy push_subscriptions_select_own on public.push_subscriptions
  using (user_id = (select auth.uid()));

alter policy push_subscriptions_insert_own on public.push_subscriptions
  with check (user_id = (select auth.uid()));

alter policy push_subscriptions_delete_own on public.push_subscriptions
  using (user_id = (select auth.uid()));

alter policy reports_select_own on public.reports
  using (reporter_id = (select auth.uid()));

alter policy reports_insert_own on public.reports
  with check (reporter_id = (select auth.uid()) and not private.am_i_banned());

alter policy subscriptions_select_own on public.subscriptions
  using (user_id = (select auth.uid()));

-- Storage (Advisor schému storage nehlási).
alter policy profile_photos_storage_insert on storage.objects
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

alter policy profile_photos_storage_delete on storage.objects
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

alter policy chat_photos_storage_insert on storage.objects
  with check (
    bucket_id = 'chat-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.is_conversation_member(private.chat_photo_conversation(name))
  );

alter policy chat_photos_storage_delete on storage.objects
  using (
    bucket_id = 'chat-photos'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and not private.chat_photo_in_use(name)
  );

-- -----------------------------------------------------------------------------
-- 3. Indexy na cudzích kľúčoch
-- -----------------------------------------------------------------------------

create index messages_sender_idx on public.messages (sender_id);
create index reports_reporter_idx on public.reports (reporter_id);
create index reports_resolved_by_idx on public.reports (resolved_by);
create index reports_album_idx on public.reports (album_id);
create index reports_story_idx on public.reports (story_id);

-- -----------------------------------------------------------------------------
-- 4. Push endpoint patrí iba prihlásenému účtu
-- -----------------------------------------------------------------------------

-- Endpoint pozná iba prehliadač, ktorému patrí. Nič nevracia, aby neprezradil iný účet.
create or replace function public.release_push_endpoint(p_endpoint text)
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
  perform private.check_rate_limit('push_release', 60, interval '1 hour');
  delete from public.push_subscriptions s where s.endpoint = p_endpoint and s.user_id <> uid;
end;
$$;
revoke all on function public.release_push_endpoint(text) from public, anon;
grant execute on function public.release_push_endpoint(text) to authenticated;
