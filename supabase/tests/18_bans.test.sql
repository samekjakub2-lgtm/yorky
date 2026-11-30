-- Ban: zabanovaný okamžite zmizne v Okolí, profile, lajkoch, matchoch a chate, jeho fotky
-- nikto nečíta, sám nemôže písať, lajkovať, začať konverzáciu ani meniť polohu.
-- Po odbanovaní sa všetko vráti.
begin;
select plan(26);

-- m = admin (aal2), A = bežný používateľ, B = bude zabanovaný, C = tretí
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b0', 'admin@example.com'),
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.com');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01');
insert into private.admin_users (user_id, role) values ('00000000-0000-0000-0000-0000000000b0', 'admin');
insert into private.user_locations (user_id, location) values
  ('00000000-0000-0000-0000-00000000000a', private.snap_to_grid(48.1486, 17.1077)),
  ('00000000-0000-0000-0000-00000000000b', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-00000000000c', private.snap_to_grid(48.1540, 17.1077));
insert into public.profile_photos (user_id, storage_path) values
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/1.jpg');
insert into storage.objects (bucket_id, name) values
  ('profile-photos', '00000000-0000-0000-0000-00000000000b/1.jpg');
insert into public.conversations (id, user_a, user_b) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
insert into public.messages (conversation_id, sender_id, body) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'ahoj');
insert into public.likes (liker_id, likee_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
insert into public.reports (reporter_id, reported_id, reason) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'spam');
insert into auth.sessions (id, user_id) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');

-- Pred banom A vidí B všade.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select ok('B' = any (select display_name from public.discover_nearby()), 'pred banom: B je v Okolí');
select is((select count(*)::int from public.list_conversations()), 1, 'pred banom: konverzácia s B');

-- Ban ---------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","aal":"aal2"}', true);
select lives_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-00000000000b', 'spam a obťažovanie') $$,
  'admin zabanuje B');
select throws_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-00000000000b', 'znova') $$,
  '23505', null, 'druhý ban toho istého účtu zlyhá');

reset role;
select is((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000000b'), 0,
  'session zabanovaného sú zmazané');
select is((select status::text from public.reports where reported_id = '00000000-0000-0000-0000-00000000000b'),
  'resolved', 'otvorené nahlásenia na B sú vyriešené');
select is(private.is_blocked_between('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  true, 'push upozornenia medzi A a B sa nevytvoria');

-- A už B nevidí.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select ok(not ('B' = any (select display_name from public.discover_nearby())), 'B zmizol z Okolia');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-00000000000b')), 0,
  'detail profilu B je prázdny');
select is((select count(*)::int from public.list_conversations()), 0, 'konverzácia s B zmizla');
select is((select count(*)::int from public.messages), 0, 'správy od B nie sú viditeľné');
select is((select count(*)::int from public.matches), 0, 'match s B nie je viditeľný');
select is((select count(*)::int from storage.objects where name like '00000000-0000-0000-0000-00000000000b/%'), 0,
  'fotky B v Storage nikto nečíta');
select throws_ok($$ select public.like_profile('00000000-0000-0000-0000-00000000000b') $$, '42501', null,
  'B sa nedá lajknúť');
select throws_ok($$ select public.start_conversation('00000000-0000-0000-0000-00000000000b') $$, '42501', null,
  's B sa nedá začať konverzácia');

-- B nemôže nič.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ insert into public.messages (conversation_id, sender_id, body)
  values ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'som tu') $$,
  '42501', null, 'zabanovaný nepošle správu');
select throws_ok($$ select public.like_profile('00000000-0000-0000-0000-00000000000c') $$, '42501', null,
  'zabanovaný nelajkuje');
select throws_ok($$ select public.start_conversation('00000000-0000-0000-0000-00000000000c') $$, '42501', null,
  'zabanovaný nezačne konverzáciu');
select throws_ok($$ select public.update_my_location(48.1, 17.1) $$, '42501', null,
  'zabanovaný nemení polohu');
select is((select count(*)::int from public.discover_nearby()), 0, 'zabanovaný nevidí nikoho v Okolí');
select throws_ok($$ insert into public.reports (reporter_id, reported_id, reason)
  values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c', 'spam') $$,
  '42501', null, 'zabanovaný nenahlasuje');
select is((select is_banned from public.my_account_status()), true, 'my_account_status: banned');

-- Odbanovanie -------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","aal":"aal2"}', true);
select lives_ok($$ select public.admin_unban_user('00000000-0000-0000-0000-00000000000b', 'omyl moderátora') $$,
  'admin odbanuje B');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select ok('B' = any (select display_name from public.discover_nearby()), 'po odbanovaní je B späť v Okolí');
select is((select count(*)::int from public.list_conversations()), 1, 'po odbanovaní je konverzácia späť');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select is_banned from public.my_account_status()), false, 'my_account_status: nie je banned');

select * from finish();
rollback;
