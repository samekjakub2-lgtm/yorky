-- „Ďalej od teba“ (discover_farther), radenie ľudí so skrytou vzdialenosťou na koniec
-- (Okolie, Karty, Príbehy) a has_my_location.
begin;
select plan(27);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- 1 = ja (Bratislava). Okolie: 2 (~5 km), 3 (skrytá vzdialenosť, < 1 km), 4 (~10 km).
-- Ďaleko: 10 Praha, 11 Košice, 12 Praha skrytá, 13 Praha inkognito, 14 Praha ban,
-- 15 Praha zablokovaný mnou, 16 Praha blokuje mňa, 17 Berlín (mimo SK/CZ), 18 bez polohy.
insert into auth.users (id) select pg_temp.u(i) from generate_series(1, 60) i;
insert into public.entitlements (user_id, is_premium) values (pg_temp.u(13), true);
insert into public.profiles (id, display_name, birth_date, role, hide_distance, is_incognito, last_active_at)
  select pg_temp.u(i), 'U' || i, '1990-01-01', case when i = 11 then 'top' end,
         i in (3, 12), i = 13, now() - interval '1 hour'
    from unnest(array[1, 2, 3, 4, 10, 11, 12, 13, 14, 15, 16, 17, 18]) i;
insert into private.user_locations (user_id, location)
  select pg_temp.u(i), private.snap_to_grid(lat, lng) from (values
    (1, 48.1486, 17.1077), (2, 48.1986, 17.1077), (3, 48.1513, 17.1077), (4, 48.2436, 17.1077),
    (10, 50.0755, 14.4378), (11, 48.7164, 21.2611), (12, 50.0755, 14.4378), (13, 50.0755, 14.4378),
    (14, 50.0755, 14.4378), (15, 50.0755, 14.4378), (16, 50.0755, 14.4378), (17, 52.5200, 13.4050)
  ) v(i, lat, lng);
insert into private.user_bans (user_id, reason) values (pg_temp.u(14), 'test ban');
insert into public.blocks (blocker_id, blocked_id) values
  (pg_temp.u(15), pg_temp.u(1)), (pg_temp.u(1), pg_temp.u(16));
insert into storage.objects (bucket_id, name)
  select 'stories', pg_temp.u(i) || '/10000000-0000-0000-0000-' || lpad(i::text, 12, '0') || '.jpg'
    from unnest(array[2, 3, 4]) i;
insert into public.stories (user_id, photo_path, created_at, expires_at)
  select pg_temp.u(i), pg_temp.u(i) || '/10000000-0000-0000-0000-' || lpad(i::text, 12, '0') || '.jpg',
         now(), now() + interval '24 hours'
    from unnest(array[2, 3, 4]) i;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1))::text, true);

-- ---- Radenie: skrytá vzdialenosť na konci ------------------------------------
select is((select array_agg(display_name) from public.discover_nearby()), array['U2', 'U4', 'U3'],
  'Okolie: skrytá vzdialenosť na konci, hoci je najbližšie');
select is((select array_agg(display_name) from public.get_swipe_deck()), array['U2', 'U4', 'U3'],
  'Karty: skrytá vzdialenosť na konci');
select is((select array_agg(display_name) from public.nearby_stories()), array['U2', 'U4', 'U3'],
  'Príbehy: skrytá vzdialenosť na konci');
select is((select distance_bucket_km from public.discover_nearby() where display_name = 'U3'), null::smallint,
  'skrytá vzdialenosť nemá pásmo');
-- Presun človeka so skrytou vzdialenosťou poradie nezmení.
reset role;
update private.user_locations set location = private.snap_to_grid(48.9, 17.1077) where user_id = pg_temp.u(3);
set local role authenticated;
select is((select array_agg(display_name) from public.discover_nearby()), array['U2', 'U4', 'U3'],
  'poradie nezávisí od polohy človeka so skrytou vzdialenosťou');

-- ---- Ďalej od teba ----------------------------------------------------------
select is((select array_agg(display_name) from public.discover_farther()), array['U10', 'U11', 'U12'],
  'Praha, Košice a na konci skrytá vzdialenosť; bez okolia, inkognita, banu, blokov, Berlína a ľudí bez polohy');
select ok((select bool_and(distance_bucket_km >= 100 and distance_bucket_km % 5 = 0)
             from public.discover_farther() where display_name in ('U10', 'U11')),
  'vzdialenosť iba v pásmach po 5 km');
select is((select distance_bucket_km from public.discover_farther() where display_name = 'U12'), null::smallint,
  'skrytá vzdialenosť ostáva skrytá');
select is((select array_agg(display_name) from public.discover_farther(p_roles => array['top'])), array['U11'],
  'filtre platia aj tu');
select is((select count(*)::int from public.discover_farther(p_age_min => 60)), 0, 'filter veku platí');
select is((select count(*)::int from public.discover_farther(p_with_photo => true)), 0, 'filter fotky platí');
select is((select count(*)::int from public.discover_farther(p_online_only => true)), 0, 'filter online platí');
select throws_ok($$ select * from public.discover_farther(p_age_min => 5) $$, '22023', null,
  'neplatné filtre odmietne');
select throws_ok($$ select * from private.discovery_people(auth.uid(), true, null, null, null, null, false, false) $$,
  '42501', null, 'internú funkciu klient nevolá');

-- Hranica 15 aktívnych: 3 + 11 = 14 → sekcia je, 15. ju skryje, neaktívny sa nepočíta.
reset role;
insert into public.profiles (id, display_name, birth_date, last_active_at)
  select pg_temp.u(i), 'N' || i, '1990-01-01', now() - interval '1 hour' from generate_series(30, 40) i;
insert into public.profiles (id, display_name, birth_date, last_active_at)
  values (pg_temp.u(41), 'N41', '1990-01-01', now() - interval '31 days');
insert into private.user_locations (user_id, location)
  select pg_temp.u(i), private.snap_to_grid(48.1486, 17.1077) from generate_series(30, 41) i;
set local role authenticated;
select is((select count(*)::int from public.discover_nearby()), 15, 'v okolí je 15 ľudí, z toho 14 aktívnych');
select is((select count(*)::int from public.discover_farther()), 3, '14 aktívnych = sekcia sa ukáže');
reset role;
update public.profiles set last_active_at = now() - interval '29 days' where id = pg_temp.u(41);
set local role authenticated;
select is((select count(*)::int from public.discover_farther()), 0, '15 aktívnych = sekcia je prázdna');
select is((select array_agg(display_name) from public.discover_farther(p_roles => array['top'])), array['U11'],
  'do hranice sa rátajú iba ľudia, ktorí prejdú filtrami');

-- Volajúci bez polohy, zabanovaný, bez relácie.
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(18))::text, true);
select is((select count(*)::int from public.discover_farther()), 0, 'bez polohy nič');
select is(public.has_my_location(), false, 'has_my_location: bez polohy nie');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(14))::text, true);
select is((select count(*)::int from public.discover_farther()), 0, 'zabanovaný nevidí nikoho');
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1))::text, true);
select is(public.has_my_location(), true, 'has_my_location: s polohou áno');
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select * from public.discover_farther() $$, '42501', null, 'bez relácie zlyhá');
select throws_ok($$ select public.has_my_location() $$, '42501', null, 'has_my_location bez relácie zlyhá');

-- Limit volaní.
reset role;
update private.rate_limits set hits = 30, window_start = now() where action = 'discover_farther';
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1))::text, true);
select throws_ok($$ select * from public.discover_farther() $$, 'P0429', null, 'limit 30 za minútu');

reset role;
select ok(not has_function_privilege('anon', 'public.discover_farther(integer, integer, text[], text[], boolean, boolean)', 'execute')
      and not has_function_privilege('anon', 'public.has_my_location()', 'execute'),
  'neprihlásený nič z toho nevolá');
select is(
  (select count(*)::int from pg_proc p, unnest(p.proargnames, p.proargmodes) a(name, mode)
    where p.proname = 'discover_farther' and p.pronamespace = 'public'::regnamespace
      and a.mode = 't' and a.name in ('activity_rank', 'is_active', 'last_active_at', 'created_at')),
  0, 'discover_farther nevracia aktivitu ani dátumy');

select * from finish();
rollback;
