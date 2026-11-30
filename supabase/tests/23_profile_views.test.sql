-- Kto si pozrel tvoj profil: Free používateľ nevytiahne návštevníkov žiadnou cestou (iba počet),
-- inkognito nezanecháva stopu, dedup 6 h, blok/ban/vlastný profil sa nezapíšu, Prémium
-- (Stripe aj ručné) vidí zoznam 7 dní, zmazanie účtu a čistenie mažú záznamy.
begin;
select plan(29);

-- V = zobrazovaný (Free), P = zobrazovaný s Prémiom, M = s ručným prémiom,
-- A, B = návštevníci, I = návštevník v inkognite, X = zablokovaný návštevník.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2'),
  ('00000000-0000-0000-0000-0000000000f3'), ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000a2');
insert into public.entitlements (user_id, is_premium) values
  ('00000000-0000-0000-0000-0000000000f2', true),
  ('00000000-0000-0000-0000-0000000000a1', true);
insert into private.premium_grants (user_id, expires_at, granted_by, note) values
  ('00000000-0000-0000-0000-0000000000f3', now() + interval '30 days', '00000000-0000-0000-0000-0000000000f3', 'test');
insert into public.profiles (id, display_name, birth_date, is_incognito) values
  ('00000000-0000-0000-0000-0000000000f1', 'V', '1990-01-01', false),
  ('00000000-0000-0000-0000-0000000000f2', 'P', '1990-01-01', false),
  ('00000000-0000-0000-0000-0000000000f3', 'M', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000a', 'A', '1991-01-01', false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1992-01-01', false),
  ('00000000-0000-0000-0000-0000000000a1', 'I', '1993-01-01', true),
  ('00000000-0000-0000-0000-0000000000a2', 'X', '1994-01-01', false);
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2');

-- Klient nemá k tabuľke žiadny prístup.
select ok(not has_table_privilege('authenticated', 'private.profile_views', 'select')
      and not has_table_privilege('authenticated', 'private.profile_views', 'insert')
      and not has_table_privilege('anon', 'private.profile_views', 'select'),
  'authenticated ani anon nemajú práva na private.profile_views');
select ok((select relrowsecurity from pg_class where oid = 'private.profile_views'::regclass),
  'RLS na profile_views je zapnuté');

set local role authenticated;

-- Návštevy: A navštívi V, P, M; B navštívi V.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f1') $$, 'A navštívi V');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f1') $$,
  'opakovaná návšteva do 6 h nezlyhá');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f2') $$, 'A navštívi P');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f3') $$, 'A navštívi M');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-00000000000a') $$,
  'vlastný profil nezlyhá');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000a1') $$,
  'návšteva inkognito profilu nezlyhá');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f1') $$, 'B navštívi V');

-- KRITICKÉ: inkognito nezanecháva stopu.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1"}', true);
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f1') $$,
  'I (inkognito) otvorí profil V');
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f2') $$,
  'I (inkognito) otvorí profil P');

-- Zablokovaný sa nezapíše.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select lives_ok($$ select public.record_profile_view('00000000-0000-0000-0000-0000000000f1') $$,
  'X (zablokovaný) otvorí profil V – bez chyby');

reset role;
select is((select count(*)::int from private.profile_views
            where viewer_id = '00000000-0000-0000-0000-0000000000a1'), 0,
  'inkognito návštevník nemá v tabuľke žiadny záznam');
select is((select count(*)::int from private.profile_views
            where viewer_id = '00000000-0000-0000-0000-00000000000a'
              and viewed_id = '00000000-0000-0000-0000-0000000000f1'), 1,
  'dedup 6 h: jeden záznam napriek dvom návštevám');
select is((select count(*)::int from private.profile_views
            where viewed_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1')), 0,
  'vlastný profil ani inkognito profil sa nezapíšu');
select is((select count(*)::int from private.profile_views
            where viewer_id = '00000000-0000-0000-0000-0000000000a2'), 0,
  'blokovaný návštevník sa nezapíše');

-- Free V: iba počet, nikdy zoznam.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1"}', true);
select throws_ok($$ select * from private.profile_views $$, '42501', null,
  'Free: priamy select na profile_views → permission denied');
select throws_ok($$ select * from public.list_profile_views() $$, '42501', null,
  'Free: list_profile_views → premium required');
select is((select viewer_count from public.profile_views_summary()), 2, 'Free: summary vráti iba počet (A, B)');
select is(
  (select array_agg(a.name order by a.name)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
     unnest(p.proargnames, p.proargmodes) as a(name, mode)
    where n.nspname = 'public' and p.proname = 'profile_views_summary' and a.mode in ('o', 't', 'b')),
  array['viewer_count']::text[],
  'summary nemá stĺpec s ID, menom, fotkou ani časom');
select is((public.export_my_engagement() ->> 'profile_views_received_count')::int, 2,
  'export: z návštev môjho profilu iba počet');
select ok(public.export_my_engagement()::text !~ 'display_name.*"A"',
  'export Free používateľa neobsahuje mená návštevníkov');

-- Prémium (Stripe aj ručné) vidí zoznam; inkognito návštevník tam nie je.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2"}', true);
select is((select array_agg(display_name order by display_name) from public.list_profile_views()),
  array['A']::text[], 'Prémium (Stripe): vidí A, nie inkognito I');
select ok((select viewed_at = to_timestamp(floor(extract(epoch from now()) / 300) * 300)
             from public.list_profile_views()), 'čas návštevy je zaokrúhlený na 5 minút');
select is(public.my_premium_status(), true, 'my_premium_status: Stripe');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3"}', true);
select is((select count(*)::int from public.list_profile_views()), 1, 'Prémium (ručné od admina): vidí zoznam');
select is(public.my_premium_status(), true, 'my_premium_status: ručné prémium');

-- 7-dňové okno, čistenie a kaskáda pri zmazaní účtu.
reset role;
update private.profile_views set viewed_at = now() - interval '8 days'
  where viewed_id = '00000000-0000-0000-0000-0000000000f2';
select private.purge_engagement_data();
select is((select count(*)::int from private.profile_views
            where viewed_id = '00000000-0000-0000-0000-0000000000f2'), 0,
  'purge_engagement_data zmaže návštevy staršie ako 7 dní');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from private.profile_views
            where '00000000-0000-0000-0000-00000000000a' in (viewer_id, viewed_id)), 0,
  'zmazanie účtu zmaže návštevy oboch smerov');

select * from finish();
rollback;
