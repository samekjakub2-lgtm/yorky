-- E-mail pri neprečítanej správe: komu a kedy, limity 6/12 h, 3 bez otvorenia, blok, ban, zmazaný
-- chat, prepínač, denný strop, zámok dávky, odhlásenie kľúčom a práva.
begin;
select plan(52);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.due() returns boolean language sql as $$
  select exists (select 1 from private.message_email_recipients() r where r.user_id = pg_temp.u(2))
$$;

-- 1 píše 2. Obaja sú hodinu neaktívni, správa má 30 minút.
insert into auth.users (id, email, email_confirmed_at)
  select pg_temp.u(i), 'u' || i || '@example.com', now() from generate_series(1, 80) i;
insert into public.profiles (id, display_name, birth_date, locale, last_active_at)
  select pg_temp.u(i), 'U' || i, '1990-01-01', 'cs', now() - interval '1 hour' from generate_series(1, 3) i;
insert into public.user_consents (user_id, kind, version)
  select pg_temp.u(i), 'privacy', '2026-12-22' from generate_series(1, 80) i;
insert into public.conversations (id, user_a, user_b) values
  ('60000000-0000-0000-0000-000000000012', pg_temp.u(1), pg_temp.u(2));
insert into public.messages (id, conversation_id, sender_id, body, created_at) values
  ('80000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000012', pg_temp.u(1), 'tajný text',
   now() - interval '30 minutes');

-- ---- Podmienky ---------------------------------------------------------------
select ok(pg_temp.due(), 'neprečítaná 30 min, neaktívny: áno');
select is((select count(*)::int from private.message_email_recipients()), 1, 'odosielateľ e-mail nedostane');

update public.messages set created_at = now() - interval '19 minutes';
select ok(not pg_temp.due(), 'pred 20 minútami nie');
update public.messages set created_at = now() - interval '25 hours';
select ok(not pg_temp.due(), 'staršia ako 24 h nie');
update public.messages set created_at = now() - interval '30 minutes', read_at = now();
select ok(not pg_temp.due(), 'prečítaná nie');
update public.messages set read_at = null;

update public.profiles set last_active_at = now() - interval '5 minutes' where id = pg_temp.u(2);
select ok(not pg_temp.due(), 'práve aktívny nie');
update public.profiles set hide_online = true where id = pg_temp.u(2);
select ok(not pg_temp.due(), 'aktívny so skrytým online stavom tiež nie');
update public.profiles set last_active_at = now() - interval '1 hour' where id = pg_temp.u(2);
select ok(pg_temp.due(), 'neaktívny so skrytým online stavom áno');

update public.profiles set email_notifications = false where id = pg_temp.u(2);
select ok(not pg_temp.due(), 'vypnutý prepínač nie');
update public.profiles set email_notifications = true where id = pg_temp.u(2);

update auth.users set email_confirmed_at = null where id = pg_temp.u(2);
select ok(not pg_temp.due(), 'neoverený e-mail nie');
update auth.users set email_confirmed_at = now() where id = pg_temp.u(2);

update public.user_consents set version = '2026-12-09' where user_id = pg_temp.u(2);
select ok(not pg_temp.due(), 'bez súhlasu s novými zásadami nie');
update public.user_consents set version = '2027-02-01' where user_id = pg_temp.u(2);
select ok(pg_temp.due(), 'novšia verzia zásad stačí');

insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(2), pg_temp.u(1));
select ok(not pg_temp.due(), 'príjemca blokuje odosielateľa: nie');
delete from public.blocks where blocker_id = pg_temp.u(2);
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(1), pg_temp.u(2));
select ok(not pg_temp.due(), 'odosielateľ blokuje príjemcu: nie');
delete from public.blocks where blocker_id = pg_temp.u(1);

insert into private.user_bans (user_id, reason) values (pg_temp.u(1), 'test ban');
select ok(not pg_temp.due(), 'zabanovaný odosielateľ: nie');
delete from private.user_bans where user_id = pg_temp.u(1);
insert into private.user_bans (user_id, reason) values (pg_temp.u(2), 'test ban');
select ok(not pg_temp.due(), 'zabanovaný príjemca: nie');
delete from private.user_bans where user_id = pg_temp.u(2);

insert into public.conversation_user_state (conversation_id, user_id, cleared_at) values
  ('60000000-0000-0000-0000-000000000012', pg_temp.u(2), now() - interval '10 minutes');
select ok(not pg_temp.due(), 'chat zmazaný po správe: nie');
update public.conversation_user_state set cleared_at = now() - interval '2 hours';
select ok(pg_temp.due(), 'správa po zmazaní chatu: áno');
delete from public.conversation_user_state where user_id = pg_temp.u(2);

update public.messages set deleted_at = now(), body = null;
select ok(not pg_temp.due(), 'stiahnutá správa: nie');
update public.messages set deleted_at = null, body = 'tajný text';

-- ---- Práva -------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(2))::text, true);
select throws_ok($$ select * from public.claim_message_emails() $$, '42501', null, 'klient dávku nevyzdvihne');
select throws_ok($$ select public.finish_message_emails(array[]::uuid[]) $$, '42501', null, 'klient nepotvrdzuje');
select throws_ok($$ select public.unsubscribe_message_emails(gen_random_uuid()) $$, '42501', null,
  'klient nevolá odhlásenie kľúčom');
select throws_ok($$ select * from private.message_email_state $$, '42501', null, 'stav klient nečíta');
select throws_ok($$ select private.message_email_tick() $$, '42501', null, 'cron funkciu klient nevolá');
select lives_ok($$ update public.profiles set email_notifications = false where id = auth.uid() $$,
  'vlastný prepínač sa dá vypnúť');
update public.profiles set email_notifications = false where id = pg_temp.u(1);
reset role;
select set_config('request.jwt.claims', '{}', true);
select is((select array_agg(email_notifications order by id) from public.profiles), array[true, false, true],
  'cudzí prepínač sa zmeniť nedá');
select ok(not pg_temp.due(), 'po vypnutí v nastaveniach e-mail nepríde');
update public.profiles set email_notifications = true;

-- ---- Dávka -------------------------------------------------------------------
set local role service_role;
create temp table claim1 as select * from public.claim_message_emails();
select is((select array_agg(email || ' ' || lang) from claim1), array['u2@example.com cs'],
  'dávka obsahuje adresu a jazyk príjemcu');
select is((select count(*)::int from public.claim_message_emails()), 0, 'druhý beh toho istého nevyberie');
reset role;
select is(
  (select array_agg(a.name order by a.name) from pg_proc p, unnest(p.proargnames, p.proargmodes) a(name, mode)
    where p.proname = 'claim_message_emails' and a.mode = 't'),
  array['email', 'lang', 'send_id', 'unsubscribe_token', 'user_id'],
  'dávka nenesie nič o odosielateľovi ani o správe');

-- Zlyhanie: po uplynutí zámku sa skúsi znova s rovnakým send_id.
update private.message_email_state set claimed_until = now() - interval '1 second';
set local role service_role;
create temp table claim2 as select * from public.claim_message_emails();
select is((select send_id from claim2), (select send_id from claim1), 'opakovanie má rovnaké send_id');
select public.finish_message_emails(array(select send_id from claim2));
reset role;
select is((select sent from private.message_email_daily), 1, 'denný počet sa zvýšil');
select ok(not pg_temp.due(), 'po odoslaní na tú istú správu nie');

-- ---- Limity ------------------------------------------------------------------
-- Appku neotvoril: 12 hodín.
update public.profiles set last_active_at = now() - interval '2 days' where id = pg_temp.u(2);
update private.message_email_state set last_sent_at = now() - interval '11 hours';
select ok(pg_temp.due() is false, 'nová správa po 11 h bez otvorenia: ešte nie');
update private.message_email_state set last_sent_at = now() - interval '13 hours';
select ok(pg_temp.due(), 'po 13 h áno');
update private.message_email_state set unanswered = 3;
select ok(not pg_temp.due(), 'po 3 e-mailoch bez otvorenia už nie');
-- Appku otvoril: 6 hodín a počítadlo sa nuluje.
update public.profiles set last_active_at = now() - interval '2 hours' where id = pg_temp.u(2);
select ok(pg_temp.due(), 'po otvorení appky znova áno');
update private.message_email_state set last_sent_at = now() - interval '5 hours';
select ok(not pg_temp.due(), 'po otvorení, ale iba 5 h od e-mailu: nie');
update private.message_email_state set last_sent_at = now() - interval '7 hours';
set local role service_role;
select public.finish_message_emails(array(select send_id from public.claim_message_emails()));
reset role;
select is((select unanswered from private.message_email_state)::int, 1, 'počítadlo začalo odznova');
update public.profiles set last_active_at = now() - interval '2 days' where id = pg_temp.u(2);
update private.message_email_state set last_sent_at = now() - interval '13 hours';
set local role service_role;
select public.finish_message_emails(array(select send_id from public.claim_message_emails()));
reset role;
select is((select unanswered from private.message_email_state)::int, 2, 'ďalší e-mail bez otvorenia pripočíta');

-- ---- Denný strop -------------------------------------------------------------
update private.message_email_state set last_sent_at = now() - interval '13 hours';
update private.message_email_daily set sent = 60;
set local role service_role;
select is((select count(*)::int from public.claim_message_emails()), 0, 'po 60 e-mailoch denne ticho');
reset role;
update private.message_email_daily set sent = 60, day = day - 1;
select is(private.message_email_budget(), 60, 'ďalší deň sa ráta odznova');
select lives_ok($$ select private.message_email_tick() $$, 'cron funkcia prebehne aj bez pg_net');

-- Strop skráti aj dávku.
insert into public.profiles (id, display_name, birth_date, last_active_at)
  select pg_temp.u(i), 'U' || i, '1990-01-01', now() - interval '1 hour' from generate_series(10, 15) i;
insert into public.conversations (id, user_a, user_b)
  select ('61000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, pg_temp.u(1), pg_temp.u(i)
    from generate_series(10, 15) i;
insert into public.messages (conversation_id, sender_id, body, created_at)
  select ('61000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, pg_temp.u(1), 'x', now() - interval '30 minutes'
    from generate_series(10, 15) i;
insert into private.message_email_daily (day, sent) values ((now() at time zone 'utc')::date, 58)
  on conflict (day) do update set sent = 58;
set local role service_role;
select is((select count(*)::int from public.claim_message_emails(50)), 2, 'dávka neprekročí zvyšok denného stropu');
reset role;

-- ---- Odhlásenie kľúčom -------------------------------------------------------
set local role service_role;
select lives_ok($$ select public.unsubscribe_message_emails(gen_random_uuid()) $$, 'neznámy kľúč nič neprezradí');
select public.unsubscribe_message_emails((select unsubscribe_token from claim1));
reset role;
select is((select email_notifications from public.profiles where id = pg_temp.u(2)), false, 'kľúč vypne e-maily');
select is((select count(*)::int from public.profiles where not email_notifications), 1, 'iba jednému používateľovi');
select ok(not pg_temp.due(), 'po odhlásení e-mail nepríde');

-- ---- Zmazanie účtu a RLS -----------------------------------------------------
delete from auth.users where id = pg_temp.u(2);
select is((select count(*)::int from private.message_email_state where user_id = pg_temp.u(2)), 0,
  'zmazanie účtu zmaže aj stav e-mailov');
select ok((select bool_and(relrowsecurity) from pg_class
            where oid in ('private.message_email_state'::regclass, 'private.message_email_daily'::regclass)),
  'tabuľky majú RLS');

-- Export dát: iba o volajúcom, bez kľúča na odhlásenie.
insert into private.message_email_state (user_id, last_sent_at, unanswered)
  values (pg_temp.u(1), now(), 2)
  on conflict (user_id) do update set last_sent_at = excluded.last_sent_at, unanswered = 2;
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1), 'role', 'authenticated')::text, true);
select is(public.export_my_engagement() -> 'message_emails' ->> 'unanswered', '2',
  'export obsahuje stav e-mailov');
select ok(public.export_my_engagement()::text !~ 'token', 'export neobsahuje kľúč na odhlásenie');

select * from finish();
rollback;
