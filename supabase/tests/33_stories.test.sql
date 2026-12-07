-- Príbehy: tabuľky a RLS, bucket stories, create_story (cesta, súbor, text, inkognito, ban, limity),
-- nearby_stories (publikum ako Okolie – blok, ban, inkognito, 100 km; pásma; žiadne časy ani poloha),
-- mark_story_viewed (inkognito sa nezapočíta), my_stories (iba počet), expirácia a fronta mazania,
-- nahlásenie s odkazom na príbeh, admin RPC s auditom, kaskáda pri zmazaní účtu.
begin;
select plan(59);

-- A = ja (Bratislava). B (~300 m), C (A ho zablokoval), D (zablokoval A), E (inkognito, prémium),
-- F (zabanovaný), G (Praha, > 100 km), H (skrytá vzdialenosť, ~5 km), M = moderátor.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e'), ('00000000-0000-0000-0000-00000000000f'),
  ('00000000-0000-0000-0000-000000000006'), ('00000000-0000-0000-0000-000000000008'),
  ('00000000-0000-0000-0000-0000000000ad');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000e', true);
insert into public.profiles (id, display_name, birth_date, hide_distance, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false, false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01', false, false),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', false, false),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1993-01-01', false, false),
  ('00000000-0000-0000-0000-00000000000e', 'E', '1994-01-01', false, true),
  ('00000000-0000-0000-0000-00000000000f', 'F', '1995-01-01', false, false),
  ('00000000-0000-0000-0000-000000000006', 'G', '1996-01-01', false, false),
  ('00000000-0000-0000-0000-000000000008', 'H', '1997-01-01', true, false),
  ('00000000-0000-0000-0000-0000000000ad', 'M', '1980-01-01', false, false);
insert into private.user_locations (user_id, location) values
  ('00000000-0000-0000-0000-00000000000a', private.snap_to_grid(48.1486, 17.1077)),
  ('00000000-0000-0000-0000-00000000000b', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-00000000000c', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-00000000000d', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-00000000000e', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-00000000000f', private.snap_to_grid(48.1513, 17.1077)),
  ('00000000-0000-0000-0000-000000000006', private.snap_to_grid(50.0755, 14.4378)),
  ('00000000-0000-0000-0000-000000000008', private.snap_to_grid(48.1986, 17.1077));
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000f', 'test ban');
insert into private.admin_users (user_id, role) values ('00000000-0000-0000-0000-0000000000ad', 'moderator');

-- Cudzie príbehy (súbor + riadok); cesta = <user>/<uuid>.jpg
insert into storage.objects (bucket_id, name)
select 'stories', u || '/' || s || '.jpg'
  from (values
    ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b1'),
    ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b2'),
    ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-0000000000c1'),
    ('00000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-0000000000d1'),
    ('00000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-0000000000e1'),
    ('00000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-0000000000f1'),
    ('00000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000061'),
    ('00000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000081')) v(u, s);
insert into public.stories (id, user_id, photo_path, caption, created_at, expires_at)
select s::uuid, u::uuid, u || '/' || s || '.jpg', 'ahoj', now() - o * interval '1 minute',
       now() - o * interval '1 minute' + interval '24 hours'
  from (values
    ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b1', 2),
    ('00000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-0000000000b2', 1),
    ('00000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-0000000000c1', 1),
    ('00000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-0000000000d1', 1),
    ('00000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-0000000000e1', 1),
    ('00000000-0000-0000-0000-00000000000f', '10000000-0000-0000-0000-0000000000f1', 1),
    ('00000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000061', 1),
    ('00000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000081', 1)) v(u, s, o);

-- Štruktúra --------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.stories'::regclass), 'stories má RLS');
select ok((select relrowsecurity from pg_class where oid = 'private.story_views'::regclass), 'story_views má RLS');
select is((select public from storage.buckets where id = 'stories'), false, 'bucket stories je súkromný');
select is((select allowed_mime_types from storage.buckets where id = 'stories'), array['image/jpeg'],
  'bucket stories prijme iba JPEG');
select is((select file_size_limit from storage.buckets where id = 'stories'), 2097152::bigint, 'max. 2 MB');
select is(
  (select array_agg(a.name order by a.name)
     from pg_proc p, unnest(p.proargnames, p.proargmodes) as a(name, mode)
    where p.oid = 'public.nearby_stories()'::regprocedure and a.mode = 't'
      and a.name ~* '(created|expires|active|viewed|lat|lng|lon|location|geo|meters)'),
  null, 'nearby_stories nevracia časy ani polohu');
select ok(not has_function_privilege('anon', 'public.nearby_stories()', 'execute'),
  'anon nevolá nearby_stories');

-- A nahrá a pridá príbeh ------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('stories',
     '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a1.jpg') $$,
  'A nahrá fotku do svojho priečinka');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('stories',
     '00000000-0000-0000-0000-00000000000b/20000000-0000-0000-0000-0000000000a9.jpg') $$,
  '42501', null, 'A nenahrá do priečinka B');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('stories',
     '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a9.png') $$,
  '42501', null, 'iná prípona neprejde');

select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a7.jpg') $$,
  'P0002', null, 'príbeh bez nahraného súboru neprejde');
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000b/10000000-0000-0000-0000-0000000000b1.jpg') $$,
  '22023', null, 'cudzia cesta neprejde');
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a1.jpg',
     repeat('x', 121)) $$,
  '22023', null, 'text nad 120 znakov neprejde');
select throws_ok(
  $$ insert into public.stories (user_id, photo_path) values ('00000000-0000-0000-0000-00000000000a',
     '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a1.jpg') $$,
  '42501', null, 'priamy INSERT do stories nie je povolený');
select lives_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a1.jpg',
     '  Dnes večer v centre  ') $$,
  'A pridá príbeh');
select is((select caption from public.stories where user_id = '00000000-0000-0000-0000-00000000000a'),
  'Dnes večer v centre', 'text je orezaný o medzery');
select is((select count(*)::int from public.stories), 1, 'A cez SELECT vidí iba svoje príbehy');
select throws_ok($$ select * from private.story_views $$, '42501', null, 'story_views je pre klienta nedostupná');
select throws_ok($$ update public.stories set caption = 'x' $$, '42501', null, 'príbeh sa nedá upraviť');

-- nearby_stories ---------------------------------------------------------------------------------
select is(
  (select array_agg(distinct display_name order by display_name) from public.nearby_stories()),
  array['A', 'B', 'H'],
  'A vidí iba seba, B a H (nie blokovaných C/D, inkognito E, zabanovaného F ani G > 100 km)');
select is((select display_name from public.nearby_stories() limit 1), 'A', 'moje príbehy sú prvé');
select is((select bool_and(is_mine) from public.nearby_stories() where display_name = 'A'), true,
  'moje sú označené is_mine');
select is((select distinct distance_bucket_km from public.nearby_stories() where display_name = 'B'),
  0::smallint, 'pri B je iba pásmo < 1 km');
select is((select distinct distance_bucket_km from public.nearby_stories() where display_name = 'H'),
  null::smallint, 'pri H so skrytou vzdialenosťou pásmo nie je');
select is(
  (select array_agg(story_id order by story_id) from (
     select story_id from public.nearby_stories() where display_name = 'B') x),
  array['10000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b2']::uuid[],
  'oba príbehy B');
select is(
  (select story_id from public.nearby_stories() where display_name = 'B' limit 1),
  '10000000-0000-0000-0000-0000000000b1'::uuid, 'v rámci autora od najstaršieho');

-- Súbory cudzích príbehov
select is((select count(*)::int from storage.objects where bucket_id = 'stories'
            and name like '00000000-0000-0000-0000-00000000000b/%'), 2, 'A vidí súbory príbehov B');
select is((select count(*)::int from storage.objects where bucket_id = 'stories'
            and name similar to '00000000-0000-0000-0000-0000000000(0c|0d|0e|0f|06)/%'), 0,
  'A nevidí súbory C, D, E, F, G');

-- Zobrazenia
select lives_ok($$ select public.mark_story_viewed('10000000-0000-0000-0000-0000000000b1') $$,
  'A si pozrie príbeh B');
select is((select seen from public.nearby_stories() where story_id = '10000000-0000-0000-0000-0000000000b1'),
  true, 'pozretý príbeh má seen');
select is((select seen from public.nearby_stories() where story_id = '10000000-0000-0000-0000-0000000000b2'),
  false, 'nepozretý príbeh nemá seen');
select throws_ok($$ select public.mark_story_viewed('10000000-0000-0000-0000-0000000000c1') $$,
  'P0002', null, 'príbeh zablokovaného nejde označiť');
select throws_ok($$ select public.mark_story_viewed('10000000-0000-0000-0000-000000000061') $$,
  'P0002', null, 'príbeh mimo 100 km nejde označiť');

-- Inkognito E pozerá B (nezapočíta sa) a nemôže pridať príbeh
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e"}', true);
select lives_ok($$ select public.mark_story_viewed('10000000-0000-0000-0000-0000000000b1') $$,
  'inkognito E si pozrie príbeh B');
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000e/10000000-0000-0000-0000-0000000000e1.jpg') $$,
  'P0403', null, 'inkognito nepridá príbeh');

-- Zabanovaný F
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000f"}', true);
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000f/10000000-0000-0000-0000-0000000000f1.jpg') $$,
  '42501', null, 'zabanovaný nepridá príbeh');
select is((select count(*)::int from public.nearby_stories()), 0, 'zabanovaný nevidí žiadne príbehy');

-- B: počet zobrazení (iba A), zostávajúci čas
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select view_count from public.my_stories() where id = '10000000-0000-0000-0000-0000000000b1'), 1,
  'B vidí 1 zobrazenie (inkognito E sa nezapočítal)');
select is((select hours_left from public.my_stories() where id = '10000000-0000-0000-0000-0000000000b1'), 24,
  'zostávajúci čas v celých hodinách');
select is((select count(*)::int from public.nearby_stories() where display_name = 'A'), 1,
  'B vidí príbeh A');
select lives_ok($$ select public.mark_story_viewed('10000000-0000-0000-0000-0000000000b2') $$,
  'vlastný príbeh pozrieť ide');

-- B nemôže zmazať príbeh A
delete from public.stories where user_id = '00000000-0000-0000-0000-00000000000a';

-- Limity A: 3 aktívne, 10 za 24 h -----------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select count(*)::int from public.stories), 1, 'B príbeh A nezmazal');
insert into storage.objects (bucket_id, name) values
  ('stories', '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a2.jpg'),
  ('stories', '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a3.jpg'),
  ('stories', '00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a4.jpg');
select lives_ok($$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a2.jpg'),
                          public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a3.jpg') $$,
  'A pridá 2. a 3. príbeh');
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a4.jpg') $$,
  'P0409', null, 'štvrtý aktívny príbeh neprejde');
delete from public.stories where photo_path like '%a3.jpg';
select is((select count(*)::int from public.stories), 2, 'A zmaže svoj príbeh');

reset role;
select ok(exists (select 1 from private.storage_purge_queue
                   where bucket = 'stories' and path like '%a3.jpg'),
  'súbor zmazaného príbehu ide do fronty mazania');
update private.rate_limits set hits = 10 where action = 'story_create'
   and user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select throws_ok(
  $$ select public.create_story('00000000-0000-0000-0000-00000000000a/20000000-0000-0000-0000-0000000000a4.jpg') $$,
  'P0429', null, '11. príbeh za 24 h neprejde');

-- Nahlásenie s odkazom na príbeh
select lives_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason, story_id) values (
     '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b',
     'inappropriate_content', '10000000-0000-0000-0000-0000000000b2') $$,
  'A nahlási príbeh B');
select throws_ok(
  $$ insert into public.reports (reporter_id, reported_id, reason, story_id) values (
     '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000008',
     'spam', '10000000-0000-0000-0000-0000000000b2') $$,
  '22023', null, 'príbeh musí patriť nahlásenému');

-- Admin ------------------------------------------------------------------------------------------
select throws_ok($$ select * from public.admin_get_story('10000000-0000-0000-0000-0000000000b2') $$,
  '42501', null, 'bežný používateľ nevolá admin_get_story');
reset role;
select set_config('test.report_id', (select id::text from public.reports where story_id is not null), true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ad","aal":"aal2"}', true);
select is((select caption from public.admin_get_story('10000000-0000-0000-0000-0000000000b2')), 'ahoj',
  'moderátor vidí nahlásený príbeh');
select is(
  (select s.id from public.admin_report_story(
     current_setting('test.report_id')::uuid) s),
  '10000000-0000-0000-0000-0000000000b2'::uuid, 'príbeh sa dá otvoriť z nahlásenia');
select throws_ok($$ select public.admin_delete_story('10000000-0000-0000-0000-0000000000b2', ' ') $$,
  '22023', null, 'zmazanie bez dôvodu neprejde');
select lives_ok($$ select public.admin_delete_story('10000000-0000-0000-0000-0000000000b2', 'nevhodný obsah') $$,
  'moderátor zmaže príbeh');

reset role;
select is(
  (select array_agg(action order by id) from private.admin_audit_logs
    where admin_id = '00000000-0000-0000-0000-0000000000ad'),
  array['story_view', 'story_view', 'story_delete'], 'zobrazenia aj zmazanie sú v audite');
select is((select story_id from public.reports where reported_id = '00000000-0000-0000-0000-00000000000b'),
  null::uuid, 'nahlásenie ostane, odkaz na zmazaný príbeh je null');

-- Expirácia ---------------------------------------------------------------------------------------
update public.stories set created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour'
 where id = '10000000-0000-0000-0000-0000000000b1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select count(*)::int from public.nearby_stories() where display_name = 'B'), 0,
  'expirovaný príbeh sa nezobrazí');
reset role;
select private.purge_expired_stories();
select ok(not exists (select 1 from public.stories where id = '10000000-0000-0000-0000-0000000000b1')
          and exists (select 1 from private.storage_purge_queue where path like '%b1.jpg'),
  'purge zmaže expirovaný príbeh aj so súborom (fronta) a zobrazeniami');

-- Zmazanie účtu
delete from public.profiles where id = '00000000-0000-0000-0000-000000000008';
select is((select count(*)::int from public.stories where user_id = '00000000-0000-0000-0000-000000000008'), 0,
  'príbehy zmiznú so zmazaním profilu');

select * from finish();
rollback;
