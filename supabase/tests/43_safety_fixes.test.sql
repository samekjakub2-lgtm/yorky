-- Zoznam zablokovaných a odblokovanie, limity správ a nových chatov, push na nové nahlásenie.
begin;
select plan(26);

insert into auth.users (id) select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid
  from generate_series(1, 60) i;
insert into public.profiles (id, display_name, birth_date, created_at)
  select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid, 'U' || i, '1990-01-01',
         case when i = 2 then now() else now() - interval '10 days' end
    from generate_series(1, 60) i;
-- 1 = starší účet, 2 = nový účet, 3 = admin, 4 = moderátor, 5 = bežný používateľ s odberom.
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-000000000003', 'admin'),
  ('00000000-0000-0000-0000-000000000004', 'moderator');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-000000000003', 'https://push.example/3', 'p', 'a'),
  ('00000000-0000-0000-0000-000000000004', 'https://push.example/4', 'p', 'a'),
  ('00000000-0000-0000-0000-000000000005', 'https://push.example/5', 'p', 'a');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000006'),
  ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000001');

-- ---- Zablokovaní ľudia ------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.list_blocked_users()', 'execute'),
  'neprihlásený nevolá list_blocked_users');
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select * from public.list_blocked_users() $$, '42501', null, 'bez relácie zlyhá');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);
select results_eq($$ select user_id::text, display_name from public.list_blocked_users() $$,
  $$ values ('00000000-0000-0000-0000-000000000006', 'U6') $$,
  'vidím iba koho som zablokoval ja, nie kto zablokoval mňa');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-000000000006')), 0,
  'zablokovaný profil nevidím');
delete from public.blocks where blocked_id = '00000000-0000-0000-0000-000000000006';
select is((select count(*)::int from public.list_blocked_users()), 0, 'po odblokovaní je zoznam prázdny');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-000000000006')), 1,
  'odblokovaný profil znova vidím');
delete from public.blocks where blocker_id = '00000000-0000-0000-0000-000000000007';
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-000000000007')), 0,
  'cudzí blok zrušiť nemôžem');
reset role;
select is((select count(*)::int from public.blocks
            where blocker_id = '00000000-0000-0000-0000-000000000007'), 1, 'cudzí blok ostal');

-- ---- Nové chaty -------------------------------------------------------------
set local role authenticated;
select lives_ok($$ select public.start_conversation(
    ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid)
  from generate_series(10, 39) i $$, 'starší účet začne 30 nových chatov');
select throws_ok($$ select public.start_conversation('00000000-0000-0000-0000-000000000032') $$,
  'P0429', null, '31. nový chat za hodinu nie');
select lives_ok($$ select public.start_conversation('00000000-0000-0000-0000-00000000000a') $$,
  'existujúci chat sa otvorí aj po vyčerpaní limitu');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002"}', true);
select lives_ok($$ select public.start_conversation(
    ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid)
  from generate_series(10, 24) i $$, 'nový účet začne 15 chatov');
select throws_ok($$ select public.start_conversation('00000000-0000-0000-0000-000000000032') $$,
  'P0429', null, '16. chat nového účtu nie');

-- ---- Textové správy ---------------------------------------------------------
select lives_ok($$ insert into public.messages (conversation_id, sender_id, body)
  select public.start_conversation('00000000-0000-0000-0000-00000000000a'),
         '00000000-0000-0000-0000-000000000002', 'ahoj ' || i
    from generate_series(1, 30) i $$, '30 správ za minútu prejde');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, body)
  values (public.start_conversation('00000000-0000-0000-0000-00000000000a'),
          '00000000-0000-0000-0000-000000000002', 'x') $$, 'P0429', null, '31. správa za minútu nie');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ insert into public.messages (conversation_id, sender_id, body)
  values (public.start_conversation('00000000-0000-0000-0000-000000000002'),
          '00000000-0000-0000-0000-00000000000a', 'odpoveď') $$, 'limit je na odosielateľa');
reset role;
update private.rate_limits set hits = 600
  where user_id = '00000000-0000-0000-0000-00000000000a' and action = 'chat_text_hour';
set local role authenticated;
select throws_ok($$ insert into public.messages (conversation_id, sender_id, body)
  values (public.start_conversation('00000000-0000-0000-0000-000000000002'),
          '00000000-0000-0000-0000-00000000000a', 'x') $$, 'P0429', null, 'hodinový limit 600');

-- ---- Nahlásenia -------------------------------------------------------------
reset role;
delete from private.push_outbox;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);
select lives_ok($$ insert into public.reports (reporter_id, reported_id, reason) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'underage') $$,
  'používateľ nahlási');
reset role;
select results_eq($$ select recipient_id::text, type from private.push_outbox order by 1 $$,
  $$ values ('00000000-0000-0000-0000-000000000003', 'report'),
            ('00000000-0000-0000-0000-000000000004', 'report') $$,
  'upozornenie dostane admin aj moderátor, nahlásený nie');
delete from private.push_outbox;
insert into public.reports (reporter_id, reported_id, reason) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'other');
select results_eq($$ select recipient_id::text from private.push_outbox $$,
  $$ values ('00000000-0000-0000-0000-000000000003') $$, 'nahlásený moderátor sa o tom nedozvie');
delete from private.push_outbox;
delete from public.push_subscriptions;
set local role authenticated;
select lives_ok($$ insert into public.reports (reporter_id, reported_id, reason)
  select '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'spam'
    from generate_series(1, 18) $$, 'bez odberov nahlásenie funguje, 20 za hodinu prejde');
select throws_ok($$ insert into public.reports (reporter_id, reported_id, reason) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005', 'spam') $$,
  'P0429', null, '21. nahlásenie za hodinu nie');
reset role;
select is((select count(*)::int from private.push_outbox), 0, 'bez odberu sa nič nezaradí');

-- ---- Interné funkcie --------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'private.push_on_report()', 'execute'),
  'push_on_report klient nevolá');
select ok(not has_function_privilege('authenticated', 'private.check_chat_text()', 'execute'),
  'check_chat_text klient nevolá');
select ok(not has_function_privilege('authenticated', 'private.limit_reports()', 'execute'),
  'limit_reports klient nevolá');

select * from finish();
rollback;
