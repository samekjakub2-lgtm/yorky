-- Fotky v chate (messages.photo_path + Storage bucket chat-photos) a Realtime „Píše…“.
begin;
select plan(31);

-- A, B sú v konverzácii; C je cudzí.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01');
insert into public.conversations (id, user_a, user_b) values
  ('20000000-0000-0000-0000-0000000000ab',
   '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- Súbor B v konverzácii (nahraný „mimo“ testu).
insert into storage.objects (bucket_id, name) values
  ('chat-photos', '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/30000000-0000-0000-0000-00000000000b.jpg');

select is((select public from storage.buckets where id = 'chat-photos'), false, 'bucket chat-photos je súkromný');
select is((select allowed_mime_types from storage.buckets where id = 'chat-photos'), array['image/jpeg'],
  'bucket prijíma iba JPEG');

-- Storage API maže súbory s týmto nastavením (Supabase inak priamy DELETE zakazuje);
-- o tom, čo smie používateľ zmazať, rozhodujú ďalej RLS politiky.
select set_config('storage.allow_delete_query', 'true', true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Storage: upload
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-photos',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-00000000000a.jpg') $$,
  'A nahrá fotku do svojho priečinka v konverzácii');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-photos',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg') $$,
  'A nahrá druhú fotku (neskôr sirota)');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-photos',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/30000000-0000-0000-0000-0000000000b2.jpg') $$,
  '42501', null, 'A nemôže nahrať do priečinka B');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-photos',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/fotka.png') $$,
  '42501', null, 'iný tvar cesty / prípona neprejde');

-- Správy s fotkou
select lives_ok(
  $$ insert into public.messages (conversation_id, sender_id, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-00000000000a.jpg') $$,
  'A pošle fotku');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/30000000-0000-0000-0000-00000000000b.jpg') $$,
  '23514', null, 'A nemôže poslať fotku z priečinka B');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, body, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'popis',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg') $$,
  '23514', null, 'text a fotka naraz neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a') $$,
  '23514', null, 'prázdna správa neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000ff.jpg') $$,
  '23514', null, 'fotka, ktorá nie je nahraná, neprejde');
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-00000000000a.jpg') $$,
  '23505', null, 'tá istá fotka nemôže byť v dvoch správach');
select lives_ok(
  $$ insert into public.messages (conversation_id, sender_id, body, created_at) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'Ahoj',
     now() + interval '1 second') $$,
  'textová správa funguje ako doteraz');

-- Storage: update / delete
update storage.objects set name = name || 'x' where bucket_id = 'chat-photos';
select is((select count(*)::int from storage.objects where bucket_id = 'chat-photos' and name like '%x'), 0,
  'chatovú fotku nikto neprepíše');
delete from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-00000000000a.jpg';
select is((select count(*)::int from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-00000000000a.jpg'), 1,
  'odoslanú fotku nemožno zmazať');

-- B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-photos'), 2,
  'B vidí fotky v správach konverzácie a svoje vlastné (nie cudziu nepoužitú „sirotu“)');
delete from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg';
reset role;
select is((select count(*)::int from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg'), 1, 'B nezmaže súbor A');
set local role authenticated;
select is((select last_message_is_photo from public.list_conversations()), false,
  'posledná správa (text) nie je fotka');

-- C
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-photos'), 0,
  'C nevidí cudzie chatové fotky');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('chat-photos',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000c/30000000-0000-0000-0000-00000000000c.jpg') $$,
  '42501', null, 'C nenahrá fotku do cudzej konverzácie');

-- Realtime „Píše…“
select set_config('realtime.topic', 'conversation:20000000-0000-0000-0000-0000000000ab', true);
select throws_ok(
  $$ insert into realtime.messages (topic, extension, payload)
     values ('conversation:20000000-0000-0000-0000-0000000000ab', 'broadcast', '{"typing":true}') $$,
  '42501', null, 'C nemôže posielať do cudzieho kanála');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok(
  $$ insert into realtime.messages (topic, extension, payload)
     values ('conversation:20000000-0000-0000-0000-0000000000ab', 'broadcast', '{"typing":true}') $$,
  'A pošle „Píše…“ do svojej konverzácie');
select throws_ok(
  $$ insert into realtime.messages (topic, extension, payload)
     values ('conversation:20000000-0000-0000-0000-0000000000ab', 'presence', '{}') $$,
  '42501', null, 'Presence nie je povolená');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from realtime.messages), 1, 'B prijíma udalosti kanála');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select is((select count(*)::int from realtime.messages), 0, 'C neprijíma udalosti cudzieho kanála');

select set_config('realtime.topic', 'conversation:nieco', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok(
  $$ insert into realtime.messages (topic, extension, payload) values ('conversation:nieco', 'broadcast', '{}') $$,
  '42501', null, 'neplatná téma kanála neprejde');
select set_config('realtime.topic', 'conversation:20000000-0000-0000-0000-0000000000ab', true);

-- Skrytý online stav → A „Píše…“ neposiela.
reset role;
update public.profiles set hide_online = true where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select throws_ok(
  $$ insert into realtime.messages (topic, extension, payload)
     values ('conversation:20000000-0000-0000-0000-0000000000ab', 'broadcast', '{"typing":true}') $$,
  '42501', null, 'so skrytým online stavom sa „Píše…“ neposiela');

-- Rate limit na fotky.
reset role;
insert into private.rate_limits (user_id, action, window_start, hits)
  values ('00000000-0000-0000-0000-00000000000a', 'chat_photo', now(), 30)
  on conflict (user_id, action) do update set hits = 30, window_start = now();
set local role authenticated;
select throws_ok(
  $$ insert into public.messages (conversation_id, sender_id, photo_path) values (
     '20000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a',
     '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg') $$,
  'P0429', null, 'po 30 fotkách za hodinu zasiahne rate limit');

-- A zmaže vlastnú nepoužitú fotku (upratanie po neúspešnom odoslaní).
delete from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg';
reset role;
select is((select count(*)::int from storage.objects where name = '20000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/30000000-0000-0000-0000-0000000000a2.jpg'), 0, 'A zmaže vlastnú nepoužitú fotku');
set local role authenticated;

-- Blok: fotky aj kanál sú pre B nedostupné.
reset role;
insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'chat-photos'), 0,
  'po bloku B nevidí fotky');
select is((select count(*)::int from realtime.messages), 0, 'po bloku B neprijíma „Píše…“');

select * from finish();
rollback;
