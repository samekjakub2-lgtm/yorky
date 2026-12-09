-- Kontrola súkromných albumov v admin paneli: admin vždy (s dôvodom), moderátor iba
-- s nahlásením; audit bez ciest; mazanie fotky/albumu → fronta mazania súborov;
-- nahlásenie albumu iba toho, kto ho videl, a iba albumu nahláseného.
begin;
select plan(25);

-- d0 moderátor, d9 admin, a1 vlastník albumov, b1 má prístup, c1 cudzí.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000d0'), ('00000000-0000-0000-0000-0000000000d9'),
  ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000c1');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-0000000000d0', 'Mod', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000d9', 'Admin', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a1', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000b1', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000c1', 'C', '1990-01-01');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000d0', 'moderator'),
  ('00000000-0000-0000-0000-0000000000d9', 'admin');
-- Prémium: viac albumov.
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-0000000000a1', true);
insert into storage.objects (bucket_id, name) values
  ('album-photos', '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.jpg'),
  ('album-photos', '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000002.jpg'),
  ('album-photos', '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000003.jpg');
insert into public.private_albums (id, user_id, title, created_at) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Prvý', now() - interval '2 days'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'Druhý', now() - interval '1 day');
insert into public.private_album_photos (id, album_id, storage_path, position) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.jpg', 0),
  ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000002.jpg', 1),
  ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000003.jpg', 0);
insert into public.private_album_grants (album_id, granted_to_user_id) values
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1');
-- Nahlásenia s pevným ID pre časť moderácie (vložené mimo RLS).
insert into public.reports (id, reporter_id, reported_id, reason, album_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '00000000-0000-0000-0000-0000000000a1', 'inappropriate_content', '40000000-0000-0000-0000-000000000002');

-- ---------------------------------------------------------------------------
-- Nahlásenie albumu
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);

select lives_ok($$
  insert into public.reports (reporter_id, reported_id, reason, album_id) values
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
     'illegal_content', '40000000-0000-0000-0000-000000000002') $$,
  'kto má prístup, nahlási album s dôvodom illegal_content');
select throws_ok($$
  insert into public.reports (reporter_id, reported_id, reason, album_id) values
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1',
     'illegal_content', '40000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'album bez prístupu sa nahlásiť nedá');
select throws_ok($$
  insert into public.reports (reporter_id, reported_id, reason, album_id) values
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1',
     'illegal_content', '40000000-0000-0000-0000-000000000002') $$,
  '22023', null, 'album musí patriť nahlásenému');
select is((select album_id from public.reports where reason = 'illegal_content'),
  '40000000-0000-0000-0000-000000000002'::uuid, 'nahlasujúci vidí odkaz na album vo svojom nahlásení');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select throws_ok($$
  insert into public.reports (reporter_id, reported_id, reason, album_id) values
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1',
     'illegal_content', '40000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'cudzí album nevidel, nahlásiť ho nemôže');
select lives_ok($$
  insert into public.reports (reporter_id, reported_id, reason) values
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'other') $$,
  'bežné nahlásenie profilu ide aj bez albumu');
select throws_ok($$ select * from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'zvedavosť') $$,
  '42501', null, 'bežný používateľ albumy cez admin RPC nevidí');

-- ---------------------------------------------------------------------------
-- Moderátor
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d0","aal":"aal2"}', true);

select is((select row(album_count, photo_count, reported_album)::text
             from public.admin_user_album_summary('00000000-0000-0000-0000-0000000000a1',
                                                  '20000000-0000-0000-0000-000000000001')),
  '(2,3,t)', 'súhrn: počty albumov a fotiek, nahlásenie odkazuje na album');
select throws_ok($$ select * from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'kontrola') $$,
  '42501', null, 'moderátor bez nahlásenia albumy nevidí');
select throws_ok($$ select * from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000c1', 'kontrola', '20000000-0000-0000-0000-000000000001') $$,
  '22023', null, 'nahlásenie musí patriť kontrolovanému používateľovi');
select throws_ok($$ select * from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', ' ', '20000000-0000-0000-0000-000000000001') $$,
  '22023', null, 'bez dôvodu sa albumy nezobrazia');
select is((select count(*)::integer from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'Kontrola nahlásenia', '20000000-0000-0000-0000-000000000001')),
  3, 'moderátor s nahlásením vidí všetky fotky albumov');
select is((select array_agg(distinct title) from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'Kontrola nahlásenia', '20000000-0000-0000-0000-000000000001')
          where is_reported),
  array['Druhý'], 'nahlásený album je označený');
select is((select title from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'Kontrola nahlásenia', '20000000-0000-0000-0000-000000000001')
          limit 1),
  'Druhý', 'nahlásený album je prvý');
select is((select grant_count from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'Kontrola nahlásenia', '20000000-0000-0000-0000-000000000001')
          where title = 'Druhý'),
  1, 'počet ľudí s prístupom (bez mien)');
select throws_ok($$ select public.admin_delete_album_photo(
    '50000000-0000-0000-0000-000000000001', 'porno') $$,
  '42501', null, 'moderátor bez nahlásenia fotku albumu nezmaže');

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d9","aal":"aal2"}', true);

select is((select count(*)::integer from public.admin_list_user_albums(
    '00000000-0000-0000-0000-0000000000a1', 'Podozrenie na nelegálny obsah')),
  3, 'admin vidí albumy ktoréhokoľvek používateľa s dôvodom');
select is((select row(action, reason, metadata)::text from public.admin_list_audit(1)),
  '(album_view,"Podozrenie na nelegálny obsah","{""albums"": 2, ""photos"": 3}")',
  'zobrazenie sa zapíše do auditu s dôvodom a počtami, bez ciest');

select lives_ok($$ select public.admin_delete_album_photo(
    '50000000-0000-0000-0000-000000000001', 'pornografia') $$,
  'admin zmaže fotku albumu');
select is((select action from public.admin_list_audit(1)), 'album_photo_delete',
  'zmazanie fotky v audite');

select lives_ok($$ select public.admin_delete_album(
    '40000000-0000-0000-0000-000000000002', 'nelegálny obsah', '20000000-0000-0000-0000-000000000001') $$,
  'admin zmaže celý album');
select is((select action from public.admin_list_audit(1)), 'album_delete', 'zmazanie albumu v audite');
select throws_ok($$ select public.admin_delete_album(
    '40000000-0000-0000-0000-000000000002', 'znova') $$,
  'P0002', null, 'zmazaný album už neexistuje');

reset role;
select is((select array_agg(path order by path) from private.storage_purge_queue
            where bucket = 'album-photos'),
  array['00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001.jpg',
        '00000000-0000-0000-0000-0000000000a1/40000000-0000-0000-0000-000000000002/50000000-0000-0000-0000-000000000003.jpg'],
  'súbory zmazanej fotky aj albumu idú do fronty mazania');
select is((select album_id from public.reports where id = '20000000-0000-0000-0000-000000000001'),
  null, 'po zmazaní albumu ostane nahlásenie bez odkazu');

select * from finish();
rollback;
