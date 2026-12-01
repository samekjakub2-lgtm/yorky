-- Jednorazové fotky a Unsend: Prémium na serveri, prístup k súboru iba raz a 15 s,
-- fronta mazania súborov, blok a čistenie.
begin;
select plan(39);

insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'), ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01'), ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000a', true);
insert into public.conversations (id, user_a, user_b) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');
-- Súbory nahrané „mimo“ testu.
insert into storage.objects (bucket_id, name) values
  ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/once/70000000-0000-0000-0000-0000000000b1.jpg'), ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a2.jpg'), ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a3.jpg'),
  ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a4.jpg'), ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a5.jpg');
select set_config('storage.allow_delete_query', 'true', true);
set local role authenticated;

-- B nemá Prémium
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/once/70000000-0000-0000-0000-0000000000b2.jpg') $$, '42501', null, 'bez Prémia sa jednorazová fotka nenahrá');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, photo_path, view_once) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000b/once/70000000-0000-0000-0000-0000000000b1.jpg', true) $$, 'P0402', null, 'bez Prémia sa jednorazová fotka nepošle');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, body, view_once_opened_at) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000b', 'x', now()) $$, '42501', null, 'klient nenastaví view_once_opened_at');

-- A má Prémium
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('chat-photos', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg') $$, 'Prémium nahrá jednorazovú fotku');
select lives_ok($$ insert into public.messages (id, conversation_id, sender_id, photo_path, view_once) values ('80000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg', true) $$, 'Prémium pošle jednorazovú fotku');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, photo_path, view_once) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a4.jpg', true) $$, '23514', null, 'jednorazová fotka musí byť v once/');
select throws_ok($$ insert into public.messages (conversation_id, sender_id, photo_path) values ('60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a2.jpg') $$, '23514', null, 'bežná fotka nesmie byť v once/');
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 1, 'odosielateľ vidí neotvorenú fotku');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where name like '%/once/%'), 0, 'príjemca pred otvorením nevidí súbor');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select throws_ok($$ select public.open_view_once('80000000-0000-0000-0000-000000000001') $$, 'P0002', null, 'cudzí fotku neotvorí');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select public.open_view_once('80000000-0000-0000-0000-000000000001') $$, 'P0002', null, 'odosielateľ ju neotvorí ako príjemca');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is(public.open_view_once('80000000-0000-0000-0000-000000000001'), '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg', 'príjemca otvorí fotku');
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 1, 'po otvorení ju príjemca smie podpísať');
select throws_ok($$ select public.open_view_once('80000000-0000-0000-0000-000000000001') $$, 'P0410', null, 'druhýkrát sa otvoriť nedá');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 0, 'odosielateľ po otvorení fotku nevidí');
reset role;
update public.messages set view_once_opened_at = now() - interval '1 minute' where id = '80000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 0, 'po 15 s príjemca fotku nepodpíše');
reset role;
update public.messages set view_once_opened_at = now() where id = '80000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.finish_view_once('80000000-0000-0000-0000-000000000001') $$, 'príjemca zavrie náhľad');
select is((select photo_path from public.messages where id = '80000000-0000-0000-0000-000000000001'), null, 'fotka zmizla zo správy');
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 0, 'po zatvorení súbor nevidí nikto');
select throws_ok($$ update public.messages set deleted_at = now() where id = '80000000-0000-0000-0000-000000000001' $$, '42501', null, 'klient nemení deleted_at');
reset role;
select is((select count(*)::int from private.storage_purge_queue where path = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a1.jpg'), 1, 'súbor je vo fronte na zmazanie');
set local role authenticated;
select throws_ok($$ select * from public.claim_storage_purge() $$, '42501', null, 'klient frontu nevyzdvihne');

-- Unsend
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
insert into public.messages (id, conversation_id, sender_id, body) values ('80000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', 'tajné');
insert into public.messages (id, conversation_id, sender_id, photo_path) values ('80000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a4.jpg');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ select public.unsend_message('80000000-0000-0000-0000-000000000002') $$, 'P0002', null, 'cudziu správu zmazať nemožno');
reset role;
update public.entitlements set is_premium = false where user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select public.unsend_message('80000000-0000-0000-0000-000000000002') $$, 'P0402', null, 'Unsend vyžaduje Prémium');
reset role;
update public.entitlements set is_premium = true where user_id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok($$ select public.unsend_message('80000000-0000-0000-0000-000000000002') $$, 'Prémium zmaže správu pre oboch');
select lives_ok($$ select public.unsend_message('80000000-0000-0000-0000-000000000003') $$, 'Prémium zmaže fotku pre oboch');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.messages where id in ('80000000-0000-0000-0000-000000000002', '80000000-0000-0000-0000-000000000003') and deleted_at is not null and body is null and photo_path is null), 2, 'príjemca vidí iba neutrálny záznam');
select is((select count(*)::int from storage.objects where name = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a4.jpg'), 0, 'zmazanú fotku príjemca nepodpíše');
select is((select last_message_kind from public.list_conversations()), 'deleted', 'náhľad v zozname = zmazaná správa');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select public.unsend_message('80000000-0000-0000-0000-000000000002') $$, 'P0002', null, 'zmazanú správu znova nezmaže');
reset role;
select is((select count(*)::int from private.storage_purge_queue where path = '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/70000000-0000-0000-0000-0000000000a4.jpg'), 1, 'súbor zmazanej fotky je vo fronte');

-- Unsend karty albumu odoberie prístup.
insert into public.private_albums (id, user_id, title) values ('80000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-00000000000a', 'Album');
insert into storage.objects (bucket_id, name) values ('album-photos', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a0/70000000-0000-0000-0000-0000000000c1.jpg');
insert into public.private_album_photos (album_id, storage_path) values ('80000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a0/70000000-0000-0000-0000-0000000000c1.jpg');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select public.share_album('60000000-0000-0000-0000-0000000000ab', '80000000-0000-0000-0000-0000000000a0', 'forever');

select lives_ok($$ select public.unsend_message((select id from public.messages where album_id = '80000000-0000-0000-0000-0000000000a0')) $$, 'Unsend karty albumu');
reset role;
select is((select count(*)::int from public.private_album_grants), 0, 'Unsend karty odobral prístup k albumu');

-- Neotvorená a otvorená (nezavretá) jednorazová fotka; potom blok.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
insert into public.messages (id, conversation_id, sender_id, photo_path, view_once) values
  ('80000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a2.jpg', true),
  ('80000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a3.jpg', true);
reset role;
update public.messages set view_once_opened_at = now() - interval '1 minute' where id = '80000000-0000-0000-0000-000000000005';
select private.expire_view_once();

select is((select photo_path from public.messages where id = '80000000-0000-0000-0000-000000000005'), null, 'otvorená a nezavretá fotka zmizne sama');
insert into public.blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
select is((select photo_path from public.messages where id = '80000000-0000-0000-0000-000000000004'), null, 'blok zmaže neotvorenú jednorazovú fotku');
select is((select count(*)::int from private.storage_purge_queue where path in ('60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a2.jpg', '60000000-0000-0000-0000-0000000000ab/00000000-0000-0000-0000-00000000000a/once/70000000-0000-0000-0000-0000000000a3.jpg')), 2, 'súbory sú vo fronte');

-- Edge Function purge-storage (service_role)
set local role service_role;
select set_config('request.jwt.claims', '{}', true);
select is((select count(*)::int from public.claim_storage_purge(100)), 4, 'service_role vyzdvihne dávku');
select is((select count(*)::int from public.claim_storage_purge(100)), 0, 'vyzdvihnutá dávka sa hneď nezopakuje');
select public.finish_storage_purge((select array_agg(id) from private.storage_purge_queue));
select is((select count(*)::int from private.storage_purge_queue), 0, 'hotové položky zmiznú z fronty');

select * from finish();
rollback;
