-- Profilové fotky ako album: reorder_my_photos prečísluje iba vlastné fotky, odmietne
-- neúplný/cudzí/duplicitný zoznam a unikát (user_id, position) je odložiteľný na koniec príkazu.
begin;
select plan(13);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01');
insert into public.profile_photos (id, user_id, storage_path, position) values
  ('70000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p1.jpg', 0),
  ('70000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p2.jpg', 2),
  ('70000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p3.jpg', 5),
  ('70000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/p1.jpg', 0);

select is(
  (select condeferrable from pg_constraint where conname = 'profile_photos_user_id_position_key'),
  true, 'unikát (user_id, position) je deferrable');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Profilová = tretia fotka, zvyšok v pôvodnom poradí; medzery v poradí sa zhutnia.
select lives_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a3', '70000000-0000-0000-0000-0000000000a1',
    '70000000-0000-0000-0000-0000000000a2']::uuid[]) $$,
  'vlastník zmení poradie');
select results_eq(
  $$ select id::text from public.profile_photos order by position $$,
  $$ values ('70000000-0000-0000-0000-0000000000a3'), ('70000000-0000-0000-0000-0000000000a1'), ('70000000-0000-0000-0000-0000000000a2') $$,
  'nové poradie platí, profilová je prvá');
select results_eq(
  $$ select position::int from public.profile_photos order by position $$,
  $$ values (0), (1), (2) $$,
  'pozície sú zhutnené 0…n-1');

-- Výmena prvej a druhej (bez odloženého unikátu by zlyhala na duplicite pozície).
select lives_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-0000000000a3',
    '70000000-0000-0000-0000-0000000000a2']::uuid[]) $$,
  'výmena dvoch fotiek prejde');
select is((select id::text from public.profile_photos order by position limit 1),
  '70000000-0000-0000-0000-0000000000a1', 'profilová je znova prvá fotka');

select throws_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-0000000000a3']::uuid[]) $$,
  '22023', null, 'neúplný zoznam neprejde');
select throws_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-0000000000a3',
    '70000000-0000-0000-0000-0000000000a3']::uuid[]) $$,
  '22023', null, 'duplicitné ID neprejde');
select throws_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-0000000000a3',
    '70000000-0000-0000-0000-0000000000b1']::uuid[]) $$,
  '22023', null, 'cudzia fotka v zozname neprejde');
select throws_ok($$ select public.reorder_my_photos('{}'::uuid[]) $$,
  '22023', null, 'prázdny zoznam neprejde');

-- B nesmie meniť poradie fotiek A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ select public.reorder_my_photos(array[
    '70000000-0000-0000-0000-0000000000a2', '70000000-0000-0000-0000-0000000000a1',
    '70000000-0000-0000-0000-0000000000a3']::uuid[]) $$,
  '22023', null, 'cudzie fotky sa preradiť nedajú');

reset role;
select is((select id::text from public.profile_photos
            where user_id = '00000000-0000-0000-0000-00000000000a' order by position limit 1),
  '70000000-0000-0000-0000-0000000000a1', 'poradie A sa po pokuse B nezmenilo');

select is(has_function_privilege('anon', 'public.reorder_my_photos(uuid[])', 'execute'), false,
  'anon RPC nespustí');

select * from finish();
rollback;
