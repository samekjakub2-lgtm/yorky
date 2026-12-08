-- Súkromné albumy v detaile profilu: get_profile_albums (bez prístupu iba počet), odznak
-- users_with_albums, žiadosť o prístup (request_album_access / dismiss_album_request /
-- share_album ju zavrie), show_albums, push typ album_request.
begin;
select plan(35);

-- A (vlastník albumov), B (divák), C (blokuje A), D (bez albumu)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1990-01-01');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-00000000000a', 'https://push.example/a', 'k', 'a');

-- A má album s 2 fotkami a prázdny druhý album (prázdny sa nezobrazí)
insert into storage.objects (bucket_id, name) values
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg'),
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg');
insert into public.private_albums (id, user_id, title, created_at) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Tajné', now() - interval '1 day');
insert into public.private_album_photos (album_id, storage_path, position) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg', 0),
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg', 1);

set local role authenticated;

-- ---------------------------------------------------------------------------
-- B bez prístupu: iba počet, žiadne ID, názov ani cesty
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  1, 'B vidí jeden album (prázdny album sa nezobrazí)');
select is((select photo_count from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  2, 'B vidí počet fotiek');
select ok((select not has_access and album_id is null and title is null and expires_at is null
                  and photo_paths = '{}'::text[]
             from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  'bez prístupu žiadne ID, názov, platnosť ani cesty');
select is((select array_agg(x) from public.users_with_albums(array[
    '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d',
    '00000000-0000-0000-0000-00000000000b']::uuid[]) x),
  array['00000000-0000-0000-0000-00000000000a']::uuid[], 'odznak iba pri A (nie D ani ja)');
select throws_ok($$ select * from public.users_with_albums(array(select gen_random_uuid() from generate_series(1, 101))) $$,
  '22023', null, 'odznak najviac pre 100 ID');
select is((select count(*)::int from public.get_profile_albums('00000000-0000-0000-0000-00000000000d')),
  0, 'D nemá albumy');
select throws_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000d') $$,
  'P0002', null, 'žiadosť k človeku bez albumu neprejde');
select throws_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000b') $$,
  '22023', null, 'žiadosť sám sebe neprejde');

-- ---------------------------------------------------------------------------
-- Žiadosť o prístup
-- ---------------------------------------------------------------------------
select ok(public.request_album_access('00000000-0000-0000-0000-00000000000a') is not null,
  'B pošle žiadosť (vznikne konverzácia)');
select is((select count(*)::int from public.messages
            where sender_id = auth.uid() and album_request_status = 'pending'),
  1, 'žiadosť je správa so stavom pending');
select ok((select bool_and(requested) from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  'get_profile_albums hlási odoslanú žiadosť');
select throws_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000a') $$,
  'P0409', null, 'druhá žiadosť do 24 h neprejde');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, album_request_status)
                    select id, auth.uid(), 'pending' from public.conversations limit 1 $$,
  '42501', null, 'žiadosť sa nedá vložiť priamo');
select throws_ok($$ select public.dismiss_album_request(
                      (select id from public.messages where album_request_status = 'pending')) $$,
  'P0002', null, 'žiadateľ svoju žiadosť nezavrie');

reset role;
select is((select type from private.push_outbox where recipient_id = '00000000-0000-0000-0000-00000000000a'),
  'album_request', 'push pre A má typ album_request');
set local role authenticated;

-- A žiadosť potichu zavrie
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.dismiss_album_request(
                     (select id from public.messages where album_request_status = 'pending')) $$,
  'A žiadosť zavrie');
select is((select album_request_status from public.messages where album_request_status is not null),
  'closed', 'stav je closed (žiadateľ nerozozná odmietnutie od zdieľania)');
select throws_ok($$ update public.messages set album_request_status = 'pending' where album_request_status = 'closed' $$,
  '42501', null, 'stav žiadosti sa nedá meniť priamo');

-- Nová žiadosť po 24 h a zdieľanie ju zavrie
reset role;
update public.messages set created_at = now() - interval '25 hours' where album_request_status is not null;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select ok(not (select bool_or(requested) from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  'po 24 h už nehlási odoslanú žiadosť');
select lives_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000a') $$,
  'po 24 h môže B požiadať znova');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.share_album((select id from public.conversations limit 1),
                    '40000000-0000-0000-0000-0000000000a1', 'forever') $$,
  'A zdieľa album');
select is((select count(*)::int from public.messages where album_request_status = 'pending'),
  0, 'zdieľanie zavrie otvorenú žiadosť');

-- ---------------------------------------------------------------------------
-- B s prístupom: názov, cesty, platnosť
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select ok((select has_access and album_id = '40000000-0000-0000-0000-0000000000a1' and title = 'Tajné'
                  and cardinality(photo_paths) = 2 and expires_at is null
             from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  's prístupom ID, názov a cesty');
select throws_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000a') $$,
  'P0002', null, 's prístupom ku všetkým albumom sa žiadať nedá');

-- Vlastník vidí svoje albumy ako ostatní (náhľad) – bez prístupu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select ok((select not has_access and title is null from public.get_profile_albums(auth.uid())),
  'náhľad vlastného profilu ukáže zamknutú dlaždicu');

-- Unsend žiadosti
reset role;
insert into private.premium_grants (user_id, expires_at)
  values ('00000000-0000-0000-0000-00000000000b', now() + interval '1 day');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.unsend_message(
                     (select id from public.messages where sender_id = auth.uid()
                       and album_request_status is not null order by created_at desc limit 1)) $$,
  'B (Prémium) žiadosť zmaže');
select is((select count(*)::int from public.messages where sender_id = auth.uid()
            and deleted_at is not null and album_request_status is null),
  1, 'zmazaná žiadosť nemá stav');

-- ---------------------------------------------------------------------------
-- show_albums, inkognito, blok
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ update public.profiles set show_albums = false where id = auth.uid() $$,
  'A skryje albumy na profile');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
select is((select count(*)::int from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  0, 'skryté albumy sa nezobrazia');
select is((select count(*)::int from public.users_with_albums(array['00000000-0000-0000-0000-00000000000a']::uuid[])),
  0, 'skryté albumy nemajú odznak');
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  0, 'get_profile pri skrytých albumoch nevracia počet');
select throws_ok($$ select public.request_album_access('00000000-0000-0000-0000-00000000000a') $$,
  'P0002', null, 'o skryté albumy sa žiadať nedá');

reset role;
insert into private.premium_grants (user_id, expires_at)
  values ('00000000-0000-0000-0000-00000000000a', now() + interval '1 day');
update public.profiles set show_albums = true, is_incognito = true where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select is((select count(*)::int from public.get_profile_albums('00000000-0000-0000-0000-00000000000a')),
  0, 'inkognito vlastník albumy neukazuje');

reset role;
update public.profiles set is_incognito = false where id = '00000000-0000-0000-0000-00000000000a';
insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from public.get_profile_albums('00000000-0000-0000-0000-00000000000a'))
          + (select count(*)::int from public.users_with_albums(array['00000000-0000-0000-0000-00000000000a']::uuid[])),
  0, 'pri bloku žiadne albumy ani odznak');

-- Nové RPC nevracajú polohu
select is(
  (select count(*)::int from information_schema.parameters
    where specific_schema = 'public'
      and (specific_name like 'get_profile_albums\_%' or specific_name like 'users_with_albums\_%')
      and parameter_mode = 'OUT'
      and (parameter_name like '%location%' or parameter_name like '%lat%' or parameter_name like '%lng%')),
  0, 'nové RPC nevracajú polohu');

select * from finish();
rollback;
