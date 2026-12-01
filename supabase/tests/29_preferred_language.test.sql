-- Ručne zvolený jazyk: profiles.preferred_language (nullable, CHECK sk/cs), mení ho iba
-- vlastník (RLS + stĺpcový grant), anon nič; žiadna RPC ho nevracia o iných;
-- claim_push_outbox vracia jazyk príjemcu (preferred_language → locale → sk).
begin;
select plan(12);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date, locale) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', 'sk'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01', 'cs'),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1990-01-01', 'sk');

select col_is_null('public', 'profiles', 'preferred_language',
  'preferred_language je nullable (null = podľa prehliadača)');
select is(
  (select preferred_language from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  null, 'nový profil nemá ručne zvolený jazyk');
select ok(not has_column_privilege('anon', 'public.profiles', 'preferred_language', 'update'),
  'anon jazyk nemení');

-- Vlastník
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select lives_ok(
  $$ update public.profiles set preferred_language = 'cs' where id = auth.uid() $$,
  'vlastník si nastaví jazyk');
select is(
  (select preferred_language from public.profiles where id = auth.uid()), 'cs',
  'jazyk je uložený');
select throws_ok(
  $$ update public.profiles set preferred_language = 'de' where id = auth.uid() $$,
  '23514', null, 'nepodporovaný jazyk odmietne CHECK');
select lives_ok(
  $$ update public.profiles set preferred_language = null where id = auth.uid() $$,
  'návrat na automatický jazyk (null)');

-- Cudzí profil: RLS update neprepustí (0 riadkov).
update public.profiles set preferred_language = 'cs'
  where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select is(
  (select preferred_language from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  null, 'cudzí jazyk sa zmeniť nedá');

-- Žiadna funkcia v public nevracia preferred_language (údaje iných iba cez RPC).
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and pg_get_function_result(p.oid) ilike '%preferred_language%'),
  0, 'žiadna RPC nevracia preferred_language');

-- claim_push_outbox: jazyk príjemcu.
update public.profiles set preferred_language = 'cs'
  where id = '00000000-0000-0000-0000-00000000000a';
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-00000000000a', 'https://push.example/a', 'k', 'a'),
  ('00000000-0000-0000-0000-00000000000b', 'https://push.example/b', 'k', 'a'),
  ('00000000-0000-0000-0000-00000000000c', 'https://push.example/c', 'k', 'a');
insert into private.push_outbox (recipient_id, type) values
  ('00000000-0000-0000-0000-00000000000a', 'message'),
  ('00000000-0000-0000-0000-00000000000b', 'like'),
  ('00000000-0000-0000-0000-00000000000c', 'tap');

select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select results_eq(
  $$ select endpoint, type, lang from public.claim_push_outbox() order by endpoint $$,
  $$ values ('https://push.example/a'::text, 'message'::text, 'cs'::text),
            ('https://push.example/b', 'like', 'cs'),
            ('https://push.example/c', 'tap', 'sk') $$,
  'jazyk: ručná voľba → jazyk z registrácie → sk');
reset role;

select ok(not has_function_privilege('authenticated', 'public.claim_push_outbox()', 'execute'),
  'klient nemôže vyzdvihnúť frontu ani po zmene funkcie');
select ok(has_function_privilege('service_role', 'public.claim_push_outbox()', 'execute'),
  'service_role (send-push) frontu vyzdvihne');

select * from finish();
rollback;
