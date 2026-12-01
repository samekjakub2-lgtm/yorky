-- Swipovanie: profile_passes (RLS, iba RPC zápis, kaskáda), get_swipe_deck (bloky, ban,
-- inkognito, lajky, matche, passy a ich expirácia, filtre, žiadna poloha, rate limit),
-- record_swipe, rewind_last_swipe (Prémium overuje server), reset_passes.
begin;
select plan(44);

-- A = ja (Free, Bratislava). V okolí: B (ok), C (A ho zablokoval), D (zablokoval A),
-- E (inkognito, prémium), F (zabanovaný), 1 (A ho lajkol), 2 (match s A), 3 (aktívny pass),
-- 4 (expirovaný pass), 5 (rola top + fotka), 6 (Praha, > 100 km), 7 (Prémium cez Stripe),
-- 8 (ručné Prémium od admina).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e'), ('00000000-0000-0000-0000-00000000000f'),
  ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003'), ('00000000-0000-0000-0000-000000000004'),
  ('00000000-0000-0000-0000-000000000005'), ('00000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000007'), ('00000000-0000-0000-0000-000000000008');
insert into public.entitlements (user_id, is_premium) values
  ('00000000-0000-0000-0000-00000000000e', true),
  ('00000000-0000-0000-0000-000000000007', true);
insert into private.premium_grants (user_id, expires_at) values
  ('00000000-0000-0000-0000-000000000008', now() + interval '7 days');
insert into public.profiles (id, display_name, birth_date, is_incognito, role, bio) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false, null, null),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01', false, 'bottom', repeat('x', 300)),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', false, null, null),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1993-01-01', false, null, null),
  ('00000000-0000-0000-0000-00000000000e', 'E', '1994-01-01', true, null, null),
  ('00000000-0000-0000-0000-00000000000f', 'F', '1995-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000001', 'L1', '1996-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000002', 'M2', '1997-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000003', 'P3', '1998-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000004', 'X4', '1999-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000005', 'T5', '2000-01-01', false, 'top', null),
  ('00000000-0000-0000-0000-000000000006', 'G6', '1990-06-01', false, null, null),
  ('00000000-0000-0000-0000-000000000007', 'S7', '1989-01-01', false, null, null),
  ('00000000-0000-0000-0000-000000000008', 'R8', '1988-01-01', false, null, null);
-- Online je iba S7.
update public.profiles set last_active_at = now() - interval '1 day'
 where id <> '00000000-0000-0000-0000-000000000007';
insert into private.user_locations (user_id, location)
select id, private.snap_to_grid(48.1486, 17.1077) from auth.users
 where id <> '00000000-0000-0000-0000-000000000006';
insert into private.user_locations (user_id, location) values
  ('00000000-0000-0000-0000-000000000006', private.snap_to_grid(50.0755, 14.4378));
insert into public.profile_photos (user_id, storage_path, position) values
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005/a.jpg', 0),
  ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000005/b.jpg', 1);
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000f', 'test ban');
insert into public.likes (liker_id, likee_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001'),
  -- B lajkol A – B sa v balíčku nesmie nijako zvýhodniť ani skryť.
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
insert into public.matches (user_a, user_b) values
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a');
insert into public.profile_passes (user_id, passed_user_id, created_at, expires_at) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003', now(), now() + interval '30 days'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000004',
   now() - interval '40 days', now() - interval '10 days'),
  -- cudzí pass (7 → B)
  ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-00000000000b', now(), now() + interval '30 days');

-- ---------------------------------------------------------------- tabuľka a granty
select ok((select relrowsecurity from pg_class where oid = 'public.profile_passes'::regclass),
  'RLS na profile_passes je zapnuté');
select ok(not has_table_privilege('anon', 'public.profile_passes', 'select'), 'anon nemá prístup');
select ok(not has_table_privilege('authenticated', 'public.profile_passes', 'insert')
      and not has_table_privilege('authenticated', 'public.profile_passes', 'update'),
  'klient nemá insert/update (zápis iba RPC)');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select is((select count(*)::int from public.profile_passes), 2, 'A vidí iba svoje 2 passy');
select throws_ok($$ insert into public.profile_passes (user_id, passed_user_id)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'priamy INSERT je zakázaný');
select throws_ok($$ update public.profile_passes set expires_at = now() + interval '10 years' $$,
  '42501', null, 'priamy UPDATE je zakázaný');

-- ---------------------------------------------------------------- balíček
select set_eq(
  $$ select id from public.get_swipe_deck() $$,
  $$ values ('00000000-0000-0000-0000-00000000000b'::uuid), ('00000000-0000-0000-0000-000000000004'),
            ('00000000-0000-0000-0000-000000000005'), ('00000000-0000-0000-0000-000000000007'),
            ('00000000-0000-0000-0000-000000000008') $$,
  'deck vylúči seba, bloky oboma smermi, inkognito, ban, lajknutých, matche, aktívne passy a > 100 km; expirovaný pass sa vráti');
select is((select bio_preview from public.get_swipe_deck()
            where id = '00000000-0000-0000-0000-00000000000b'), repeat('x', 140),
  'bio je iba náhľad 140 znakov');
select is((select photo_paths from public.get_swipe_deck()
            where id = '00000000-0000-0000-0000-000000000005'),
  array['00000000-0000-0000-0000-000000000005/a.jpg', '00000000-0000-0000-0000-000000000005/b.jpg'],
  'fotky v poradí');
select ok((select bool_and(distance_bucket_km = 0) from public.get_swipe_deck()),
  'vzdialenosť iba ako pásmo (< 1 km = 0)');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
          unnest(p.proargnames, p.proargmodes) as a(name, mode)
    where n.nspname = 'public' and p.proname in ('get_swipe_deck', 'rewind_last_swipe')
      and a.mode = 't'
      and a.name ~* '(lat|lng|lon|location|geo|meters|coord|active_at)'),
  0, 'výstup bez polohy a času aktivity');
select set_eq($$ select id from public.get_swipe_deck(p_roles => array['top']) $$,
  $$ values ('00000000-0000-0000-0000-000000000005'::uuid) $$, 'filter roly');
select set_eq($$ select id from public.get_swipe_deck(p_with_photo => true) $$,
  $$ values ('00000000-0000-0000-0000-000000000005'::uuid) $$, 'filter s fotkou');
select set_eq($$ select id from public.get_swipe_deck(p_age_min => 34) $$,
  $$ values ('00000000-0000-0000-0000-00000000000b'::uuid), ('00000000-0000-0000-0000-000000000007'),
            ('00000000-0000-0000-0000-000000000008') $$, 'filter veku');
select set_eq($$ select id from public.get_swipe_deck(p_online_only => true) $$,
  $$ values ('00000000-0000-0000-0000-000000000007'::uuid) $$, 'filter online');
select is((select count(*)::int from public.get_swipe_deck(
            p_exclude => array['00000000-0000-0000-0000-00000000000b'::uuid,
                               '00000000-0000-0000-0000-000000000005'::uuid])), 3,
  'p_exclude vynechá karty, ktoré klient už má');
select is((select count(*)::int from public.get_swipe_deck(p_limit => 2)), 2, 'limit dávky');
select throws_ok($$ select * from public.get_swipe_deck(p_age_min => 10) $$, '22023', null,
  'neplatný filter');
select throws_ok($$ select * from public.get_swipe_deck(p_roles => array['king']) $$, '22023', null,
  'neplatná rola');
select throws_ok($$ select * from private.swipe_cards('00000000-0000-0000-0000-00000000000a',
  20, null, null, null, null, null, false, false) $$, '42501', null, 'klient nevolá interný helper');

-- ---------------------------------------------------------------- record_swipe
select throws_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-00000000000b', 'maybe') $$,
  '22023', null, 'neplatný smer');
select throws_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-00000000000a', 'pass') $$,
  '22023', null, 'seba nie');
select throws_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-00000000000d', 'pass') $$,
  '42501', null, 'pass na blokujúceho nie');
select throws_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-00000000000d', 'like') $$,
  '42501', null, 'like na blokujúceho nie');

select is((select is_match from public.record_swipe('00000000-0000-0000-0000-000000000005', 'pass')),
  false, 'pass T5');
select ok((select expires_at > now() + interval '29 days' from public.profile_passes
            where passed_user_id = '00000000-0000-0000-0000-000000000005'), 'pass platí 30 dní');
select ok(not exists (select 1 from public.get_swipe_deck() where id = '00000000-0000-0000-0000-000000000005'),
  'T5 zmizne z balíčka');
select lives_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-000000000004', 'pass') $$,
  'pass na expirovaný pass ho obnoví (upsert)');
select ok((select expires_at > now() from public.profile_passes
            where passed_user_id = '00000000-0000-0000-0000-000000000004'), 'expirácia posunutá');

select is((select is_match from public.record_swipe('00000000-0000-0000-0000-00000000000b', 'like')),
  true, 'vzájomný like = match');
select ok(exists (select 1 from public.matches
                  where user_a = '00000000-0000-0000-0000-00000000000a'
                    and user_b = '00000000-0000-0000-0000-00000000000b'), 'match vznikol');
select is((select is_match from public.record_swipe('00000000-0000-0000-0000-000000000003', 'like')),
  false, 'like bez vzájomnosti');
select ok(not exists (select 1 from public.profile_passes
                      where passed_user_id = '00000000-0000-0000-0000-000000000003'), 'like zmaže pass');

-- ---------------------------------------------------------------- rewind (Prémium)
select throws_ok($$ select * from public.rewind_last_swipe() $$, 'P0402', null,
  'Free používateľ dostane P0402');
select is((select count(*)::int from public.profile_passes), 2, 'Free rewind nič nezmazal');

-- 7 (Stripe Prémium): pass na 5 teraz, na B pred 2 dňami (mimo 24 h).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000007"}', true);
select lives_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-000000000005', 'pass') $$,
  '7 preskočí T5');
reset role;
update public.profile_passes set created_at = now() - interval '2 days'
 where user_id = '00000000-0000-0000-0000-000000000007'
   and passed_user_id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000007"}', true);
select is((select id from public.rewind_last_swipe()), '00000000-0000-0000-0000-000000000005'::uuid,
  'Prémium vráti posledný pass ako kartu');
select throws_ok($$ select * from public.rewind_last_swipe() $$, 'P0002', null,
  'pass starší ako 24 h sa nevracia');

-- 8 (ručné Prémium od admina) – rewind funguje tiež.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000008"}', true);
select lives_ok($$ select * from public.record_swipe('00000000-0000-0000-0000-000000000005', 'pass') $$,
  '8 preskočí T5');
select is((select count(*)::int from public.rewind_last_swipe()), 1, 'ručné Prémium tiež platí');

-- ---------------------------------------------------------------- reset a kaskáda
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is(public.reset_passes(), 2, 'reset zmaže vlastné passy');
reset role;
select is((select count(*)::int from public.profile_passes
            where user_id = '00000000-0000-0000-0000-000000000007'), 1, 'cudzie passy ostali');
delete from public.profiles where id = '00000000-0000-0000-0000-00000000000b';
select is((select count(*)::int from public.profile_passes
            where passed_user_id = '00000000-0000-0000-0000-00000000000b'), 0,
  'zmazanie účtu zmaže aj passy, ktoré dostal');

-- ---------------------------------------------------------------- rate limit
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004"}', true);
select throws_ok($$ select count(*) from (select public.get_swipe_deck() from generate_series(1, 13)) x $$,
  'P0429', null, 'rate limit na balíček');

select * from finish();
rollback;
