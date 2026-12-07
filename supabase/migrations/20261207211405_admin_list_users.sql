-- =============================================================================
-- Yorky – admin: zoznam používateľov
--
-- Nová RPC admin_list_users: prehľadný zoznam účtov v admin paneli (najnovšie hore, stránkovanie,
-- filter všetci / prémium / zabanovaní / overení / bez profilu). E-mail iba maskovaný, žiadna poloha
-- ani čas aktivity. Každé zobrazenie strany sa zapíše do audit logu (filter + offset, žiadne dáta).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [-] nová tabuľka: žiadna
--   [-] väzba na profiles / auth.users: nič nové
--   [-] blokovanie: netýka sa (moderátor vidí všetky účty, rovnako ako admin_search_users)
--   [x] security definer funkcie: private.require_staff('moderator') (auth.uid() + aal2) a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/35_admin_list_users.test.sql (+ 17_admin_rbac ju skontroluje sama)
--   [x] migrácia je spätne kompatibilná s bežiacou verziou aplikácie (iba nová funkcia)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

create function public.admin_list_users(
  p_filter text default 'all',
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  display_name text,
  age integer,
  email_masked text,
  has_profile boolean,
  is_banned boolean,
  is_premium boolean,
  is_verified boolean,
  created_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  f text := coalesce(p_filter, 'all');
  lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  off integer := least(greatest(coalesce(p_offset, 0), 0), 100000);
  found_count integer;
begin
  perform private.require_staff('moderator');
  if f not in ('all', 'premium', 'banned', 'verified', 'no_profile') then
    raise exception 'invalid filter' using errcode = '22023';
  end if;

  return query
  select u.id, p.display_name, extract(year from age(p.birth_date))::integer,
         private.mask_email(u.email), p.id is not null, private.is_banned(u.id),
         private.has_premium(u.id), coalesce(p.is_verified, false), u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
   where case f
           when 'premium' then private.has_premium(u.id)
           when 'banned' then private.is_banned(u.id)
           when 'verified' then coalesce(p.is_verified, false)
           when 'no_profile' then p.id is null
           else true
         end
   order by u.created_at desc, u.id desc
   limit lim
  offset off;

  get diagnostics found_count = row_count;
  perform private.audit('user_list', null, null, null,
    jsonb_build_object('filter', f, 'offset', off, 'results', found_count));
end;
$$;

revoke all on function public.admin_list_users(text, integer, integer) from public, anon;
grant execute on function public.admin_list_users(text, integer, integer) to authenticated;
