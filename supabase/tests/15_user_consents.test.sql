-- Právne súhlasy (audit trail), poistka pri vytvorení profilu a rate limit exportu dát.
begin;
select plan(17);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.user_consents (user_id, kind, version) values
  ('00000000-0000-0000-0000-00000000000b', 'terms', '2026-12-01');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Bez súhlasov nevznikne profil.
select throws_ok(
  $$ insert into public.profiles (id, display_name, birth_date)
     values ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01') $$,
  'P0403', null, 'profil bez súhlasov je zamietnutý');

-- Klient nezapisuje priamo.
select throws_ok(
  $$ insert into public.user_consents (user_id, kind, version)
     values ('00000000-0000-0000-0000-00000000000a', 'terms', '2026-12-01') $$,
  '42501', null, 'priamy INSERT do user_consents je zakázaný');

-- RPC vyžaduje oba súhlasy a platné verzie.
select throws_ok($$ select public.accept_legal_consents('2026-12-01', '2026-12-01', true, false) $$,
  '22023', null, 'bez súhlasu podľa čl. 9 RPC zlyhá');
select throws_ok($$ select public.accept_legal_consents('2026-12-01', '2026-12-01', false, true) $$,
  '22023', null, 'bez potvrdenia veku RPC zlyhá');
select throws_ok($$ select public.accept_legal_consents('2026-12-01', '2026-12-01', null, true) $$,
  '22023', null, 'null nie je súhlas');
select throws_ok($$ select public.accept_legal_consents('v1; drop', '2026-12-01', true, true) $$,
  '22023', null, 'neplatná verzia je zamietnutá');
select lives_ok($$ select public.accept_legal_consents('2026-12-01', '2026-11-30', true, true) $$,
  'A udelí súhlasy');

select is(
  (select array_agg(kind || ':' || version order by kind) from public.user_consents),
  array['age_18:2026-12-01', 'privacy:2026-11-30', 'sensitive_data:2026-11-30', 'terms:2026-12-01'],
  'A vidí iba svoje štyri súhlasy so správnymi verziami');

-- Append-only: žiadna úprava ani mazanie (RLS bez politík / bez grantov).
select throws_ok($$ update public.user_consents set version = '2020-01-01' $$,
  '42501', null, 'UPDATE súhlasov je zakázaný');
select throws_ok($$ delete from public.user_consents $$,
  '42501', null, 'DELETE súhlasov je zakázaný');

select lives_ok(
  $$ insert into public.profiles (id, display_name, birth_date)
     values ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01') $$,
  'so súhlasmi profil vznikne');

-- Export dát: raz za 24 hodín.
select lives_ok($$ select public.begin_data_export() $$, 'prvý export je povolený');
select throws_ok($$ select public.begin_data_export() $$,
  'P0429', null, 'druhý export do 24 hodín je zamietnutý');

-- Anonym nemá prístup k RPC ani k tabuľke.
reset role;
select ok(not has_function_privilege('anon',
  'public.accept_legal_consents(text, text, boolean, boolean)', 'execute'),
  'anon nevolá accept_legal_consents');
select ok(not has_function_privilege('anon', 'public.begin_data_export()', 'execute'),
  'anon nevolá begin_data_export');

-- Zmazanie účtu zmaže aj súhlasy (kaskáda z auth.users).
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.user_consents
            where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'súhlasy zmiznú so zmazaním účtu');
select is((select count(*)::int from public.user_consents), 1, 'súhlasy B ostali');

select * from finish();
rollback;
