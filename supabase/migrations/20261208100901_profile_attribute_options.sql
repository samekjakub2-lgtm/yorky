-- =============================================================================
-- Yorky – katalóg volieb „O mne v skratke“ (Pozícia, Orientácia, Čo hľadám)
--
-- Voľby sa presúvajú z kódu a CHECK obmedzení do tabuľky public.profile_attribute_options, ktorú
-- admin spravuje v paneli (/admin/moznosti) cez admin_* RPC s auditom. Profil si naďalej ukladá
-- iba stabilný kľúč (napr. 'top'), premenovanie mení iba texty SK/CZ. CHECK obmedzenia nahrádza
-- trigger (uložiť sa dá iba aktívna voľba; skrytú, ktorú už človek má, trigger nezhodí).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security + politiky (select pre authenticated, iba aktívne;
--       insert/update/delete bez politiky – zapisujú iba admin_* RPC)
--   [-] väzba na profiles / auth.users: žiadna (katalóg neobsahuje osobné údaje)
--   [-] blokovanie: netýka sa (katalóg je rovnaký pre všetkých)
--   [x] security definer funkcie: private.require_staff('admin') (auth.uid() + aal2), set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/37_profile_attribute_options.test.sql (+ 17_admin_rbac, 00, 11)
--   [x] spätne kompatibilná: kľúče aj texty sa nemenia, stará verzia appky ďalej funguje
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tabuľka + RLS + práva
-- -----------------------------------------------------------------------------

create table public.profile_attribute_options (
  attribute text not null check (attribute in ('role', 'orientation', 'looking_for')),
  key text not null check (key ~ '^[a-z0-9_]{1,32}$'),
  label_sk text not null check (
    char_length(label_sk) between 1 and 24 and label_sk = btrim(label_sk) and label_sk !~ '[[:cntrl:]]'
  ),
  label_cs text not null check (
    char_length(label_cs) between 1 and 24 and label_cs = btrim(label_cs) and label_cs !~ '[[:cntrl:]]'
  ),
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (attribute, key)
);

comment on table public.profile_attribute_options is
  'Voľby sekcie „O mne v skratke“ (pozícia, orientácia, čo hľadám). Spravuje admin cez admin_* RPC.';

create unique index profile_attribute_options_label_sk_key
  on public.profile_attribute_options (attribute, lower(label_sk));
create unique index profile_attribute_options_label_cs_key
  on public.profile_attribute_options (attribute, lower(label_cs));

alter table public.profile_attribute_options enable row level security;

-- Katalóg nie je osobný údaj: každý prihlásený vidí aktívne voľby (skryté iba admin cez RPC).
create policy "profile_attribute_options: authenticated read active"
  on public.profile_attribute_options for select to authenticated
  using (is_active);
-- insert / update / delete: žiadna politika – zapisujú iba SECURITY DEFINER funkcie admin_*.

grant select on public.profile_attribute_options to authenticated;
grant select, insert, update, delete on public.profile_attribute_options to service_role;

-- Dnešné voľby s dnešnými názvami (kľúče sa nemenia – existujúce profily ostávajú platné).
insert into public.profile_attribute_options (attribute, key, label_sk, label_cs, sort_order) values
  ('role', 'top', 'Aktív', 'Aktiv', 1),
  ('role', 'bottom', 'Pasív', 'Pasiv', 2),
  ('role', 'versatile', 'Versatil', 'Versatil', 3),
  ('role', 'married', 'Ženáč', 'Ženáč', 4),
  ('role', 'scat', 'Hovnožrúť', 'Hovnožrout', 5),
  ('role', 'fake_gay', 'Fejkový gay', 'Fejkový gay', 6),
  ('orientation', 'gay', 'Gay', 'Gay', 1),
  ('orientation', 'bi', 'Bi', 'Bi', 2),
  ('orientation', 'curious', 'Zvedavý', 'Zvědavý', 3),
  ('looking_for', 'relationship', 'Vzťah', 'Vztah', 1),
  ('looking_for', 'casual', 'Nezáväzne', 'Nezávazně', 2),
  ('looking_for', 'chat', 'Pokec', 'Pokec', 3),
  ('looking_for', 'friends', 'Priateľstvo', 'Přátelství', 4),
  ('looking_for', 'fling', 'Úlet', 'Úlet', 5),
  ('looking_for', 'rimming', 'Rimming', 'Rimming', 6),
  ('looking_for', 'facesitting', 'Facesitting', 'Facesitting', 7),
  ('looking_for', 'gloryhole', 'Gloryhole', 'Gloryhole', 8);

-- -----------------------------------------------------------------------------
-- 2. profiles: CHECK obmedzenia → trigger nad katalógom
-- -----------------------------------------------------------------------------

alter table public.profiles
  drop constraint profiles_role_check,
  drop constraint profiles_orientation_check,
  drop constraint profiles_looking_for_check;

alter table public.profiles
  add constraint profiles_looking_for_check check (cardinality(looking_for) <= 30);

-- Je kľúč aktívnou voľbou danej skupiny? Beží s právami volajúceho (katalóg je pre authenticated
-- čitateľný, RLS aj tak ukáže iba aktívne voľby).
create function private.is_active_profile_option(p_attribute text, p_key text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profile_attribute_options o
     where o.attribute = p_attribute and o.key = p_key and o.is_active
  );
$$;

revoke all on function private.is_active_profile_option(text, text) from public, anon;
grant execute on function private.is_active_profile_option(text, text) to authenticated, service_role;

-- Nová alebo zmenená hodnota musí byť aktívna voľba. Hodnota, ktorú profil už má (aj keď ju admin
-- medzitým skryl), uloženie iných polí nezhodí. Chyba 23514 = rovnaký kód ako pôvodné CHECK.
create function private.validate_profile_attributes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  old_role text;
  old_orientation text;
  old_looking_for text[] := '{}';
  v text;
begin
  if tg_op = 'UPDATE' then
    old_role := old.role;
    old_orientation := old.orientation;
    old_looking_for := coalesce(old.looking_for, '{}');
  end if;

  if new.role is not null and new.role is distinct from old_role
     and not private.is_active_profile_option('role', new.role) then
    raise exception 'invalid role' using errcode = '23514';
  end if;

  if new.orientation is not null and new.orientation is distinct from old_orientation
     and not private.is_active_profile_option('orientation', new.orientation) then
    raise exception 'invalid orientation' using errcode = '23514';
  end if;

  foreach v in array coalesce(new.looking_for, '{}') loop
    if v is null
       or (not v = any (old_looking_for)
           and not private.is_active_profile_option('looking_for', v)) then
      raise exception 'invalid looking_for' using errcode = '23514';
    end if;
  end loop;

  return new;
end;
$$;

create trigger profiles_validate_attributes
  before insert or update of role, orientation, looking_for on public.profiles
  for each row execute function private.validate_profile_attributes();

-- -----------------------------------------------------------------------------
-- 3. Filtre Okolia a Kariet – validácia proti katalógu (signatúra nezmenená)
-- -----------------------------------------------------------------------------

create or replace function private.assert_discovery_filters(
  p_age_min integer,
  p_age_max integer,
  p_roles text[],
  p_looking_for text[]
)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if (p_age_min is not null and p_age_min not between 18 and 99)
     or (p_age_max is not null and p_age_max not between 18 and 99)
     or (p_age_min is not null and p_age_max is not null and p_age_min > p_age_max)
     or (p_roles is not null
         and (cardinality(p_roles) > 30
              or exists (select 1 from unnest(p_roles) as r(v)
                          where v is null or not private.is_active_profile_option('role', v))))
     or (p_looking_for is not null
         and (cardinality(p_looking_for) > 30
              or exists (select 1 from unnest(p_looking_for) as l(v)
                          where v is null or not private.is_active_profile_option('looking_for', v))))
  then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Admin RPC (iba rola admin + 2. faktor; každá zmena do audit logu)
-- -----------------------------------------------------------------------------

-- Kľúč zo slovenského názvu: „Ženáč“ → 'zenac' (bez diakritiky, a–z, 0–9, _).
create function private.profile_option_key_base(p_label text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(btrim(left(btrim(regexp_replace(
           translate(lower(p_label),
                     'áäàâãåčćçďéěëèêíìïîĺľłňńñóôöòõŕřšśťúůüùûýÿžźż',
                     'aaaaaacccdeeeeeiiiilllnnnooooorrsstuuuuuyyzzz'),
           '[^a-z0-9]+', '_', 'g'), '_'), 24), '_'), ''), 'volba');
$$;

-- Normalizovaný názov voľby: bez okrajových a viacnásobných medzier.
create function private.clean_option_label(p_label text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g'));
$$;

create function public.admin_list_profile_options()
returns table (
  attribute text,
  key text,
  label_sk text,
  label_cs text,
  sort_order integer,
  is_active boolean,
  profile_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('admin');

  -- Iba súhrnné počty, nikdy kto voľbu má.
  return query
  select o.attribute, o.key, o.label_sk, o.label_cs, o.sort_order, o.is_active,
         (select count(*)::integer from public.profiles p
           where case o.attribute
                   when 'role' then p.role = o.key
                   when 'orientation' then p.orientation = o.key
                   else o.key = any (p.looking_for)
                 end)
    from public.profile_attribute_options o
   order by case o.attribute when 'role' then 1 when 'orientation' then 2 else 3 end,
            o.sort_order, o.key;
end;
$$;

-- Pridá voľbu (p_key = null) alebo premenuje existujúcu. Vráti kľúč.
create function public.admin_save_profile_option(
  p_attribute text,
  p_key text,
  p_label_sk text,
  p_label_cs text
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sk text := private.clean_option_label(p_label_sk);
  cs text := private.clean_option_label(p_label_cs);
  base text;
  candidate text;
  n integer := 2;
  prev public.profile_attribute_options;
begin
  perform private.require_staff('admin');

  if p_attribute is null or p_attribute not in ('role', 'orientation', 'looking_for')
     or char_length(sk) not between 1 and 24 or char_length(cs) not between 1 and 24
     or sk ~ '[[:cntrl:]]' or cs ~ '[[:cntrl:]]' then
    raise exception 'invalid option' using errcode = '22023';
  end if;

  if p_key is null then
    if (select count(*) from public.profile_attribute_options o where o.attribute = p_attribute) >= 30 then
      raise exception 'option limit reached' using errcode = 'P0413';
    end if;

    base := private.profile_option_key_base(sk);
    candidate := base;
    while exists (select 1 from public.profile_attribute_options o
                   where o.attribute = p_attribute and o.key = candidate) loop
      candidate := base || '_' || n;
      n := n + 1;
    end loop;

    insert into public.profile_attribute_options (attribute, key, label_sk, label_cs, sort_order)
    values (p_attribute, candidate, sk, cs,
            coalesce((select max(o.sort_order) from public.profile_attribute_options o
                       where o.attribute = p_attribute), 0) + 1);

    perform private.audit('profile_option_create', null, null, null,
      jsonb_build_object('attribute', p_attribute, 'key', candidate, 'label_sk', sk, 'label_cs', cs));
    return candidate;
  end if;

  select * into prev from public.profile_attribute_options o
   where o.attribute = p_attribute and o.key = p_key
   for update;
  if not found then
    raise exception 'option not found' using errcode = '22023';
  end if;

  update public.profile_attribute_options o
     set label_sk = sk, label_cs = cs, updated_at = now()
   where o.attribute = p_attribute and o.key = p_key;

  perform private.audit('profile_option_rename', null, null, null,
    jsonb_build_object('attribute', p_attribute, 'key', p_key,
                       'old_label_sk', prev.label_sk, 'old_label_cs', prev.label_cs,
                       'label_sk', sk, 'label_cs', cs));
  return p_key;
end;
$$;

-- Skryť (zmizne z výberu, filtrov aj profilov) / znova zobraziť.
create function public.admin_set_profile_option_active(
  p_attribute text,
  p_key text,
  p_active boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_staff('admin');
  if p_active is null then
    raise exception 'invalid option' using errcode = '22023';
  end if;

  update public.profile_attribute_options o
     set is_active = p_active, updated_at = now()
   where o.attribute = p_attribute and o.key = p_key;
  if not found then
    raise exception 'option not found' using errcode = '22023';
  end if;

  perform private.audit(case when p_active then 'profile_option_show' else 'profile_option_hide' end,
    null, null, null, jsonb_build_object('attribute', p_attribute, 'key', p_key));
end;
$$;

-- Posun o jedno miesto hore / dole (výmena poradia so susedom).
create function public.admin_move_profile_option(
  p_attribute text,
  p_key text,
  p_direction text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  cur public.profile_attribute_options;
  other public.profile_attribute_options;
begin
  perform private.require_staff('admin');
  if p_direction is null or p_direction not in ('up', 'down') then
    raise exception 'invalid direction' using errcode = '22023';
  end if;

  select * into cur from public.profile_attribute_options o
   where o.attribute = p_attribute and o.key = p_key
   for update;
  if not found then
    raise exception 'option not found' using errcode = '22023';
  end if;

  if p_direction = 'up' then
    select * into other from public.profile_attribute_options o
     where o.attribute = p_attribute
       and (o.sort_order, o.key) < (cur.sort_order, cur.key)
     order by o.sort_order desc, o.key desc
     limit 1
     for update;
  else
    select * into other from public.profile_attribute_options o
     where o.attribute = p_attribute
       and (o.sort_order, o.key) > (cur.sort_order, cur.key)
     order by o.sort_order, o.key
     limit 1
     for update;
  end if;

  -- Už je prvá / posledná: nič sa nemení.
  if other.key is null then
    return;
  end if;

  -- Pri rovnakom poradí (nemalo by nastať) posunieme o 1, aby sa výmena prejavila.
  update public.profile_attribute_options o
     set sort_order = case
           when o.key = cur.key then
             case when other.sort_order = cur.sort_order
                  then other.sort_order + (case when p_direction = 'up' then -1 else 1 end)
                  else other.sort_order end
           else cur.sort_order
         end,
         updated_at = now()
   where o.attribute = p_attribute and o.key in (cur.key, other.key);

  perform private.audit('profile_option_move', null, null, null,
    jsonb_build_object('attribute', p_attribute, 'key', p_key, 'direction', p_direction));
end;
$$;

-- Zmaže voľbu natrvalo a vyčistí ju zo všetkých profilov. Vráti počet dotknutých profilov.
create function public.admin_delete_profile_option(
  p_attribute text,
  p_key text
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  prev public.profile_attribute_options;
  affected integer;
begin
  perform private.require_staff('admin');

  select * into prev from public.profile_attribute_options o
   where o.attribute = p_attribute and o.key = p_key
   for update;
  if not found then
    raise exception 'option not found' using errcode = '22023';
  end if;

  if p_attribute = 'role' then
    update public.profiles set role = null where role = p_key;
  elsif p_attribute = 'orientation' then
    update public.profiles set orientation = null where orientation = p_key;
  else
    update public.profiles set looking_for = array_remove(looking_for, p_key)
     where p_key = any (looking_for);
  end if;
  get diagnostics affected = row_count;

  delete from public.profile_attribute_options o
   where o.attribute = p_attribute and o.key = p_key;

  -- Iba počet, nikdy kto voľbu mal.
  perform private.audit('profile_option_delete', null, null, null,
    jsonb_build_object('attribute', p_attribute, 'key', p_key,
                       'label_sk', prev.label_sk, 'label_cs', prev.label_cs,
                       'affected_profiles', affected));
  return affected;
end;
$$;

revoke all on function public.admin_list_profile_options() from public, anon;
revoke all on function public.admin_save_profile_option(text, text, text, text) from public, anon;
revoke all on function public.admin_set_profile_option_active(text, text, boolean) from public, anon;
revoke all on function public.admin_move_profile_option(text, text, text) from public, anon;
revoke all on function public.admin_delete_profile_option(text, text) from public, anon;
grant execute on function public.admin_list_profile_options() to authenticated;
grant execute on function public.admin_save_profile_option(text, text, text, text) to authenticated;
grant execute on function public.admin_set_profile_option_active(text, text, boolean) to authenticated;
grant execute on function public.admin_move_profile_option(text, text, text) to authenticated;
grant execute on function public.admin_delete_profile_option(text, text) to authenticated;
