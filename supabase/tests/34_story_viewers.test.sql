-- Kto si pozrel môj príbeh: iba autor, bez blokovaných/zabanovaných a inkognito divákov, bez časov.
begin;
select plan(8);

-- A = autor, B a F = diváci, C = divák, ktorého A neskôr zablokoval, D = divák teraz inkognito,
-- G = zabanovaný divák.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000f'), ('00000000-0000-0000-0000-000000000007');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000d', true);
insert into public.profiles (id, display_name, birth_date, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01', false),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', false),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1993-01-01', true),
  ('00000000-0000-0000-0000-00000000000f', 'F', '1995-01-01', false),
  ('00000000-0000-0000-0000-000000000007', 'G', '1996-01-01', false);
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c');
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-000000000007', 'test ban');
insert into storage.objects (bucket_id, name) values
  ('stories', '00000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-0000000000a1.jpg');
insert into public.stories (id, user_id, photo_path) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-00000000000a/10000000-0000-0000-0000-0000000000a1.jpg');
insert into private.story_views (story_id, viewer_id, viewed_at) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b', now() - interval '2 hours'),
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000f', now() - interval '1 hour'),
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000c', now()),
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000d', now()),
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000007', now());

select is(
  (select array_agg(a.name::text order by a.name)
     from pg_proc p, unnest(p.proargnames, p.proargmodes) as a(name, mode)
    where p.oid = 'public.story_viewers(uuid)'::regprocedure and a.mode = 't'
      and a.name ~* '(viewed|created|active|lat|lng|lon|location|geo)'),
  null, 'story_viewers nevracia časy ani polohu');
select ok(not has_function_privilege('anon', 'public.story_viewers(uuid)', 'execute'),
  'anon nevolá story_viewers');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is(
  (select array_agg(display_name) from public.story_viewers('10000000-0000-0000-0000-0000000000a1')),
  array['F', 'B'],
  'autor vidí divákov od najnovšieho, bez blokovaného C, inkognito D a zabanovaného G');
select is(
  (select age from public.story_viewers('10000000-0000-0000-0000-0000000000a1') where display_name = 'B'),
  extract(year from age(date '1991-01-01'))::integer, 'pri divákovi je vek');
select throws_ok($$ select * from public.story_viewers('10000000-0000-0000-0000-0000000000ff') $$,
  'P0002', null, 'neexistujúci príbeh');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ select * from public.story_viewers('10000000-0000-0000-0000-0000000000a1') $$,
  'P0002', null, 'cudzí príbeh – zoznam divákov nevidno');

-- Zablokovanie autora divákom ho skryje tiež (oboma smermi).
reset role;
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000f', '00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is(
  (select array_agg(display_name) from public.story_viewers('10000000-0000-0000-0000-0000000000a1')),
  array['B'], 'divák, ktorý autora zablokoval, v zozname nie je');

select set_config('request.jwt.claims', 'null', true);
select throws_ok($$ select * from public.story_viewers('10000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'neprihlásený nič');

select * from finish();
rollback;
