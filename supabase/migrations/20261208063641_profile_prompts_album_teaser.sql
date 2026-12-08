-- =============================================================================
-- Yorky – profilové otázky (icebreakery) + upútavka na súkromný album
--
-- 1. profiles.prompts: max. 3 otázky z pevného zoznamu kľúčov s vlastnou odpoveďou (1–160 znakov).
--    Pravidlá stráži CHECK cez private.valid_profile_prompts (Zod v appke ich iba zopakuje).
--    Text otázky je iba v prekladoch (messages/*.json), v DB je kľúč.
-- 2. get_profile vracia navyše prompts a private_photos_count – počet fotiek v odomknutých
--    súkromných albumoch, ku ktorým volajúci nemá platný prístup (žiadne ID, názvy ani cesty).
-- 3. admin_get_user vracia prompts (moderácia voľného textu viditeľného ostatným).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [-] nová tabuľka: žiadna (nový stĺpec v profiles, zmaže sa s profilom)
--   [x] väzba na profiles / auth.users: stĺpec v profiles
--   [x] blokovanie: get_profile pri bloku/bane nevráti nič (bez zmeny)
--   [x] security definer funkcie: kontrola auth.uid() / require_staff a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/36_profile_prompts_album_teaser.test.sql
--   [x] migrácia je spätne kompatibilná s bežiacou verziou aplikácie (nový stĺpec s defaultom,
--       RPC majú rovnaké argumenty, nové stĺpce navyše)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Profilové otázky
-- -----------------------------------------------------------------------------

-- Povolené kľúče otázok. Nová otázka = nová migrácia, ktorá funkciu nahradí (+ preklady).
create function private.profile_prompt_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'ideal_evening', 'first_date', 'looking_for_vibe', 'turn_on', 'kink_secret',
    'unpopular_opinion', 'green_flag', 'weekend_plan', 'guilty_pleasure', 'win_me_over'
  ];
$$;

-- Pole max. 3 objektov presne { prompt_key, answer }; kľúč z povoleného zoznamu, bez duplicít;
-- odpoveď orezaná (bez medzier na okrajoch), 1–160 znakov.
create function private.valid_profile_prompts(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  item jsonb;
  seen text[] := '{}';
  answer text;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 3 then
    return false;
  end if;
  for item in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(item) <> 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(item) k)
          is distinct from array['answer', 'prompt_key']
       or jsonb_typeof(item -> 'prompt_key') <> 'string'
       or jsonb_typeof(item -> 'answer') <> 'string' then
      return false;
    end if;
    if not (item ->> 'prompt_key' = any (private.profile_prompt_keys()))
       or item ->> 'prompt_key' = any (seen) then
      return false;
    end if;
    seen := seen || (item ->> 'prompt_key');
    answer := item ->> 'answer';
    if answer <> btrim(answer) or char_length(answer) not between 1 and 160 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function private.profile_prompt_keys() from public, anon;
revoke all on function private.valid_profile_prompts(jsonb) from public, anon;
grant execute on function private.profile_prompt_keys() to authenticated, service_role;
grant execute on function private.valid_profile_prompts(jsonb) to authenticated, service_role;

alter table public.profiles
  add column prompts jsonb not null default '[]'::jsonb
    constraint profiles_prompts_check check (private.valid_profile_prompts(prompts));

comment on column public.profiles.prompts is
  'Profilové otázky: [{ prompt_key, answer }] – max. 3, kľúč z private.profile_prompt_keys(), odpoveď 1–160 znakov.';

-- Stĺpcové právo (profiles nemá tabuľkový UPDATE grant).
grant update (prompts) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- 2. get_profile: prompts + private_photos_count
-- -----------------------------------------------------------------------------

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
      when p.id = uid then 0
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

-- -----------------------------------------------------------------------------
-- 3. admin_get_user: prompts
-- -----------------------------------------------------------------------------

drop function public.admin_get_user(uuid);

create function public.admin_get_user(p_user_id uuid)
returns table (
  id uuid,
  display_name text,
  age integer,
  bio text,
  height_cm smallint,
  weight_kg smallint,
  penis_length_cm smallint,
  role text,
  orientation text,
  looking_for text[],
  locale text,
  is_incognito boolean,
  hide_online boolean,
  hide_distance boolean,
  registered_at timestamptz,
  email_masked text,
  email text,
  is_banned boolean,
  banned_at timestamptz,
  ban_reason text,
  premium_source text,
  premium_until timestamptz,
  reports_received bigint,
  reports_open bigint,
  photo_count bigint,
  status_preset text,
  status_text text,
  status_expires_at timestamptz,
  prompts jsonb
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  my_role text;
begin
  my_role := private.require_staff('moderator');
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  perform private.audit('user_view', p_user_id);

  return query
  select
    u.id, p.display_name, extract(year from age(p.birth_date))::integer,
    p.bio, p.height_cm, p.weight_kg, p.penis_length_cm, p.role, p.orientation,
    coalesce(p.looking_for, '{}'::text[]), p.locale,
    coalesce(p.is_incognito, false), coalesce(p.hide_online, false), coalesce(p.hide_distance, false),
    u.created_at,
    private.mask_email(u.email),
    case when my_role = 'admin' then u.email::text end,
    b.user_id is not null, b.banned_at, b.reason,
    case
      when exists (select 1 from public.entitlements e where e.user_id = u.id and e.is_premium
                     and (e.expires_at is null or e.expires_at > now())) then 'stripe'
      when g.expires_at > now() then 'manual'
    end,
    case
      when exists (select 1 from public.entitlements e where e.user_id = u.id and e.is_premium
                     and (e.expires_at is null or e.expires_at > now()))
        then (select e.expires_at from public.entitlements e where e.user_id = u.id)
      when g.expires_at > now() then g.expires_at
    end,
    (select count(*) from public.reports r where r.reported_id = u.id),
    (select count(*) from public.reports r
      where r.reported_id = u.id and r.status in ('open', 'in_review')),
    (select count(*) from public.profile_photos ph where ph.user_id = u.id),
    case when p.status_expires_at > now() then p.status_preset end,
    case when p.status_expires_at > now() then p.status_text end,
    case when p.status_expires_at > now() then p.status_expires_at end,
    coalesce(p.prompts, '[]'::jsonb)
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join private.user_bans b on b.user_id = u.id
  left join private.premium_grants g on g.user_id = u.id
  where u.id = p_user_id;
end;
$$;
revoke all on function public.admin_get_user(uuid) from public, anon;
grant execute on function public.admin_get_user(uuid) to authenticated;
