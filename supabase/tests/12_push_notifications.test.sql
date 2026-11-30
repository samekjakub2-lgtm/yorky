-- Web Push: fronta upozornení (iba príjemca + typ), triggery na správy a like-y,
-- claim_push_outbox iba pre service_role, save_push_subscription prevezme endpoint.
begin;
select plan(18);

-- A a B majú push odber, C nemá. C zablokoval A.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-00000000000a', 'https://push.example/a', 'key-a', 'auth-a'),
  ('00000000-0000-0000-0000-00000000000b', 'https://push.example/b', 'key-b', 'auth-b');
insert into public.conversations (id, user_a, user_b) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

-- Fronta je pre klientov nedostupná.
select ok(not has_table_privilege('authenticated', 'private.push_outbox', 'select'),
  'authenticated nečíta frontu upozornení');
select ok(not has_table_privilege('service_role', 'private.push_outbox', 'select'),
  'service_role nečíta frontu priamo, iba cez RPC');
select ok(not has_function_privilege('authenticated', 'public.claim_push_outbox()', 'execute'),
  'klient nemôže vyzdvihnúť frontu');
select ok(has_function_privilege('service_role', 'public.claim_push_outbox()', 'execute'),
  'service_role (send-push) frontu vyzdvihne');
select is(
  (select array_agg(column_name::text order by column_name)
     from information_schema.columns
    where table_schema = 'private' and table_name = 'push_outbox'),
  array['created_at', 'recipient_id', 'type'],
  'fronta drží iba príjemcu a typ – žiadny text ani odosielateľa');

-- Správy: A píše B dve správy → jedno upozornenie pre B.
insert into public.messages (conversation_id, sender_id, body) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'ahoj'),
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'si tu?');
select results_eq(
  $$ select recipient_id::text, type from private.push_outbox $$,
  $$ values ('00000000-0000-0000-0000-00000000000b', 'message') $$,
  'nová správa → jedno upozornenie pre príjemcu, nie pre odosielateľa');

-- Like: C lajkne A (bez odberu u C nevadí, odber má A).
delete from private.push_outbox;
insert into public.likes (liker_id, likee_id)
  values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
select results_eq(
  $$ select recipient_id::text, type from private.push_outbox $$,
  $$ values ('00000000-0000-0000-0000-00000000000a', 'like') $$,
  'nový like → upozornenie „like“ pre lajknutého');

-- A lajkne B späť → match pre B.
delete from private.push_outbox;
insert into public.likes (liker_id, likee_id)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
select results_eq(
  $$ select recipient_id::text, type from private.push_outbox $$,
  $$ values ('00000000-0000-0000-0000-00000000000b', 'match') $$,
  'vzájomný like → upozornenie „match“');

-- Príjemca bez odberu → nič sa nezaradí.
delete from private.push_outbox;
insert into public.likes (liker_id, likee_id)
  values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from private.push_outbox), 0, 'bez push odberu sa nič nezaradí');

-- Blok: C zablokoval A, A dostane like od C? Nie – nič sa nezaradí.
insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');
insert into public.likes (liker_id, likee_id)
  values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from private.push_outbox), 0, 'pri bloku sa upozornenie neposiela');

-- claim_push_outbox: prihlásený klient nemôže, service_role dostane odbery a typ.
insert into public.messages (conversation_id, sender_id, body) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'čau');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select * from public.claim_push_outbox() $$, '42501', null,
  'prihlásený používateľ nemôže vyzdvihnúť frontu');
select throws_ok($$ select * from private.push_outbox $$, '42501', null,
  'prihlásený používateľ nečíta frontu');

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select results_eq(
  $$ select endpoint, type from public.claim_push_outbox() $$,
  $$ values ('https://push.example/a'::text, 'message'::text) $$,
  'service_role dostane odber príjemcu a typ udalosti');
select is((select count(*)::int from public.claim_push_outbox()), 0,
  'vyzdvihnuté upozornenia sa z fronty zmažú');
reset role;

-- save_push_subscription
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select lives_ok(
  $$ select public.save_push_subscription('https://push.example/c', 'key-c', 'auth-c') $$,
  'C uloží odber');
select lives_ok(
  $$ select public.save_push_subscription('https://push.example/a', 'key-c2', 'auth-c2') $$,
  'C prevezme endpoint zariadenia, kde bol predtým prihlásený A');
select is((select count(*)::int from public.push_subscriptions), 2,
  'C vidí iba svoje dva odbery');
reset role;
select is(
  (select count(*)::int from public.push_subscriptions
    where user_id = '00000000-0000-0000-0000-00000000000a'),
  0, 'A už na prevzatom zariadení upozornenia nedostáva');

select * from finish();
rollback;
