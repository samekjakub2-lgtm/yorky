-- =============================================================================
-- Yorky – vlastné príbehy (Stories) v Okolí
--
-- Príbeh = fotka (JPEG v privátnom buckete `stories`) + voliteľný text do 120 znakov, viditeľný
-- 24 hodín ľuďom, ktorí autora vidia v Okolí (do 100 km, bez bloku a banu oboma smermi, autor
-- nie je inkognito). Potom sa riadok aj súbor natrvalo zmažú (pg_cron každých 15 min →
-- storage_purge_queue). Autor vidí iba počet zobrazení; inkognito divák sa nezapočíta.
-- Nahlásenie môže odkázať na príbeh (reports.story_id), moderátor ho vidí a zmaže cez admin RPC.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nové tabuľky: public.stories (RLS, select/delete vlastník, insert iba RPC, update nikto),
--       private.story_views (RLS, bez grantov klientom – iba RPC)
--   [x] väzba na profiles cez on delete cascade (zmazanie účtu); súbory maže delete-user.ts
--   [x] blokovanie a ban oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() / require_staff a set search_path = ''
--   [x] žiadne stĺpce s polohou ani časom vzniku/aktivity v návratových hodnotách verejných RPC
--   [x] pgTAP test v supabase/tests/33_stories.test.sql
--   [x] spätne kompatibilná: iba nové objekty + nový nullable stĺpec reports.story_id
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabuľky
-- -----------------------------------------------------------------------------

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  photo_path text not null unique,
  caption text check (caption is null or char_length(caption) between 1 and 120),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check (expires_at > created_at)
);
create index stories_user_idx on public.stories (user_id, created_at);
create index stories_expires_idx on public.stories (expires_at);
alter table public.stories enable row level security;

create policy "stories: select own" on public.stories
  for select to authenticated
  using (user_id = (select auth.uid()));
-- insert: zámerne bez politiky a grantu – iba RPC create_story (cesta, súbor, limity, inkognito).
-- update: zámerne bez politiky a grantu – príbeh sa nemení, iba zmaže.
create policy "stories: delete own" on public.stories
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.stories from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant select, insert, update, delete on public.stories to service_role;

comment on table public.stories is
  'Príbehy (24 h). Cudzie iba cez RPC nearby_stories; po expirácii maže pg_cron yorky-stories-purge.';

create table private.story_views (
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index story_views_viewer_idx on private.story_views (viewer_id);
alter table private.story_views enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Zapisuje mark_story_viewed, číta nearby_stories
-- (vlastné „pozreté“) a my_stories (iba počet).
revoke all on private.story_views from public, anon, authenticated;
grant select, insert, update, delete on private.story_views to service_role;

-- -----------------------------------------------------------------------------
-- 2. Kto vidí príbehy koho (rovnaké publikum ako Okolie)
-- -----------------------------------------------------------------------------

-- Volajúci vidí príbehy autora: vlastné vždy; cudzie iba ak autor nie je inkognito, nie je medzi
-- nimi blok ani ban (oboma smermi) a obaja majú polohu do 100 km (ako nearby_profiles).
create or replace function private.can_see_stories_of(p_author uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (
      p_author = auth.uid()
      or (
        not private.is_blocked_with(p_author)
        and exists (select 1 from public.profiles p where p.id = p_author and not p.is_incognito)
        and exists (
          select 1
            from private.user_locations mine
            join private.user_locations theirs on theirs.user_id = p_author
           where mine.user_id = auth.uid()
             and extensions.st_dwithin(theirs.location, mine.location, 100000)
        )
      )
    );
$$;
revoke all on function private.can_see_stories_of(uuid) from public, anon;
grant execute on function private.can_see_stories_of(uuid) to authenticated;

-- Súbor príbehu: vlastník vždy (aj počas nahrávania); ostatní iba kým je príbeh aktívny.
create or replace function private.can_view_story_file(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (
      (storage.foldername(object_name))[1] = auth.uid()::text
      or exists (
        select 1 from public.stories s
         where s.photo_path = object_name
           and s.expires_at > now()
           and private.can_see_stories_of(s.user_id)
      )
    );
$$;
revoke all on function private.can_view_story_file(text) from public, anon;
grant execute on function private.can_view_story_file(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Storage: bucket stories, cesta "<user_id>/<uuid>.jpg"
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stories', 'stories', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy stories_storage_select on storage.objects
  for select to authenticated
  using (bucket_id = 'stories' and private.can_view_story_file(name));

create policy stories_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'stories'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- update: zámerne žiadna politika – súbor príbehu nikto neprepíše.

-- Vlastník smie zmazať svoj súbor (napr. sirotu po neúspešnom zdieľaní); zvyšok maže purge-storage.
create policy stories_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Fronta mazania pozná nový bucket.
alter table private.storage_purge_queue drop constraint storage_purge_queue_bucket_check;
alter table private.storage_purge_queue add constraint storage_purge_queue_bucket_check
  check (bucket in ('chat-photos', 'chat-voice', 'album-photos', 'profile-photos',
                    'verification-selfies', 'stories'));

-- Zmazaný príbeh (vlastník, expirácia, moderátor, zmazanie účtu) → súbor do fronty.
create or replace function private.purge_story_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enqueue_storage_purge('stories', old.photo_path);
  return old;
end;
$$;
revoke all on function private.purge_story_photo() from public, anon, authenticated;

create trigger stories_purge_photo
  after delete on public.stories
  for each row execute function private.purge_story_photo();

-- -----------------------------------------------------------------------------
-- 4. RPC
-- -----------------------------------------------------------------------------

-- Pridá príbeh. Chyby: 42501 neprihlásený/zabanovaný, P0403 inkognito, 22023 zlá cesta/text,
-- P0002 súbor neexistuje, P0409 už 3 aktívne, P0429 viac ako 10 za 24 h.
create or replace function public.create_story(p_photo_path text, p_caption text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  caption text := nullif(btrim(p_caption), '');
  new_id uuid;
begin
  if uid is null or private.is_banned(uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.is_incognito) then
    raise exception 'incognito' using errcode = 'P0403';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then
    raise exception 'no profile' using errcode = '42501';
  end if;
  if p_photo_path is null
     or p_photo_path !~ ('^' || uid::text
        || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') then
    raise exception 'invalid path' using errcode = '22023';
  end if;
  if caption is not null and char_length(caption) > 120 then
    raise exception 'caption too long' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o
                  where o.bucket_id = 'stories' and o.name = p_photo_path) then
    raise exception 'file not found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.stories s
       where s.user_id = uid and s.expires_at > now()) >= 3 then
    raise exception 'too many active stories' using errcode = 'P0409';
  end if;

  perform private.check_rate_limit('story_create', 10, interval '24 hours');

  insert into public.stories (user_id, photo_path, caption)
  values (uid, p_photo_path, caption)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_story(text, text) from public, anon;
grant execute on function public.create_story(text, text) to authenticated;

-- Aktívne príbehy ľudí z Okolia (+ moje), po jednom riadku na príbeh. Poradie: moje, potom autori
-- s nepozretým príbehom, potom podľa pásma; v rámci autora od najstaršieho. Nikdy nevracia čas
-- vzniku, aktivity ani polohu – iba pásmo (null pri skrytej vzdialenosti a pri mojich).
create or replace function public.nearby_stories()
returns table (
  story_id uuid,
  user_id uuid,
  display_name text,
  age integer,
  avatar_path text,
  is_verified boolean,
  distance_bucket_km smallint,
  photo_path text,
  caption text,
  seen boolean,
  is_mine boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_location extensions.geography;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('stories', 30, interval '1 minute');

  if private.is_banned(uid) then
    return;
  end if;
  select l.location into my_location from private.user_locations l where l.user_id = uid;

  return query
  with visible as (
    select
      s.id,
      s.user_id,
      s.photo_path,
      s.caption,
      s.created_at,
      s.user_id = uid as mine,
      case when s.user_id = uid then null
           else private.distance_bucket_km(extensions.st_distance(l.location, my_location)) end as bucket,
      p.hide_distance,
      p.display_name,
      extract(year from age(p.birth_date))::integer as age,
      p.is_verified,
      s.user_id = uid
        or exists (select 1 from private.story_views v where v.story_id = s.id and v.viewer_id = uid) as seen
    from public.stories s
    join public.profiles p on p.id = s.user_id
    left join private.user_locations l on l.user_id = s.user_id
    where s.expires_at > now()
      and (
        s.user_id = uid
        or (
          my_location is not null
          and l.location is not null
          and not p.is_incognito
          and extensions.st_dwithin(l.location, my_location, 100000)
          and not exists (select 1 from private.user_bans ub where ub.user_id = s.user_id)
          and not exists (
            select 1 from public.blocks b
             where (b.blocker_id = uid and b.blocked_id = s.user_id)
                or (b.blocker_id = s.user_id and b.blocked_id = uid)
          )
        )
      )
  ),
  ranked as (
    select v.*,
           bool_and(v.seen) over (partition by v.user_id) as all_seen
      from visible v
  )
  select
    r.id,
    r.user_id,
    r.display_name,
    r.age,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = r.user_id order by ph.position limit 1),
    r.is_verified,
    case when r.hide_distance then null else r.bucket end,
    r.photo_path,
    r.caption,
    r.seen,
    r.mine
  from ranked r
  order by r.mine desc, r.all_seen, r.bucket nulls last, r.user_id, r.created_at
  limit 150;
end;
$$;
revoke all on function public.nearby_stories() from public, anon;
grant execute on function public.nearby_stories() to authenticated;

-- Zapíše zobrazenie. Vlastný príbeh a inkognito divák = nič. Príbeh, ktorý volajúci nevidí = P0002.
create or replace function public.mark_story_viewed(p_story_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  author uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select s.user_id into author from public.stories s
   where s.id = p_story_id and s.expires_at > now();
  if author is null or not private.can_see_stories_of(author) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if author = uid
     or exists (select 1 from public.profiles p where p.id = uid and p.is_incognito) then
    return;
  end if;
  perform private.check_rate_limit('story_view', 300, interval '10 minutes');
  insert into private.story_views (story_id, viewer_id)
  values (p_story_id, uid)
  on conflict do nothing;
end;
$$;
revoke all on function public.mark_story_viewed(uuid) from public, anon;
grant execute on function public.mark_story_viewed(uuid) to authenticated;

-- Moje aktívne príbehy s počtom zobrazení (bez mien divákov) a zostávajúcimi hodinami (zaokrúhlené hore).
create or replace function public.my_stories()
returns table (
  id uuid,
  photo_path text,
  caption text,
  created_at timestamptz,
  hours_left integer,
  view_count integer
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
  select s.id, s.photo_path, s.caption, s.created_at,
         greatest(1, ceil(extract(epoch from (s.expires_at - now())) / 3600))::integer,
         (select count(*)::integer from private.story_views v where v.story_id = s.id)
    from public.stories s
   where s.user_id = uid and s.expires_at > now()
   order by s.created_at;
end;
$$;
revoke all on function public.my_stories() from public, anon;
grant execute on function public.my_stories() to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Nahlásenie príbehu + moderácia
-- -----------------------------------------------------------------------------

alter table public.reports
  add column story_id uuid references public.stories (id) on delete set null;
grant select (story_id) on public.reports to authenticated;
grant insert (story_id) on public.reports to authenticated;

-- Odkaz na príbeh musí patriť nahlásenému (nedá sa „pripnúť“ cudzí príbeh).
create or replace function private.check_report_story()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.stories s
                  where s.id = new.story_id and s.user_id = new.reported_id) then
    raise exception 'story does not belong to reported user' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.check_report_story() from public, anon, authenticated;

create trigger reports_check_story
  before insert on public.reports
  for each row when (new.story_id is not null)
  execute function private.check_report_story();

-- Detail príbehu pre moderátora (súbor podpíše server cez service_role až po tejto RPC).
create or replace function public.admin_get_story(p_story_id uuid)
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  photo_path text,
  caption text,
  created_at timestamptz,
  expires_at timestamptz,
  view_count integer
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  perform private.require_staff('moderator');
  select s.user_id into target from public.stories s where s.id = p_story_id;
  if target is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.audit('story_view', target, null, null, jsonb_build_object('story_id', p_story_id));

  return query
  select s.id, s.user_id, p.display_name, s.photo_path, s.caption, s.created_at, s.expires_at,
         (select count(*)::integer from private.story_views v where v.story_id = s.id)
    from public.stories s
    join public.profiles p on p.id = s.user_id
   where s.id = p_story_id;
end;
$$;
revoke all on function public.admin_get_story(uuid) from public, anon;
grant execute on function public.admin_get_story(uuid) to authenticated;

-- Príbeh, na ktorý odkazuje nahlásenie (0 riadkov, ak odkaz chýba alebo príbeh už zmizol).
create or replace function public.admin_report_story(p_report_id uuid)
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  photo_path text,
  caption text,
  created_at timestamptz,
  expires_at timestamptz,
  view_count integer
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  story uuid;
begin
  perform private.require_staff('moderator');
  select r.story_id into story from public.reports r where r.id = p_report_id;
  if story is null then
    return;
  end if;
  return query select * from public.admin_get_story(story);
end;
$$;
revoke all on function public.admin_report_story(uuid) from public, anon;
grant execute on function public.admin_report_story(uuid) to authenticated;

create or replace function public.admin_delete_story(p_story_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  reason text := nullif(btrim(p_reason), '');
begin
  perform private.require_staff('moderator');
  if reason is null or char_length(reason) > 500 then
    raise exception 'reason required' using errcode = '22023';
  end if;
  delete from public.stories s where s.id = p_story_id returning s.user_id into target;
  if target is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.audit('story_delete', target, null, reason, jsonb_build_object('story_id', p_story_id));
end;
$$;
revoke all on function public.admin_delete_story(uuid, text) from public, anon;
grant execute on function public.admin_delete_story(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Upratovanie po 24 h
-- -----------------------------------------------------------------------------

create or replace function private.purge_expired_stories()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.stories s where s.expires_at <= now();
$$;
revoke all on function private.purge_expired_stories() from public, anon, authenticated;

-- Každých 15 minút. Súbory zmaže purge-storage (trigger stories_purge_photo → fronta).
-- pg_cron je v Supabase k dispozícii; v lokálnych testoch nie je – preskočí sa.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule('yorky-stories-purge', '*/15 * * * *', 'select private.purge_expired_stories();')
    $sql$;
  end if;
end;
$do$;
