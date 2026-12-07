-- Okolie: úryvok bio a štítok NOVÝ (bio_preview, is_new) bez dátumu vzniku profilu.
begin;
select plan(9);

-- A (prihlásený), B (nový, dlhé bio), C (starý profil, bez bio), D (inkognito, nový)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000d', true);
insert into public.profiles (id, display_name, birth_date, bio, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', current_date - interval '30 years', null, false),
  ('00000000-0000-0000-0000-00000000000b', 'B', current_date - interval '25 years', repeat('x', 200), false),
  ('00000000-0000-0000-0000-00000000000c', 'C', current_date - interval '40 years', null, false),
  ('00000000-0000-0000-0000-00000000000d', 'D', current_date - interval '28 years', 'ahoj', true);
update public.profiles set created_at = now() - interval '30 days'
 where id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
update public.profiles set created_at = now() - interval '2 days'
 where id in ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000d');
insert into private.user_locations (user_id, location)
select id, private.snap_to_grid(48.1513, 17.1077) from public.profiles;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select is((select is_new from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000b'),
  true, 'profil mladší ako 7 dní je NOVÝ');
select is((select is_new from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000c'),
  false, 'starší profil nie je NOVÝ');
select is((select char_length(bio_preview) from public.discover_nearby()
            where id = '00000000-0000-0000-0000-00000000000b'),
  90, 'úryvok bio má najviac 90 znakov');
select is((select bio_preview from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000c'),
  null, 'bez bio je úryvok null');
select is((select count(*)::int from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000d'),
  0, 'inkognito (aj nový) profil v Okolí nie je');
select is((select array_agg(display_name order by display_name) from public.discover_nearby()),
  array['B', 'C'], 'Okolie vracia rovnakých ľudí ako doteraz');

reset role;
-- Žiadny dátum ani čas (vznik profilu, aktivita) vo výsledku discover_nearby.
select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'discover_nearby'
      and exists (
        select 1 from unnest(p.proargnames, p.proargmodes) as a(name, mode)
         where a.mode in ('o', 't', 'b')
           and a.name in ('created_at', 'last_active_at', 'status_expires_at', 'bio')
      )),
  0, 'discover_nearby nevracia dátumy ani celé bio');
select ok(not has_function_privilege('anon', 'public.discover_nearby(integer, integer, integer, integer, text[], text[], boolean, boolean)', 'execute'),
  'anon nemôže volať discover_nearby');
select ok(not has_function_privilege('authenticated', 'public.nearby_profiles(integer, integer, integer, integer, text[], text[], boolean, boolean)', 'execute'),
  'klient nemôže volať internú nearby_profiles');

select * from finish();
rollback;
