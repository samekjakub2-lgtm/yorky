-- =============================================================================
-- Yorky – profilové fotky ako album: zmena poradia a výber profilovej (hlavnej) fotky
--
-- Hlavná fotka je všade tá s najnižšou `profile_photos.position` (discover_nearby, get_profile,
-- swipe, chat…). Výber profilovej = presun danej fotky na začiatok poradia. RPC
-- reorder_my_photos prečísluje všetky moje fotky naraz 0…n-1 podľa poradia ID z klienta.
--
-- Aby sa poradie dalo prehodiť jedným UPDATE, unikát (user_id, position) je teraz DEFERRABLE
-- INITIALLY IMMEDIATE – kontroluje sa na konci príkazu, nie po každom riadku. Nikto nepoužíva
-- tento unikát ako arbiter pre ON CONFLICT (to deferrable obmedzenie nedovolí).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [-] nová tabuľka: žiadna
--   [-] blokovanie: netýka sa (iba vlastné fotky)
--   [x] security definer funkcia: kontrola auth.uid(), set search_path = '', rate limit
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC (vracia void)
--   [x] pgTAP test v supabase/tests/38_profile_photos_reorder.test.sql
--   [x] spätne kompatibilná: stará verzia appky ďalej funguje (stĺpce sa nemenia)
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

alter table public.profile_photos drop constraint profile_photos_user_id_position_key;
alter table public.profile_photos
  add constraint profile_photos_user_id_position_key unique (user_id, position)
  deferrable initially immediate;

-- Prečísluje VŠETKY moje fotky podľa poradia v poli (prvá = profilová). Pole musí obsahovať
-- presne moje fotky, každú raz – inak 22023 (cudzie či neexistujúce ID tak nič neprezradí).
create or replace function public.reorder_my_photos(p_photo_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  wanted integer := coalesce(cardinality(p_photo_ids), 0);
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  perform private.check_rate_limit('reorder_photos', 60, interval '10 minutes');

  if wanted = 0
     or wanted <> (select count(distinct x) from unnest(p_photo_ids) as x)
     or wanted <> (select count(*) from public.profile_photos ph where ph.user_id = uid)
     or wanted <> (select count(*) from public.profile_photos ph
                    where ph.user_id = uid and ph.id = any (p_photo_ids)) then
    raise exception 'photo list must contain exactly all own photos' using errcode = '22023';
  end if;

  update public.profile_photos ph
     set position = (o.ord - 1)::smallint
    from unnest(p_photo_ids) with ordinality as o (id, ord)
   where ph.id = o.id
     and ph.user_id = uid
     and ph.position is distinct from (o.ord - 1)::smallint;
end;
$$;

revoke all on function public.reorder_my_photos(uuid[]) from public, anon;
grant execute on function public.reorder_my_photos(uuid[]) to authenticated;
