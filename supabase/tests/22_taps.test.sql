-- Žmurknutia: iba cez RPC send_tap, 1× za 24 h tomu istému (vynúti DB), blok a ban oboma
-- smermi, diskrétny push, zoznam 30 dní, cudzie tapy nečitateľné, kaskáda pri zmazaní.
begin;
select plan(27);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000e', true);
insert into public.profiles (id, display_name, birth_date, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01', false),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', false),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1993-01-01', false),
  ('00000000-0000-0000-0000-00000000000e', 'E', '1994-01-01', true);
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-00000000000b', 'https://push.example/b', 'p', 'a'),
  ('00000000-0000-0000-0000-00000000000c', 'https://push.example/c', 'p', 'a');
-- D zablokoval A.
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');

select ok((select relrowsecurity from pg_class where oid = 'public.taps'::regclass), 'RLS na taps je zapnuté');
select ok(not has_table_privilege('authenticated', 'public.taps', 'insert')
      and not has_table_privilege('authenticated', 'public.taps', 'update')
      and not has_table_privilege('authenticated', 'public.taps', 'delete'),
  'klient nemá insert/update/delete na taps');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select throws_ok($$ insert into public.taps (sender_id, receiver_id, tap_type)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b', 'wave') $$,
  '42501', null, 'priamy INSERT je zakázaný');
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000a', 'wave') $$, '22023', null,
  'sebe nie');
select lives_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000b', 'wave') $$, 'A žmurkne na B');
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000b', 'wave') $$, 'P0409', null,
  'druhý tap do 24 h zlyhá');
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000b', 'fire') $$, 'P0409', null,
  'aj iným typom');
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000d', 'eyes') $$, '42501', null,
  'blokujúcemu nie');
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000e', 'eyes') $$, 'P0002', null,
  'profilu v inkognite nie');
select is((select can_tap from public.get_profile('00000000-0000-0000-0000-00000000000b')), false,
  'get_profile: B už nemôžem žmurknúť');
select is((select can_tap from public.get_profile('00000000-0000-0000-0000-00000000000c')), true,
  'get_profile: C áno');

-- D (blokujúci) nemôže žmurknúť A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
select throws_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000a', 'wave') $$, '42501', null,
  'blok platí oboma smermi');

reset role;
select is((select count(*)::int from private.push_outbox
            where recipient_id = '00000000-0000-0000-0000-00000000000b' and type = 'tap'), 1,
  'B má v push fronte iba typ tap (bez mena)');
select is((select tap_type::text from public.taps where receiver_id = '00000000-0000-0000-0000-00000000000b'),
  'wave', 'v DB je jeden tap');

-- Po 24 h sa dá znova (posunieme pôvodný tap do minulosti).
update public.taps set created_at = now() - interval '25 hours'
  where sender_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000b', 'fire') $$, 'po 24 h znova');

-- B vidí od A iba posledný tap, A nevidí cudzie tapy.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.list_taps()), 1, 'B má jedno žmurknutie (posledné od A)');
select is((select tap_type::text || '/' || display_name || '/' || can_tap_back from public.list_taps()),
  'fire/A/true', 'list_taps: typ, meno a možnosť žmurknúť späť');
select lives_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000a', 'eyes') $$, 'B žmurkne späť');
select is((select can_tap_back from public.list_taps()), false, 'potom už can_tap_back = false');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from public.taps), 0, 'C nevidí cudzie tapy');

-- Staršie ako 30 dní sa nezobrazujú.
reset role;
update public.taps set created_at = created_at - interval '31 days'
  where sender_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.list_taps()), 0, 'tapy staršie ako 30 dní sa nezobrazia');
select is((select count(*)::int from public.taps where sender_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'ani cez select');

-- Inkognito E žmurkne na C → C to vidí a môže žmurknúť späť.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
select lives_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000c', 'wave') $$,
  'používateľ v inkognite môže žmurknúť');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select lives_ok($$ select public.send_tap('00000000-0000-0000-0000-00000000000e', 'wave') $$,
  'C môže žmurknúť späť aj inkognito profilu, ktorý žmurkol jemu');

-- Blok skryje tapy.
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.list_taps()), 0, 'po bloku C nevidí tap od E');

-- Zmazanie účtu zmaže tapy oboch smerov.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000e';
select is((select count(*)::int from public.taps
            where '00000000-0000-0000-0000-00000000000e' in (sender_id, receiver_id)), 0,
  'zmazanie účtu zmaže odoslané aj prijaté tapy');

-- Čistenie zmaže tapy staršie ako 30 dní.
select private.purge_engagement_data();
select is((select count(*)::int from public.taps where created_at < now() - interval '30 days'), 0,
  'purge_engagement_data zmaže tapy staršie ako 30 dní');

select * from finish();
rollback;
