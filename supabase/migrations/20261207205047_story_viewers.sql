-- =============================================================================
-- Yorky – kto si pozrel môj príbeh
--
-- Autor príbehu vidí zoznam divákov (meno, vek, hlavná fotka, odznak) – ako na IG. Inkognito
-- divák sa nezapisuje vôbec (mark_story_viewed); zoznam navyše vynechá divákov, s ktorými je
-- blok alebo ban (oboma smermi), a tých, čo sú teraz inkognito. Čas zobrazenia sa nevracia,
-- iba poradie (najnovší prvý).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: žiadna
--   [x] blokovanie a ban oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcia: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou ani časom v návratových hodnotách
--   [x] pgTAP test v supabase/tests/34_story_viewers.test.sql
--   [x] spätne kompatibilná: iba nová funkcia
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

create or replace function public.story_viewers(p_story_id uuid)
returns table (
  user_id uuid,
  display_name text,
  age integer,
  avatar_path text,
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
  -- Iba vlastný (aj expirovaný, kým ho purge nezmaže) príbeh; cudzí = rovnaké ako neexistujúci.
  if not exists (select 1 from public.stories s where s.id = p_story_id and s.user_id = uid) then
    raise exception 'not found' using errcode = 'P0002';
  end if;

  return query
  select p.id,
         p.display_name,
         extract(year from age(p.birth_date))::integer,
         (select ph.storage_path from public.profile_photos ph
           where ph.user_id = p.id order by ph.position limit 1),
         p.is_verified
    from private.story_views v
    join public.profiles p on p.id = v.viewer_id
   where v.story_id = p_story_id
     and not p.is_incognito
     and not private.is_blocked_with(p.id)
   order by v.viewed_at desc, p.id
   limit 500;
end;
$$;
revoke all on function public.story_viewers(uuid) from public, anon;
grant execute on function public.story_viewers(uuid) to authenticated;
