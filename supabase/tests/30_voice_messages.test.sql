-- Hlasové správy v chate (messages.voice_path + Storage bucket chat-voice).
begin;
select plan(28);

-- A, B sú v konverzácii; C je cudzí. A má Prémium (Unsend).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000a', true);
insert into public.conversations (id, user_a, user_b) values
  ('20000000-0000-0000-0000-0000000000ab',
   '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

select is((select public from storage.buckets where id = 'chat-voice'), false, 'bucket chat-voice je súkromný');
select is((select allowed_mime_types from storage.buckets where id = 'chat-voice'),
  array['audio/mp4', 'audio/webm', 'audio/ogg'], 'bucket prijíma iba audio');
select is((select file_size_limit from storage.buckets where id = 'chat-voice'), 1048576::bigint,
  'bucket má limit 1 MB');

select set_config('storage.allow_delete_query', 'true', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Storage: upload
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-voice',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-00000000000a.m4a') $$,
  'A nahrá hlasovku (m4a) do svojho priečinka');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-voice',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm') $$,
  'A nahrá hlasovku (webm)');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-voice',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a3.ogg') $$,
  'A nahrá tretiu hlasovku (neskôr sirota)');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-voice',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-0000000000b2.m4a') $$,
  '42501', null, 'A nemôže nahrať do priečinka B');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-voice',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a4.mp3') $$,
  '42501', null, 'iná prípona neprejde');

-- Správy s hlasovkou
select lives_ok(
  $$ insert into public.messages (id, conversation_id, sender_id, voice_path, voice_duration_ms) values (
     '50000000-0000-0000-0000-000000000001',
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-00000000000a.m4a', 12345) $$,
  'A pošle hlasovku');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, voice_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm') $$,
  '23514', null, 'hlasovka bez dĺžky neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, voice_path, voice_duration_ms) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm', 60001) $$,
  '23514', null, 'hlasovka dlhšia ako 60 s neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, body, voice_path, voice_duration_ms) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'text',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm', 5000) $$,
  '23514', null, 'text a hlasovka naraz neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, voice_path, voice_duration_ms) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000ff.m4a', 5000) $$,
  '23514', null, 'hlasovka, ktorá nie je nahraná, neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, voice_path, voice_duration_ms) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/40000000-0000-0000-0000-00000000000b.m4a', 5000) $$,
  '23514', null, 'cudzia cesta neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, voice_path, voice_duration_ms, view_once) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm', 5000, true) $$,
  '23514', null, 'jednorazová hlasovka nie je');
select lives_ok(
  $$ insert into public.messages (id, conversation_id, sender_id, voice_path, voice_duration_ms, created_at) values (
     '50000000-0000-0000-0000-000000000002',
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm', 60000,
     now() + interval '1 second') $$,
  'hlasovka s 60 s prejde');

select is((select last_message_kind from public.list_conversations()), 'voice',
  'zoznam konverzácií ukáže druh „voice“');

-- Storage: update / delete
update storage.objects set name = name || 'x' where bucket_id = 'chat-voice';
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice' and name like '%x'), 0,
  'hlasovku nikto neprepíše');
delete from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-00000000000a.m4a';
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 3,
  'odoslanú hlasovku nemožno zmazať');

-- B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 2,
  'B vidí hlasovky zo správ (nie cudziu „sirotu“)');
select is((select voice_duration_ms from public.messages where id = '50000000-0000-0000-0000-000000000001'), 12345,
  'B vidí dĺžku hlasovky');
delete from storage.objects where bucket_id = 'chat-voice';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 3, 'B nezmaže súbory A');
set local role authenticated;

-- C
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 0,
  'C nevidí cudzie hlasovky');

-- A zmaže svoju sirotu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
delete from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a3.ogg';
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 2,
  'A zmaže vlastnú neodoslanú hlasovku');

-- Unsend
select lives_ok($$ select public.unsend_message('50000000-0000-0000-0000-000000000002') $$, 'Unsend hlasovky');
reset role;
select ok((select voice_path is null and voice_duration_ms is null and deleted_at is not null
             from public.messages where id = '50000000-0000-0000-0000-000000000002'),
  'Unsend vymaže hlasovku zo správy');
select is((select count(*)::int from private.storage_purge_queue
            where bucket = 'chat-voice'
              and path = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/40000000-0000-0000-0000-0000000000a2.webm'),
  1, 'súbor po Unsend ide do fronty mazania');

-- Blok: B už hlasovku nevidí
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-voice'), 0,
  'po bloku B nevidí hlasovky');

select * from finish();
rollback;
