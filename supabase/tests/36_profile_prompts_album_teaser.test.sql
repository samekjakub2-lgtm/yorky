-- Profilové otázky (profiles.prompts: validácia, zápis iba vlastník, get_profile ich vráti)
-- a upútavka na súkromný album (get_profile.private_photos_count – iba počet, bez prístupu).
begin;
select plan(24);

-- A (vlastník albumu), B (divák), C (zablokovaný A)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01');
insert into public.conversations (id, user_a, user_b) values
  ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

select is((select prompts from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  '[]'::jsonb, 'predvolene žiadne otázky');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Validácia
select lives_ok($$ update public.profiles set prompts = '[{"prompt_key":"ideal_evening","answer":"Kino a víno"},{"prompt_key":"first_date","answer":"Káva"},{"prompt_key":"kink_secret","answer":"Až po prvej správe"}]' where id = auth.uid() $$,
  'vlastník uloží 3 otázky');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"ideal_evening","answer":"a"},{"prompt_key":"first_date","answer":"b"},{"prompt_key":"turn_on","answer":"c"},{"prompt_key":"green_flag","answer":"d"}]' where id = auth.uid() $$,
  '23514', null, '4 otázky neprejdú');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"neexistuje","answer":"a"}]' where id = auth.uid() $$,
  '23514', null, 'neznámy kľúč neprejde');
select throws_ok($$ update public.profiles set prompts = jsonb_build_array(jsonb_build_object('prompt_key', 'turn_on', 'answer', repeat('x', 161))) where id = auth.uid() $$,
  '23514', null, 'odpoveď nad 160 znakov neprejde');
select lives_ok($$ update public.profiles set prompts = jsonb_build_array(jsonb_build_object('prompt_key', 'turn_on', 'answer', repeat('ž', 160))) where id = auth.uid() $$,
  'odpoveď s presne 160 znakmi prejde');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"turn_on","answer":""}]' where id = auth.uid() $$,
  '23514', null, 'prázdna odpoveď neprejde');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"turn_on","answer":"  ahoj "}]' where id = auth.uid() $$,
  '23514', null, 'neorezaná odpoveď neprejde');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"turn_on","answer":"a"},{"prompt_key":"turn_on","answer":"b"}]' where id = auth.uid() $$,
  '23514', null, 'duplicitný kľúč neprejde');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"turn_on","answer":"a","url":"x"}]' where id = auth.uid() $$,
  '23514', null, 'iný kľúč v objekte neprejde');
select throws_ok($$ update public.profiles set prompts = '[{"prompt_key":"turn_on","answer":5}]' where id = auth.uid() $$,
  '23514', null, 'odpoveď musí byť text');
select throws_ok($$ update public.profiles set prompts = '{"prompt_key":"turn_on","answer":"a"}' where id = auth.uid() $$,
  '23514', null, 'objekt namiesto poľa neprejde');
select throws_ok($$ update public.profiles set prompts = '["ahoj"]' where id = auth.uid() $$,
  '23514', null, 'položka musí byť objekt');
select lives_ok($$ update public.profiles set prompts = '[{"prompt_key":"ideal_evening","answer":"Kino a víno"}]' where id = auth.uid() $$,
  'vlastník otázky upraví');

-- B nezmení cudzie otázky (RLS: iba vlastný riadok)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
update public.profiles set prompts = '[]' where id = '00000000-0000-0000-0000-00000000000a';
select is((select jsonb_array_length(prompts) from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  1, 'B nezmení otázky A; get_profile ich vráti');
select is((select prompts -> 0 ->> 'answer' from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  'Kino a víno', 'get_profile vráti odpoveď');
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  0, 'bez albumu je počet 0');

-- A vytvorí album s 2 fotkami
reset role;
insert into storage.objects (bucket_id, name) values
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg'),
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
insert into public.private_albums (id, user_id, title)
  values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Moje');
insert into public.private_album_photos (album_id, storage_path) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg'),
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg');
select is((select private_photos_count from public.get_profile(auth.uid())),
  0, 'vlastný profil (náhľad) má počet 0');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  2, 'B bez prístupu vidí počet 2');

-- A zdieľa album s B → upútavka zmizne
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select public.share_album('60000000-0000-0000-0000-0000000000ab', '40000000-0000-0000-0000-0000000000a1', 'forever');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  0, 'B s prístupom má počet 0');

-- Vypršaný prístup → upútavka znova
reset role;
update public.private_album_grants set expires_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  2, 'po vypršaní prístupu je počet znova 2');

-- Fotky nad limit (zamknuté po poklese z Prémia) sa nepočítajú
reset role;
insert into storage.objects (bucket_id, name) values
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a3.jpg'),
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a4.jpg');
insert into public.private_album_photos (album_id, storage_path, position) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a3.jpg', 2);
alter table public.private_album_photos disable trigger user;
insert into public.private_album_photos (album_id, storage_path, position) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a4.jpg', 3);
alter table public.private_album_photos enable trigger user;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select private_photos_count from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  3, 'Free limit: štvrtá (zamknutá) fotka sa nepočíta');

-- Blok: get_profile nevráti nič
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), '00000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  0, 'pri bloku get_profile nevráti nič (ani otázky, ani počet)');

-- get_profile nevracia žiadne ID ani cesty albumov
select is(
  (select count(*)::int from information_schema.parameters
    where specific_schema = 'public' and specific_name ~ '^get_profile_[0-9]+$'
      and parameter_mode = 'OUT' and (parameter_name like '%album%' or parameter_name like '%path%')
      and parameter_name <> 'photo_paths'),
  0, 'get_profile nevracia ID ani cesty albumov');

select * from finish();
rollback;
