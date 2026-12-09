-- =============================================================================
-- Yorky – kontrola súkromných albumov v admin paneli (v2.6)
--
-- 1. Správca (rola admin) smie pozrieť súkromné albumy ktoréhokoľvek používateľa, moderátor
--    iba v rámci nahlásenia toho používateľa. Každé zobrazenie vyžaduje dôvod a zapíše sa
--    do auditu (album_view – počty, nikdy cesty ani názvy). Súbory podpíše server cez
--    service_role až po úspešnej RPC; Storage politiky sa nemenia.
-- 2. admin_delete_album_photo / admin_delete_album – súbory zmaže fronta storage_purge_queue
--    (existujúci trigger private_album_photos_purge, aj pri kaskáde z albumu).
-- 3. Nahlásenie môže odkázať na album (reports.album_id) a má nový dôvod illegal_content.
--    Album musí patriť nahlásenému a nahlasujúci ho musel vidieť (aktívny prístup alebo
--    karta albumu, ktorú mu nahlásený poslal v chate).
-- Jednorazové fotky ani obsah chatu správca nevidí.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [-] nová tabuľka: žiadna (nový stĺpec reports.album_id, on delete set null)
--   [x] väzba na profiles / auth.users: album sa maže s profilom, odkaz v nahlásení sa vynuluje
--   [x] blokovanie: admin RPC sú mimo bežných používateľov; nahlásenie albumu blok nerieši
--       (nahlásiť smie aj zablokovaný, rovnako ako profil)
--   [x] security definer funkcie: require_staff (rola + aal2) a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/41_admin_album_review.test.sql
--   [x] migrácia je spätne kompatibilná s bežiacou verziou aplikácie (nová hodnota enumu,
--       nový nullable stĺpec, iba nové funkcie)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Nahlásenie albumu
-- -----------------------------------------------------------------------------

-- Novú hodnotu v tej istej transakcii nepoužívame (Postgres to nedovolí).
alter type public.report_reason add value if not exists 'illegal_content';

alter table public.reports
  add column album_id uuid references public.private_albums (id) on delete set null;
grant select (album_id) on public.reports to authenticated;
grant insert (album_id) on public.reports to authenticated;

comment on column public.reports.album_id is
  'Nahlásený súkromný album (musí patriť nahlásenému a nahlasujúci ho musel vidieť).';

-- Album musí patriť nahlásenému a nahlasujúci k nemu musí mať prístup: aktívny grant
-- alebo kartu albumu od nahláseného v spoločnom chate (aj keď prístup medzitým vypršal).
create or replace function private.check_report_album()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.private_albums a
                  where a.id = new.album_id and a.user_id = new.reported_id) then
    raise exception 'album does not belong to reported user' using errcode = '22023';
  end if;
  if not (
    exists (select 1 from public.private_album_grants g
             where g.album_id = new.album_id and g.granted_to_user_id = new.reporter_id)
    or exists (select 1
                 from public.messages m
                 join public.conversations c on c.id = m.conversation_id
                where m.album_id = new.album_id
                  and m.sender_id = new.reported_id
                  and new.reporter_id in (c.user_a, c.user_b))
  ) then
    raise exception 'album not visible to reporter' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.check_report_album() from public, anon, authenticated;

create trigger reports_check_album
  before insert on public.reports
  for each row when (new.album_id is not null)
  execute function private.check_report_album();

-- -----------------------------------------------------------------------------
-- 2. Oprávnenie na kontrolu albumov
-- -----------------------------------------------------------------------------

-- Admin smie vždy, moderátor iba s nahlásením tohto používateľa. Ak je nahlásenie
-- uvedené, musí patriť tomuto používateľovi (aj u admina – audit nesmie klamať).
create or replace function private.require_album_review(p_user_id uuid, p_report_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := private.require_staff('moderator');
begin
  if p_report_id is not null
     and not exists (select 1 from public.reports rp
                      where rp.id = p_report_id and rp.reported_id = p_user_id) then
    raise exception 'report does not match user' using errcode = '22023';
  end if;
  if r <> 'admin' and p_report_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return r;
end;
$$;
revoke all on function private.require_album_review(uuid, uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Admin RPC
-- -----------------------------------------------------------------------------

-- Iba počty (nie obsah) – panel podľa nich ukáže sekciu albumov. reported_album = nahlásenie
-- odkazuje na album, ktorý ešte existuje.
create or replace function public.admin_user_album_summary(
  p_user_id uuid,
  p_report_id uuid default null
)
returns table (album_count integer, photo_count integer, reported_album boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select
    (select count(*)::integer from public.private_albums a where a.user_id = p_user_id),
    (select count(*)::integer
       from public.private_album_photos ph
       join public.private_albums a on a.id = ph.album_id
      where a.user_id = p_user_id),
    exists (select 1
              from public.reports rp
              join public.private_albums a on a.id = rp.album_id
             where rp.id = p_report_id and rp.reported_id = p_user_id and a.user_id = p_user_id);
end;
$$;

-- Albumy a ich fotky (riadok na fotku; prázdny album = jeden riadok bez fotky). Komu bol album
-- zdieľaný, sa nevracia – iba počet aktívnych prístupov.
create or replace function public.admin_list_user_albums(
  p_user_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns table (
  album_id uuid,
  title text,
  created_at timestamptz,
  grant_count integer,
  is_reported boolean,
  photo_id uuid,
  storage_path text,
  photo_position smallint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r text;
  reported uuid;
  albums integer;
  photos integer;
begin
  perform private.require_album_review(p_user_id, p_report_id);
  r := private.require_reason(p_reason);
  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  select rp.album_id into reported from public.reports rp where rp.id = p_report_id;
  select count(*)::integer into albums from public.private_albums a where a.user_id = p_user_id;
  select count(*)::integer into photos
    from public.private_album_photos ph
    join public.private_albums a on a.id = ph.album_id
   where a.user_id = p_user_id;

  perform private.audit('album_view', p_user_id, p_report_id, r,
    jsonb_build_object('albums', albums, 'photos', photos));

  return query
  select a.id, a.title, a.created_at,
         (select count(*)::integer from public.private_album_grants g
           where g.album_id = a.id and (g.expires_at is null or g.expires_at > now())),
         a.id is not distinct from reported,
         ph.id, ph.storage_path, ph.position
    from public.private_albums a
    left join public.private_album_photos ph on ph.album_id = a.id
   where a.user_id = p_user_id
   order by (a.id is not distinct from reported) desc, a.created_at, a.id, ph.position;
end;
$$;

create or replace function public.admin_delete_album_photo(
  p_photo_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r text;
  owner uuid;
  album uuid;
begin
  perform private.require_staff('moderator');
  select a.user_id, a.id into owner, album
    from public.private_album_photos ph
    join public.private_albums a on a.id = ph.album_id
   where ph.id = p_photo_id;
  if owner is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.require_album_review(owner, p_report_id);
  r := private.require_reason(p_reason);

  delete from public.private_album_photos ph where ph.id = p_photo_id;
  perform private.audit('album_photo_delete', owner, p_report_id, r,
    jsonb_build_object('album_id', album));
end;
$$;

create or replace function public.admin_delete_album(
  p_album_id uuid,
  p_reason text,
  p_report_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r text;
  owner uuid;
  photos integer;
begin
  perform private.require_staff('moderator');
  select a.user_id into owner from public.private_albums a where a.id = p_album_id;
  if owner is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.require_album_review(owner, p_report_id);
  r := private.require_reason(p_reason);

  select count(*)::integer into photos
    from public.private_album_photos ph where ph.album_id = p_album_id;
  -- Fotky zmizne kaskáda; ich súbory zaradí do fronty trigger private_album_photos_purge.
  delete from public.private_albums a where a.id = p_album_id;
  perform private.audit('album_delete', owner, p_report_id, r,
    jsonb_build_object('album_id', p_album_id, 'photos', photos));
end;
$$;

revoke all on function public.admin_user_album_summary(uuid, uuid) from public, anon;
revoke all on function public.admin_list_user_albums(uuid, text, uuid) from public, anon;
revoke all on function public.admin_delete_album_photo(uuid, text, uuid) from public, anon;
revoke all on function public.admin_delete_album(uuid, text, uuid) from public, anon;
grant execute on function public.admin_user_album_summary(uuid, uuid) to authenticated;
grant execute on function public.admin_list_user_albums(uuid, text, uuid) to authenticated;
grant execute on function public.admin_delete_album_photo(uuid, text, uuid) to authenticated;
grant execute on function public.admin_delete_album(uuid, text, uuid) to authenticated;
