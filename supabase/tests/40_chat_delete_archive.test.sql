-- Mazanie a archivácia chatov: iba pre volajúceho, skrytie v RLS (správy, súbory, karta albumu,
-- jednorazová fotka), nová správa chat znova otvorí / vytiahne z archívu, zrušenie prístupu
-- k albumom, reálne zmazanie po zmazaní oboma, blok, export.
begin;
select plan(44);

-- A a B si píšu, C je cudzí, D blokuje A.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1990-01-01');
insert into public.conversations (id, user_a, user_b) values
  ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('60000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d');
insert into storage.objects (bucket_id, name) values
  ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a1.jpg'),
  ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/70000000-0000-0000-0000-0000000000b1.jpg'),
  ('chat-voice', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/70000000-0000-0000-0000-0000000000b2.m4a'),
  ('album-photos', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg');
insert into public.private_albums (id, user_id, title) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Tajné');
insert into public.private_album_photos (album_id, storage_path, position) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.jpg', 0);
insert into public.private_album_grants (album_id, granted_to_user_id) values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b');

-- Staré správy (pred zmazaním): text, fotky oboch, hlasovka, karta albumu.
insert into public.messages (id, conversation_id, sender_id, body, created_at) values
  ('80000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'ahoj', now() - interval '1 hour'),
  ('80000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'čau', now() - interval '59 minutes');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
insert into public.messages (id, conversation_id, sender_id, photo_path, created_at) values
  ('80000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a1.jpg', now() - interval '58 minutes');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
insert into public.messages (id, conversation_id, sender_id, photo_path, created_at) values
  ('80000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/70000000-0000-0000-0000-0000000000b1.jpg', now() - interval '57 minutes');
insert into public.messages (id, conversation_id, sender_id, voice_path, voice_duration_ms, created_at) values
  ('80000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/70000000-0000-0000-0000-0000000000b2.m4a', 3000, now() - interval '56 minutes');
insert into public.messages (id, conversation_id, sender_id, album_id, created_at) values
  ('80000000-0000-0000-0000-000000000006', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', now() - interval '55 minutes');
insert into public.messages (conversation_id, sender_id, body, created_at) values
  ('60000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000d', 'hej', now() - interval '1 hour');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.conversation_user_state'::regclass),
  'conversation_user_state má RLS');

set local role authenticated;

-- ---------------------------------------------------------------------------
-- Prístup a zápis
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ insert into public.conversation_user_state (conversation_id, user_id, archived_at) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', now()) $$,
  '42501', null, 'priamy INSERT neprejde (iba RPC)');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select throws_ok($$ select public.set_conversation_archived('60000000-0000-0000-0000-0000000000ab', true) $$,
  'P0002', null, 'cudzí chat nearchivuje');
select throws_ok($$ select public.delete_conversation_for_me('60000000-0000-0000-0000-0000000000ab') $$,
  'P0002', null, 'cudzí chat nezmaže');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select public.set_conversation_archived('60000000-0000-0000-0000-0000000000ad', true) $$,
  'P0002', null, 'blokovaný chat sa nearchivuje');
select lives_ok($$ select public.delete_conversation_for_me('60000000-0000-0000-0000-0000000000ad', false) $$,
  'blokovaný chat si zmazať môžem');

-- ---------------------------------------------------------------------------
-- Archív
-- ---------------------------------------------------------------------------
select is((select is_archived from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  false, 'na začiatku nie je archivovaný');
select lives_ok($$ select public.set_conversation_archived('60000000-0000-0000-0000-0000000000ab', true) $$,
  'A archivuje chat');
select is((select is_archived from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  true, 'A ho vidí v archíve');
select is((select count(*)::int from public.conversation_user_state), 2,
  'A vidí svoj stav oboch chatov');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select is_archived from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  false, 'u B archivovaný nie je');
select is((select count(*)::int from public.conversation_user_state), 0, 'B nevidí stav A');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.set_conversation_archived('60000000-0000-0000-0000-0000000000ab', false) $$,
  'A vráti chat z archívu');
select is((select is_archived from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  false, 'po vrátení nie je v archíve');
select lives_ok($$ select public.set_conversation_archived('60000000-0000-0000-0000-0000000000ab', true) $$,
  'A znova archivuje');
reset role;
insert into public.messages (id, conversation_id, sender_id, body, created_at) values
  ('80000000-0000-0000-0000-000000000007', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'si tam?', now() + interval '1 second');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select is_archived from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  false, 'nová správa vytiahne chat z archívu');

-- ---------------------------------------------------------------------------
-- Zmazanie pre A
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  7, 'A pred zmazaním vidí 7 správ');
select is((select unread_count from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  4, 'A má 4 neprečítané');
reset role;
-- Zmazanie „neskôr“ ako všetky doterajšie správy (v teste je now() konštantné).
update public.messages set created_at = now() - interval '1 minute' where id = '80000000-0000-0000-0000-000000000007';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.delete_conversation_for_me('60000000-0000-0000-0000-0000000000ab') $$,
  'A zmaže chat (so zrušením prístupu k albumom)');
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  0, 'A nevidí žiadnu starú správu');
select is((select count(*)::int from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  0, 'chat zmizol zo zoznamu A');
select is((select count(*)::int from public.list_conversations('60000000-0000-0000-0000-0000000000ab')),
  1, 'priamo (hlavička) chat existuje, dá sa znova písať');
select is((select last_message_kind from public.list_conversations('60000000-0000-0000-0000-0000000000ab')),
  null, 'hlavička neukazuje zmazanú správu');
select is((select count(*)::int from storage.objects where bucket_id in ('chat-photos', 'chat-voice')),
  0, 'A nepodpíše žiadny súbor zmazaného chatu (ani vlastnú fotku)');
select throws_ok($$ select * from public.get_shared_album('80000000-0000-0000-0000-000000000006') $$,
  'P0002', null, 'kartu albumu zo zmazanej časti A neotvorí');
select is((select archived_at from public.conversation_user_state where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  null, 'zmazanie zruší archív');

-- B nič nestratil, ale prístup k albumu A mu zanikol.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  7, 'B vidí všetky správy');
select is((select count(*)::int from storage.objects where bucket_id in ('chat-photos', 'chat-voice')),
  3, 'B vidí všetky súbory chatu');
select is((select count(*)::int from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  1, 'B má chat v zozname');
select is((select status from public.get_shared_album('80000000-0000-0000-0000-000000000006')),
  'revoked', 'B: karta albumu je odobratá');
select ok(not private.has_album_access('40000000-0000-0000-0000-0000000000a1'), 'B už nemá prístup k albumu A');

-- Nová správa od B chat u A znova otvorí – iba s ňou.
reset role;
insert into public.messages (id, conversation_id, sender_id, body, created_at) values
  ('80000000-0000-0000-0000-000000000008', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'ešte raz', now() + interval '1 second');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select array_agg(id) from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  array['80000000-0000-0000-0000-000000000008']::uuid[], 'A vidí iba novú správu');
select is((select unread_count from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  1, 'neprečítaná je iba nová správa');
select is((select last_message_body from public.list_conversations() where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  'ešte raz', 'chat je späť v zozname A s novou správou');
select is((select count(*)::int from public.export_cleared_sent_messages()),
  3, 'export obsahuje moje 3 odoslané správy zo zmazanej časti');
select is((select count(*)::int from public.export_cleared_sent_messages()
             where conversation_id = '60000000-0000-0000-0000-0000000000ad'),
  0, 'export vynechá blokovaný chat');

-- Staré správy sa po zmazaní iba u A nemažú.
reset role;
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  8, 'v DB sú stále všetky správy (B ich má)');
select is((select count(*)::int from private.storage_purge_queue), 0, 'žiadne súbory vo fronte');

-- ---------------------------------------------------------------------------
-- Zmaže aj B → staré správy do času zmazania A naozaj zmiznú
-- ---------------------------------------------------------------------------
-- Zmazanie A posunieme do minulosti, nech sú hranice odlíšiteľné.
update public.conversation_user_state set cleared_at = now() - interval '30 seconds'
 where user_id = '00000000-0000-0000-0000-00000000000a' and conversation_id = '60000000-0000-0000-0000-0000000000ab';
update public.messages set created_at = now() - interval '10 seconds' where id = '80000000-0000-0000-0000-000000000008';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.delete_conversation_for_me('60000000-0000-0000-0000-0000000000ab', false) $$,
  'B zmaže chat');
select is((select count(*)::int from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  0, 'B už nevidí nič');
reset role;
select is((select array_agg(id) from public.messages where conversation_id = '60000000-0000-0000-0000-0000000000ab'),
  array['80000000-0000-0000-0000-000000000008']::uuid[], 'v DB ostala iba správa, ktorú A ešte vidí');
select is((select count(*)::int from private.storage_purge_queue
            where bucket in ('chat-photos', 'chat-voice')),
  3, 'súbory starých správ sú vo fronte na zmazanie');
select is((select count(*)::int from public.private_album_grants), 0, 'grant zostal zrušený');

-- Zmazanie účtu zmaže aj stav konverzácie.
delete from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.conversation_user_state
            where user_id = '00000000-0000-0000-0000-00000000000a'),
  0, 'zmazanie účtu zmaže stav konverzácií');

select * from finish();
rollback;
