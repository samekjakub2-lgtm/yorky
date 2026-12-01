-- Súkromné albumy: limity Free/Prémium, Storage RLS (bez grantu, po vypršaní, odobratí,
-- bloku a bane sa k fotke nedá dostať), karty v chate a zamknutie po poklese z Prémia.
begin;
select plan(48);

insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'), ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01'), ('00000000-0000-0000-0000-00000000000d', 'P', '1990-01-01');
-- P má Prémium.
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000d', true);
insert into public.conversations (id, user_a, user_b) values
  ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'), ('60000000-0000-0000-0000-0000000000db', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000d');
select set_config('storage.allow_delete_query', 'true', true);

select is((select public from storage.buckets where id = 'album-photos'), false, 'bucket album-photos je súkromný');
select is((select allowed_mime_types from storage.buckets where id = 'album-photos'), array['image/jpeg'], 'bucket prijíma iba JPEG');

set local role authenticated;
-- A (Free)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ insert into public.private_albums (id, user_id, title) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Moje') $$, 'Free: prvý album');
select throws_ok($$ insert into public.private_albums (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'Druhý') $$, 'P0413', null, 'Free: druhý album neprejde');
select throws_ok($$ insert into public.private_albums (user_id, title) values ('00000000-0000-0000-0000-00000000000b', 'Cudzí') $$, '42501', null, 'album za iného nevytvorí');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a3.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a4.jpg') $$, 'A nahrá fotky do svojho albumu');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('album-photos', '00000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000b1.jpg') $$, '42501', null, 'A nenahrá do cudzieho priečinka');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/fotka.png') $$, '42501', null, 'iný tvar cesty neprejde');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a2.jpg');
select throws_ok($$ insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000f9.jpg') $$, '23514', null, 'nenahraná fotka neprejde');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a3.jpg');
select is((select array_agg(position order by position) from public.private_album_photos), array[0,1,2]::smallint[], 'server prideľuje pozície');
select throws_ok($$ insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a4.jpg') $$, 'P0413', null, 'Free: štvrtá fotka neprejde');
select throws_ok($$ select public.share_album('60000000-0000-0000-0000-0000000000ab', '40000000-0000-0000-0000-0000000000a1', '1h') $$, 'P0402', null, 'Free: časovač vyžaduje Prémium');
select throws_ok($$ insert into public.private_album_grants (album_id, granted_to_user_id) values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b') $$, '42501', null, 'grant priamo nevznikne');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, album_id) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'kartu albumu priamo nevloží');
select lives_ok($$ select public.share_album('60000000-0000-0000-0000-0000000000ab', '40000000-0000-0000-0000-0000000000a1', 'forever') $$, 'Free: zdieľanie navždy');
select is((select count(*)::int from public.list_album_grants('40000000-0000-0000-0000-0000000000a1')), 1, 'vlastník vidí, komu dal prístup');
select is((select last_message_kind from public.list_conversations()), 'album', 'náhľad v zozname = album');

-- B (príjemca)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 3, 'B s grantom vidí 3 fotky');
select is((select status || ':' || photo_count from public.get_shared_album((select id from public.messages where album_id is not null))), 'active:3', 'karta je pre B aktívna');
select is((select count(*)::int from public.private_album_photos), 0, 'B nečíta cudzie riadky albumu priamo');

-- C (cudzí)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 0, 'C bez grantu nevidí nič');
select throws_ok($$ select * from public.get_shared_album((select m.id from public.messages m limit 1)) $$, 'P0002', null, 'C kartu nedostane');

-- Vypršaný grant
reset role;
update public.private_album_grants set expires_at = now() - interval '1 minute';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 0, 'po vypršaní B nevidí nič');

-- Opätovné zdieľanie a odobratie
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.share_album('60000000-0000-0000-0000-0000000000ab', '40000000-0000-0000-0000-0000000000a1', 'forever') $$, 'A zdieľa znova');
select is((select count(*)::int from public.messages where album_revoked_at is not null), 1, 'staršia karta je ukončená');
select lives_ok($$ select public.revoke_album_access('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b') $$, 'A odoberie prístup');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 0, 'po odobratí B nevidí nič');
select is((select count(*)::int from public.messages where album_id is not null and album_revoked_at is null), 0, 'všetky karty sú ukončené');
select is((select status from public.get_shared_album((select id from public.messages order by created_at desc, id desc limit 1))), 'revoked', 'karta = prístup odobratý');

-- Ban vlastníka
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select public.share_album('60000000-0000-0000-0000-0000000000ab', '40000000-0000-0000-0000-0000000000a1', 'forever');
reset role;
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000a', 'test');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 0, 'po bane vlastníka B nevidí nič');
reset role;
delete from private.user_bans where user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select public.revoke_album_access('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b');


-- P (Prémium)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
select lives_ok($$ insert into public.private_albums (id, user_id, title, created_at) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d', 'Jeden', now() - interval '2 days'), ('40000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000d', 'Dva', now() - interval '1 day'), ('40000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-00000000000d', 'Tri', now()) $$, 'Prémium: tri albumy');
select throws_ok($$ insert into public.private_albums (user_id, title) values ('00000000-0000-0000-0000-00000000000d', 'Štyri') $$, 'P0413', null, 'Prémium: štvrtý album neprejde');
insert into storage.objects (bucket_id, name) values ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d1.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d2.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d3.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d4.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d5.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d6.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d7.jpg'), ('album-photos', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d2/50000000-0000-0000-0000-0000000000e1.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d1.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d2.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d3.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d4.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d5.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d6.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d2/50000000-0000-0000-0000-0000000000e1.jpg');
select is((select count(*)::int from public.private_album_photos where album_id = '40000000-0000-0000-0000-0000000000d1'), 6, 'Prémium: šesť fotiek');
select throws_ok($$ insert into public.private_album_photos (album_id, storage_path) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d/40000000-0000-0000-0000-0000000000d1/50000000-0000-0000-0000-0000000000d7.jpg') $$, 'P0413', null, 'Prémium: siedma fotka neprejde');
select lives_ok($$ select public.share_album('60000000-0000-0000-0000-0000000000db', '40000000-0000-0000-0000-0000000000d1', '24h') $$, 'Prémium: zdieľanie s časovačom 24 h');
select public.share_album('60000000-0000-0000-0000-0000000000db', '40000000-0000-0000-0000-0000000000d2', '1h');
select isnt((select album_expires_at from public.messages where album_id = '40000000-0000-0000-0000-0000000000d1'), null, 'karta nesie čas vypršania');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 7, 'B vidí 6 + 1 fotku od P');

-- Pokles z Prémia: nič sa nemaže, nadlimitné je zamknuté
reset role;
update public.entitlements set is_premium = false where user_id = '00000000-0000-0000-0000-00000000000d';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos'), 3, 'po poklese B vidí iba 3 fotky prvého albumu');
select is((select status from public.get_shared_album((select id from public.messages where album_id = '40000000-0000-0000-0000-0000000000d2'))), 'revoked', 'zamknutý album je pre B nedostupný');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d"}', true);
select throws_ok($$ select public.share_album('60000000-0000-0000-0000-0000000000db', '40000000-0000-0000-0000-0000000000d2', 'forever') $$, 'P0402', null, 'zamknutý album sa nedá zdieľať');
select is((select count(*)::int from public.private_album_photos), 7, 'po poklese sa nič nezmazalo');
reset role;
update public.entitlements set is_premium = true where user_id = '00000000-0000-0000-0000-00000000000d';
set local role authenticated;


-- Blok: granty oboma smermi preč, karty ukončené
reset role;
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000d');

select is((select count(*)::int from public.private_album_grants g join public.private_albums a on a.id = g.album_id where a.user_id = '00000000-0000-0000-0000-00000000000d'), 0, 'blok zmaže granty');
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000db' and album_id is not null and album_revoked_at is null), 0, 'blok ukončí karty');
delete from public.blocks where blocker_id = '00000000-0000-0000-0000-00000000000b';
update public.private_album_grants set expires_at = null;
insert into public.private_album_grants (album_id, granted_to_user_id) values ('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'album-photos' and name like '00000000-0000-0000-0000-00000000000d/%'), 6, 'grant platí iba pre zdieľaný album');

-- Zmazanie albumu a účtu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ delete from public.private_albums where id = '40000000-0000-0000-0000-0000000000a1' $$, 'A zmaže album');
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab' and album_revoked_at is null), 0, 'karty zmazaného albumu sú ukončené');
reset role;

select lives_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-00000000000d' $$, 'zmazanie účtu s albumami a grantmi');
select is((select count(*)::int from public.private_album_grants), 0, 'granty zmizli kaskádou');

select * from finish();
rollback;
