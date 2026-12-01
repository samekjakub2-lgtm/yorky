-- list_conversations: hlavná fotka a viditeľnosť profilu druhej strany v chate.
-- Inkognito = bez fotky a bez odkazu; blokovanie a ban skryjú celú konverzáciu.
begin;
select plan(9);

-- A píše s B (má 2 fotky), C (inkognito s fotkou), D (bez fotky) a E (zabanovaný).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e');
-- Inkognito je prémiová funkcia.
insert into public.entitlements (user_id, is_premium)
  values ('00000000-0000-0000-0000-00000000000c', true);
insert into public.profiles (id, display_name, birth_date, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01', true),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000e', 'E', '1990-01-01', false);
insert into public.profile_photos (user_id, storage_path, position) values
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/druha.jpg', 1),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/hlavna.jpg', 0),
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000c/tajna.jpg', 0),
  ('00000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000e/ban.jpg', 0);
insert into public.conversations (id, user_a, user_b) values
  ('10000000-0000-0000-0000-0000000000ab', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('10000000-0000-0000-0000-0000000000ac', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c'),
  ('10000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000d'),
  ('10000000-0000-0000-0000-0000000000ae', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000e');
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000e', 'test');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select is(
  (select primary_photo_path from public.list_conversations('10000000-0000-0000-0000-0000000000ab')),
  '00000000-0000-0000-0000-00000000000b/hlavna.jpg', 'fotka B je jeho hlavná fotka (pozícia 0)');
select is(
  (select profile_visible from public.list_conversations('10000000-0000-0000-0000-0000000000ab')),
  true, 'profil B je viditeľný');
select is(
  (select primary_photo_path from public.list_conversations('10000000-0000-0000-0000-0000000000ac')),
  null, 'inkognito C: žiadna fotka');
select is(
  (select profile_visible from public.list_conversations('10000000-0000-0000-0000-0000000000ac')),
  false, 'inkognito C: profil sa neotvára');
select is(
  (select primary_photo_path from public.list_conversations('10000000-0000-0000-0000-0000000000ad')),
  null, 'D bez fotky: null (UI ukáže iniciálu)');
select is(
  (select count(*)::int from public.list_conversations('10000000-0000-0000-0000-0000000000ae')), 0,
  'zabanovaný E: konverzácia ani fotka sa nevrátia');
select is(
  (select count(*)::int from public.list_conversations()), 3, 'A vidí B, C, D (nie zabanovaného E)');

-- B zablokuje A → A nedostane ani fotku B.
reset role;
insert into public.blocks (blocker_id, blocked_id)
  values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is(
  (select count(*)::int from public.list_conversations('10000000-0000-0000-0000-0000000000ab')), 0,
  'po bloku A nedostane konverzáciu ani fotku B');

-- Výsledok neobsahuje žiadny stĺpec s polohou.
reset role;
select is(
  (select count(*)::int from information_schema.parameters
    where specific_schema = 'public'
      and specific_name like 'list\_conversations\_%'
      and parameter_mode = 'OUT'
      and (parameter_name ilike '%loc%' or parameter_name ilike '%lat%'
        or parameter_name ilike '%lng%' or parameter_name ilike '%geo%')),
  0, 'list_conversations nevracia polohu');

select * from finish();
rollback;
