-- =============================================================================
-- Yorky – manuálne overenie profilu (odznak „Overený“)
--
-- 1. profiles.is_verified / verified_at / verified_photo_ids – mení iba server (admin RPC,
--    trigger pri mazaní fotiek). INSERT profilu ich vynuluje (profiles má tabuľkový INSERT).
-- 2. Server pridelí náhodné gesto (private.verification_challenges, 30 min), používateľ
--    nahrá selfie do súkromného bucketu verification-selfies (iba INSERT, žiadne čítanie
--    pre nikoho z klientov) a odošle žiadosť (public.verification_requests).
-- 3. Moderátor (require_staff + aal2) schváli/zamietne; selfie ide v tej istej transakcii
--    do fronty private.storage_purge_queue (purge-storage ju hneď zmaže), cesta sa vynuluje.
-- 4. Odznak zmizne, keď používateľ nemá žiadnu fotku alebo už nemá žiadnu z fotiek, ktoré
--    moderátor videl pri schválení. Storage UPDATE politika na profile-photos sa ruší
--    (prepísanie súboru by obišlo kontrolu).
-- 5. Okolie (nearby_profiles/discover_nearby) a get_profile vracajú is_verified.
-- 6. Upratovanie (pg_cron každú hodinu): osirelé selfie > 1 h, čakajúce žiadosti > 14 dní,
--    uzavreté žiadosti > 12 mesiacov, vypršané challenge.
-- 7. user_consents: druh verification_selfie; push typ verification (bez výsledku).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nové tabuľky: enable row level security + politiky (verification_requests: select
--       vlastník; insert/update/delete zámerne žiadne – iba RPC); challenges bez grantov
--   [x] väzba na profiles cez on delete cascade (zmazanie účtu); súbory maže delete-user.ts
--   [x] blokovanie: nové RPC nevracajú cudzích používateľov okrem admin_* (staff)
--   [x] security definer funkcie: kontrola auth.uid() / require_staff a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/27_profile_verification.test.sql
--   [x] spätne kompatibilné: nové stĺpce s default, RPC majú rovnaké argumenty
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column is_verified boolean not null default false,
  add column verified_at timestamptz,
  add column verified_photo_ids uuid[];

comment on column public.profiles.is_verified is
  'Odznak „Overený“. Mení iba admin RPC a trigger pri mazaní fotiek; klient nemá UPDATE.';
comment on column public.profiles.verified_photo_ids is
  'Fotky, ktoré moderátor videl pri schválení. Keď zmiznú všetky, odznak sa odoberie. Nevracia ho žiadna RPC.';

-- profiles má tabuľkový INSERT pre authenticated → overenie si nikto nenastaví pri vytvorení.
create or replace function private.profiles_no_verification_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.is_verified := false;
  new.verified_at := null;
  new.verified_photo_ids := null;
  return new;
end;
$$;
revoke all on function private.profiles_no_verification_on_insert() from public, anon, authenticated;

create trigger profiles_no_verification_on_insert before insert on public.profiles
  for each row execute function private.profiles_no_verification_on_insert();

-- -----------------------------------------------------------------------------
-- 2. Gestá a challenge
-- -----------------------------------------------------------------------------

-- Zoznam gest (texty v messages/*.json → verification.gestures.<kód>).
create or replace function private.verification_gestures()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['peace_sign', 'thumbs_up', 'palm_cheek', 'point_up', 'ok_sign',
               'three_fingers', 'hand_on_head', 'wave']::text[];
$$;
revoke all on function private.verification_gestures() from public, anon;
-- Používa ho CHECK na tabuľkách – čistý zoznam bez údajov.
grant execute on function private.verification_gestures() to authenticated, service_role;

create table private.verification_challenges (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  gesture_code text not null check (gesture_code = any (private.verification_gestures())),
  expires_at timestamptz not null default now() + interval '30 minutes'
);
alter table private.verification_challenges enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT. Zapisujú iba RPC (security definer).
revoke all on private.verification_challenges from public, anon, authenticated;
grant select, insert, update, delete on private.verification_challenges to service_role;

comment on table private.verification_challenges is
  'Gesto pridelené serverom pred odfotením selfie (platí 30 min).';

-- Má volajúci platný challenge? (Storage politika pre upload selfie.)
create or replace function private.has_verification_challenge()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from private.verification_challenges c
     where c.user_id = auth.uid() and c.expires_at > now()
  );
$$;
revoke all on function private.has_verification_challenge() from public, anon;
grant execute on function private.has_verification_challenge() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. verification_requests
-- -----------------------------------------------------------------------------

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  gesture_code text not null check (gesture_code = any (private.verification_gestures())),
  -- "<user_id>/<uuid>.jpg" v buckete verification-selfies; po rozhodnutí/zrušení null.
  selfie_storage_path text check (
    selfie_storage_path ~ ('^' || user_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  ),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled', 'expired')),
  -- Bez FK: záznam musí prežiť zmazanie účtu moderátora (kto rozhodol je aj v audit logu).
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_code text check (rejection_code in (
    'unclear_gesture', 'wrong_gesture', 'photos_mismatch', 'face_not_visible',
    'multiple_people', 'other')),
  rejection_reason text check (char_length(rejection_reason) <= 200),
  -- clock_timestamp: poradie žiadostí aj v rámci jednej transakcie (posledná = aktuálna).
  created_at timestamptz not null default clock_timestamp(),
  -- Čakajúca žiadosť má vždy selfie; zamietnutá vždy kód dôvodu.
  check (status <> 'pending' or selfie_storage_path is not null),
  check ((status = 'rejected') = (rejection_code is not null))
);
alter table public.verification_requests enable row level security;

-- Najviac jedna čakajúca žiadosť na používateľa.
create unique index verification_requests_one_pending
  on public.verification_requests (user_id) where status = 'pending';
create index verification_requests_user_idx
  on public.verification_requests (user_id, created_at desc);
create index verification_requests_pending_idx
  on public.verification_requests (created_at) where status = 'pending';

comment on table public.verification_requests is
  'Žiadosti o overenie profilu. Zápis iba cez RPC; selfie sa po rozhodnutí maže.';

-- Používateľ číta iba vlastné žiadosti (aj tak iba bezpečné stĺpce – viď GRANT nižšie).
create policy verification_requests_select_own on public.verification_requests
  for select to authenticated
  using (user_id = (select auth.uid()));
-- INSERT / UPDATE / DELETE: žiadne politiky ani granty – iba RPC (security definer).

-- Stĺpcový SELECT: klient nevidí, kto rozhodol, ani cestu k selfie.
grant select (id, user_id, gesture_code, status, reviewed_at, rejection_code,
              rejection_reason, created_at)
  on public.verification_requests to authenticated;
grant select, insert, update, delete on public.verification_requests to service_role;

-- -----------------------------------------------------------------------------
-- 4. Storage: verification-selfies
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-selfies', 'verification-selfies', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Iba upload do vlastného priečinka a iba s platným challenge.
create policy verification_selfies_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'verification-selfies'
    and name ~ ('^' || (select auth.uid())::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
    and private.has_verification_challenge()
  );
-- select / update / delete: zámerne ŽIADNA politika – selfie si neprečíta nikto z klientov
-- (ani vlastník, ani admin svojou reláciou). Admin dostane podpísanú URL na 60 s od servera
-- (service_role) až po úspešnej public.admin_get_verification. Mažú ju purge-storage a
-- delete-user.ts (service_role).

-- Prepísanie súboru profilovej fotky by obišlo odobratie odznaku (appka používa upsert: false).
drop policy profile_photos_storage_update on storage.objects;

-- Fronta na mazanie súborov pozná nový bucket.
alter table private.storage_purge_queue drop constraint storage_purge_queue_bucket_check;
alter table private.storage_purge_queue add constraint storage_purge_queue_bucket_check
  check (bucket in ('chat-photos', 'album-photos', 'profile-photos', 'verification-selfies'));

-- -----------------------------------------------------------------------------
-- 5. Súhlas a push
-- -----------------------------------------------------------------------------

alter table public.user_consents drop constraint user_consents_kind_check;
alter table public.user_consents add constraint user_consents_kind_check
  check (kind in ('terms', 'privacy', 'sensitive_data', 'age_18', 'verification_selfie'));
comment on column public.user_consents.kind is
  'terms = VOP, privacy = zásady ochrany súkromia, sensitive_data = výslovný súhlas čl. 9 GDPR, '
  'age_18 = potvrdenie veku, verification_selfie = súhlas so spracovaním overovacej selfie.';

-- { "type": "verification" } – bez výsledku, aby notifikácia nič neprezradila.
alter table private.push_outbox drop constraint push_outbox_type_check;
alter table private.push_outbox add constraint push_outbox_type_check
  check (type in ('message', 'like', 'match', 'tap', 'verification'));

-- -----------------------------------------------------------------------------
-- 6. RPC pre používateľa
-- -----------------------------------------------------------------------------

-- Pridelí (alebo vráti platné) náhodné gesto. Podmienky: aspoň 1 profilová fotka,
-- nie je zabanovaný, nie je overený, nemá čakajúcu žiadosť.
create or replace function public.begin_verification()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  gesture text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if private.is_banned(uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profile_photos ph where ph.user_id = uid) then
    raise exception 'profile photo required' using errcode = 'P0420';
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.is_verified)
     or exists (select 1 from public.verification_requests r
                 where r.user_id = uid and r.status = 'pending') then
    raise exception 'already verified or pending' using errcode = 'P0409';
  end if;

  -- Platné gesto sa nemení – opakované otvorenie obrazovky nepridelí iné.
  select c.gesture_code into gesture
    from private.verification_challenges c
   where c.user_id = uid and c.expires_at > now();
  if gesture is not null then
    return gesture;
  end if;

  perform private.check_rate_limit('verification_begin', 5, interval '24 hours');
  gesture := (private.verification_gestures())[1 + floor(random()
    * array_length(private.verification_gestures(), 1))::integer];

  insert into private.verification_challenges (user_id, gesture_code, expires_at)
  values (uid, gesture, now() + interval '30 minutes')
  on conflict (user_id) do update
    set gesture_code = excluded.gesture_code, expires_at = excluded.expires_at;
  return gesture;
end;
$$;
revoke all on function public.begin_verification() from public, anon;
grant execute on function public.begin_verification() to authenticated;

-- Odošle žiadosť: selfie musí byť nahraná, challenge platný; zapíše súhlas.
create or replace function public.submit_verification(p_path text, p_consent_version text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  gesture text;
  request_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if private.is_banned(uid) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_consent_version is null or p_consent_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid consent version' using errcode = '22023';
  end if;
  if p_path is null or p_path !~ ('^' || uid::text
       || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') then
    raise exception 'invalid path' using errcode = '22023';
  end if;

  select c.gesture_code into gesture
    from private.verification_challenges c
   where c.user_id = uid and c.expires_at > now()
   for update;
  if gesture is null then
    raise exception 'challenge expired' using errcode = 'P0408';
  end if;
  if exists (select 1 from public.profiles p where p.id = uid and p.is_verified)
     or exists (select 1 from public.verification_requests r
                 where r.user_id = uid and r.status = 'pending') then
    raise exception 'already verified or pending' using errcode = 'P0409';
  end if;
  if not exists (select 1 from storage.objects o
                  where o.bucket_id = 'verification-selfies' and o.name = p_path) then
    raise exception 'selfie not uploaded' using errcode = '23514';
  end if;

  perform private.check_rate_limit('verification_submit', 3, interval '24 hours');

  insert into public.user_consents (user_id, kind, version)
  values (uid, 'verification_selfie', p_consent_version);

  insert into public.verification_requests (user_id, gesture_code, selfie_storage_path)
  values (uid, gesture, p_path)
  returning id into request_id;

  delete from private.verification_challenges c where c.user_id = uid;
  return request_id;
end;
$$;
revoke all on function public.submit_verification(text, text) from public, anon;
grant execute on function public.submit_verification(text, text) to authenticated;

-- Zruší čakajúcu žiadosť (odvolanie súhlasu) – selfie ide hneď na zmazanie.
create or replace function public.cancel_verification()
returns void
language plpgsql
volatile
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
  update public.verification_requests r
     set status = 'cancelled', selfie_storage_path = null
    from (select r2.id, r2.selfie_storage_path from public.verification_requests r2
           where r2.user_id = uid and r2.status = 'pending' for update) prev
   where r.id = prev.id
  returning prev.selfie_storage_path into path;
  if path is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.enqueue_storage_purge('verification-selfies', path);
end;
$$;
revoke all on function public.cancel_verification() from public, anon;
grant execute on function public.cancel_verification() to authenticated;

-- Stav overenia volajúceho: odznak + posledná žiadosť + platné pridelené gesto.
create or replace function public.my_verification_status()
returns table (
  is_verified boolean,
  verified_at timestamptz,
  has_photos boolean,
  request_status text,
  request_created_at timestamptz,
  reviewed_at timestamptz,
  rejection_code text,
  rejection_reason text,
  challenge_gesture text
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
    p.is_verified,
    p.verified_at,
    exists (select 1 from public.profile_photos ph where ph.user_id = uid),
    r.status,
    r.created_at,
    r.reviewed_at,
    r.rejection_code,
    r.rejection_reason,
    (select c.gesture_code from private.verification_challenges c
      where c.user_id = uid and c.expires_at > now())
  from public.profiles p
  left join lateral (
    select r2.status, r2.created_at, r2.reviewed_at, r2.rejection_code, r2.rejection_reason
      from public.verification_requests r2
     where r2.user_id = uid
     order by r2.created_at desc
     limit 1
  ) r on true
  where p.id = uid;
end;
$$;
revoke all on function public.my_verification_status() from public, anon;
grant execute on function public.my_verification_status() to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Admin RPC (moderátor aj admin; vždy aal2 + audit v tej istej transakcii)
-- -----------------------------------------------------------------------------

create or replace function public.admin_list_verifications(
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  age integer,
  gesture_code text,
  photo_count bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select r.id, r.user_id, p.display_name, extract(year from age(p.birth_date))::integer,
         r.gesture_code,
         (select count(*) from public.profile_photos ph where ph.user_id = r.user_id),
         r.created_at
    from public.verification_requests r
    join public.profiles p on p.id = r.user_id
   where r.status = 'pending'
   order by r.created_at, r.id
   limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_count_pending_verifications()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return (select count(*) from public.verification_requests r where r.status = 'pending');
end;
$$;

-- Detail žiadosti s cestou k selfie a k profilovým fotkám (podpíše ich server cez
-- service_role na 60 s). Každé otvorenie selfie sa zapíše do auditu.
create or replace function public.admin_get_verification(p_request_id uuid)
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  age integer,
  gesture_code text,
  status text,
  selfie_storage_path text,
  photo_paths text[],
  created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  path text;
begin
  perform private.require_staff('moderator');
  select r.user_id, r.selfie_storage_path into target, path
    from public.verification_requests r where r.id = p_request_id;
  if target is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if path is not null then
    perform private.audit('verification_view', target, null, null,
      jsonb_build_object('request_id', p_request_id));
  end if;

  return query
  select r.id, r.user_id, p.display_name, extract(year from age(p.birth_date))::integer,
         r.gesture_code, r.status, r.selfie_storage_path,
         coalesce((select array_agg(ph.storage_path order by ph.position)
                     from public.profile_photos ph where ph.user_id = r.user_id), '{}'::text[]),
         r.created_at
    from public.verification_requests r
    join public.profiles p on p.id = r.user_id
   where r.id = p_request_id;
end;
$$;

-- Uzavrie čakajúcu žiadosť; vráti cestu k selfie (server ju hneď zmaže, fronta je poistka).
create or replace function private.close_verification(
  p_request_id uuid,
  p_status text,
  p_rejection_code text,
  p_rejection_reason text,
  out o_user_id uuid,
  out o_path text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  select r.user_id, r.selfie_storage_path into o_user_id, o_path
    from public.verification_requests r
   where r.id = p_request_id and r.status = 'pending'
   for update;
  if o_user_id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  update public.verification_requests r
     set status = p_status,
         selfie_storage_path = null,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         rejection_code = p_rejection_code,
         rejection_reason = p_rejection_reason
   where r.id = p_request_id;

  perform private.enqueue_storage_purge('verification-selfies', o_path);
  perform private.enqueue_push(o_user_id, 'verification');
end;
$$;
revoke all on function private.close_verification(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.admin_approve_verification(p_request_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  path text;
  photo_ids uuid[];
begin
  perform private.require_staff('moderator');
  select c.o_user_id, c.o_path into target, path
    from private.close_verification(p_request_id, 'approved', null, null) c;

  select array_agg(ph.id order by ph.position) into photo_ids
    from public.profile_photos ph where ph.user_id = target;
  if photo_ids is null then
    -- Medzitým zmazal všetky fotky – nie je s čím porovnať.
    raise exception 'profile photo required' using errcode = 'P0420';
  end if;

  update public.profiles p
     set is_verified = true, verified_at = now(), verified_photo_ids = photo_ids
   where p.id = target;

  perform private.audit('verification_approve', target, null, null,
    jsonb_build_object('request_id', p_request_id, 'photo_count', array_length(photo_ids, 1)));
  return path;
end;
$$;

create or replace function public.admin_reject_verification(
  p_request_id uuid,
  p_code text,
  p_reason text default null
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  target uuid;
  path text;
  note text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform private.require_staff('moderator');
  if p_code is null or p_code not in ('unclear_gesture', 'wrong_gesture', 'photos_mismatch',
       'face_not_visible', 'multiple_people', 'other')
     or char_length(note) > 200
     or (p_code = 'other' and note is null) then
    raise exception 'invalid reason' using errcode = '22023';
  end if;

  select c.o_user_id, c.o_path into target, path
    from private.close_verification(p_request_id, 'rejected', p_code, note) c;

  perform private.audit('verification_reject', target, null, note,
    jsonb_build_object('request_id', p_request_id, 'code', p_code));
  return path;
end;
$$;

-- Ručné odobratie odznaku (napr. po nahlásení).
create or replace function public.admin_revoke_verification(p_user_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r text;
begin
  perform private.require_staff('moderator');
  r := private.require_reason(p_reason);
  update public.profiles p
     set is_verified = false, verified_at = null, verified_photo_ids = null
   where p.id = p_user_id and p.is_verified;
  if not found then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  perform private.audit('verification_revoke', p_user_id, null, r);
end;
$$;

-- Stav overenia pre kartu používateľa v admin paneli.
create or replace function public.admin_user_verification(p_user_id uuid)
returns table (
  is_verified boolean,
  verified_at timestamptz,
  pending_request_id uuid,
  last_status text,
  last_reviewed_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('moderator');
  return query
  select p.is_verified, p.verified_at,
         (select r.id from public.verification_requests r
           where r.user_id = p.id and r.status = 'pending'),
         l.status, l.reviewed_at
    from public.profiles p
    left join lateral (
      select r2.status, r2.reviewed_at from public.verification_requests r2
       where r2.user_id = p.id order by r2.created_at desc limit 1
    ) l on true
   where p.id = p_user_id;
end;
$$;

revoke all on function public.admin_list_verifications(integer, integer) from public, anon;
revoke all on function public.admin_count_pending_verifications() from public, anon;
revoke all on function public.admin_get_verification(uuid) from public, anon;
revoke all on function public.admin_approve_verification(uuid) from public, anon;
revoke all on function public.admin_reject_verification(uuid, text, text) from public, anon;
revoke all on function public.admin_revoke_verification(uuid, text) from public, anon;
revoke all on function public.admin_user_verification(uuid) from public, anon;
grant execute on function public.admin_list_verifications(integer, integer) to authenticated;
grant execute on function public.admin_count_pending_verifications() to authenticated;
grant execute on function public.admin_get_verification(uuid) to authenticated;
grant execute on function public.admin_approve_verification(uuid) to authenticated;
grant execute on function public.admin_reject_verification(uuid, text, text) to authenticated;
grant execute on function public.admin_revoke_verification(uuid, text) to authenticated;
grant execute on function public.admin_user_verification(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Odobratie odznaku pri mazaní fotiek (aj admin_delete_photo)
-- -----------------------------------------------------------------------------

create or replace function private.revoke_verification_on_photo_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
     set is_verified = false, verified_at = null, verified_photo_ids = null
   where p.id = old.user_id
     and p.is_verified
     and not exists (
       select 1 from public.profile_photos ph
        where ph.user_id = p.id
          and ph.id = any (coalesce(p.verified_photo_ids, '{}'::uuid[]))
     );
  return null;
end;
$$;
revoke all on function private.revoke_verification_on_photo_delete() from public, anon, authenticated;

create trigger profile_photos_revoke_verification
  after delete on public.profile_photos
  for each row execute function private.revoke_verification_on_photo_delete();

-- -----------------------------------------------------------------------------
-- 9. Okolie a detail profilu s odznakom
-- -----------------------------------------------------------------------------

drop function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean);
drop function public.nearby_profiles(integer, integer, integer, integer, text[], text[], boolean, boolean);

create function public.nearby_profiles(
  p_limit integer default 60,
  p_offset integer default 0,
  p_age_min integer default null,
  p_age_max integer default null,
  p_roles text[] default null,
  p_looking_for text[] default null,
  p_with_photo boolean default false,
  p_online_only boolean default false
)
returns table (
  id uuid,
  display_name text,
  age integer,
  distance_bucket_km smallint,
  primary_photo_path text,
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  status_preset text,
  status_text text,
  is_verified boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  my_location extensions.geography;
  roles text[] := nullif(p_roles, '{}'::text[]);
  wants text[] := nullif(p_looking_for, '{}'::text[]);
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if (p_age_min is not null and p_age_min not between 18 and 99)
     or (p_age_max is not null and p_age_max not between 18 and 99)
     or (p_age_min is not null and p_age_max is not null and p_age_min > p_age_max)
     or (roles is not null
         and not roles <@ array['top', 'bottom', 'versatile', 'side']::text[])
     or (wants is not null
         and not wants <@ array['relationship', 'right_now', 'casual', 'chat', 'friends']::text[])
  then
    raise exception 'invalid filter' using errcode = '22023';
  end if;

  -- Zabanovaný používateľ nevidí nikoho.
  if private.is_banned(uid) then
    return;
  end if;

  select l.location into my_location from private.user_locations l where l.user_id = uid;
  if my_location is null then
    return;
  end if;

  return query
  with candidates as (
    select
      p.id,
      p.display_name,
      extract(year from age(p.birth_date))::integer as age,
      p.hide_distance,
      private.distance_bucket_km(extensions.st_distance(l.location, my_location)) as bucket,
      private.is_online(p.last_active_at, p.is_incognito, p.hide_online) as online,
      -- Radenie podľa aktivity; pri skrytom online stave iba podľa dňa, aby poradie
      -- neprezrádzalo presný čas.
      case when p.hide_online then date_trunc('day', p.last_active_at)
           else p.last_active_at end as activity_rank,
      p.role,
      p.orientation,
      p.looking_for,
      p.status_expires_at > now() as status_active,
      p.status_preset,
      p.status_text,
      p.is_verified
    from public.profiles p
    join private.user_locations l on l.user_id = p.id
    where p.id <> uid
      and not p.is_incognito
      and extensions.st_dwithin(l.location, my_location, 100000) -- max 100 km
      and not exists (select 1 from private.user_bans ub where ub.user_id = p.id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = uid)
      )
      and (roles is null or p.role = any (roles))
      and (wants is null or p.looking_for && wants)
      and (not coalesce(p_with_photo, false)
           or exists (select 1 from public.profile_photos ph where ph.user_id = p.id))
  )
  select
    c.id,
    c.display_name,
    c.age,
    case when c.hide_distance then null else c.bucket end,
    (select ph.storage_path from public.profile_photos ph
      where ph.user_id = c.id order by ph.position limit 1),
    c.online,
    c.role,
    c.orientation,
    c.looking_for,
    case when c.status_active then c.status_preset end,
    case when c.status_active then c.status_text end,
    c.is_verified
  from candidates c
  where (p_age_min is null or c.age >= p_age_min)
    and (p_age_max is null or c.age <= p_age_max)
    and (not coalesce(p_online_only, false) or c.online)
  order by c.bucket, c.activity_rank desc, c.id
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
end;
$$;

create function public.discover_nearby(
  p_limit integer default 60,
  p_offset integer default 0,
  p_age_min integer default null,
  p_age_max integer default null,
  p_roles text[] default null,
  p_looking_for text[] default null,
  p_with_photo boolean default false,
  p_online_only boolean default false
)
returns table (
  id uuid,
  display_name text,
  age integer,
  distance_bucket_km smallint,
  primary_photo_path text,
  is_online boolean,
  role text,
  orientation text,
  looking_for text[],
  status_preset text,
  status_text text,
  is_verified boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('discover', 30, interval '1 minute');
  return query select * from public.nearby_profiles(
    p_limit, p_offset, p_age_min, p_age_max, p_roles, p_looking_for, p_with_photo, p_online_only
  );
end;
$$;

revoke all on function public.nearby_profiles(integer, integer, integer, integer, text[], text[], boolean, boolean)
  from public, anon, authenticated;
revoke all on function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean)
  from public, anon;
grant execute on function public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean)
  to authenticated;

drop function public.get_profile(uuid);

create function public.get_profile(p_user_id uuid)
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
  is_verified boolean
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
    p.is_verified
  from public.profiles p
  left join private.user_locations theirs on theirs.user_id = p.id
  left join private.user_locations mine on mine.user_id = uid
  where p.id = p_user_id
    and (p.id = uid or not p.is_incognito);
end;
$$;
revoke all on function public.get_profile(uuid) from public, anon;
grant execute on function public.get_profile(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. Upratovanie (pg_cron každú hodinu)
-- -----------------------------------------------------------------------------

create or replace function private.purge_verification_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record;
begin
  -- Čakajúce príliš dlho → expired, selfie na zmazanie.
  for rec in
    update public.verification_requests r
       set status = 'expired', selfie_storage_path = null
      from (select r2.id, r2.selfie_storage_path from public.verification_requests r2
             where r2.status = 'pending' and r2.created_at < now() - interval '14 days'
             for update) prev
     where r.id = prev.id
    returning prev.selfie_storage_path as path
  loop
    perform private.enqueue_storage_purge('verification-selfies', rec.path);
  end loop;

  -- Osirelé selfie (nahrané, ale neodoslané) staršie ako 1 h.
  for rec in
    select o.name from storage.objects o
     where o.bucket_id = 'verification-selfies'
       and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from public.verification_requests r
                        where r.selfie_storage_path = o.name and r.status = 'pending')
  loop
    perform private.enqueue_storage_purge('verification-selfies', rec.name);
  end loop;

  delete from private.verification_challenges c where c.expires_at < now();

  -- Uzavreté žiadosti po 12 mesiacoch (rozhodnutie ostáva v audit logu).
  delete from public.verification_requests r
   where r.status <> 'pending' and r.created_at < now() - interval '12 months';
end;
$$;
revoke all on function private.purge_verification_data() from public, anon, authenticated;

do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    execute $sql$
      select cron.schedule(
        'yorky-verification-purge',
        '23 * * * *',
        'select private.purge_verification_data();'
      )
    $sql$;
  end if;
end;
$do$;
