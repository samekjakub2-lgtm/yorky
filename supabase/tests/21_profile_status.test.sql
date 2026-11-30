-- Status „Práve teraz“: zapisuje iba RPC (2 alebo 4 h, max. 60 znakov), ostatní vidia iba
-- aktívny status a nikdy čas vypršania, klient si ho nevie nastaviť priamo.
begin;
select plan(22);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01'),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01');
insert into public.user_consents (user_id, kind, version) values
  ('00000000-0000-0000-0000-00000000000c', 'age_18', '2026-11-30'),
  ('00000000-0000-0000-0000-00000000000c', 'sensitive_data', '2026-11-30');
insert into private.user_locations (user_id, location) values
  ('00000000-0000-0000-0000-00000000000a', private.snap_to_grid(48.1486, 17.1077)),
  ('00000000-0000-0000-0000-00000000000b', private.snap_to_grid(48.1513, 17.1077));

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);

-- Priamy zápis nie je možný.
select throws_ok($$ update public.profiles set status_text = 'hack', status_expires_at = now() + interval '30 days'
  where id = '00000000-0000-0000-0000-00000000000b' $$, '42501', null, 'priamy UPDATE statusu je zakázaný');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
insert into public.profiles (id, display_name, birth_date, status_text, status_expires_at)
  values ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', 'navždy', now() + interval '1 year');
reset role;
select is((select status_text from public.profiles where id = '00000000-0000-0000-0000-00000000000c'), null,
  'pri vzniku profilu sa status nedá nastaviť');
select is((select status_expires_at from public.profiles where id = '00000000-0000-0000-0000-00000000000c'), null,
  'pri vzniku profilu sa nenastaví ani čas vypršania');
set local role authenticated;

-- Validácia.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select throws_ok($$ select public.set_my_status('drinks', null, 3) $$, '22023', null, 'iba 2 alebo 4 hodiny');
select throws_ok($$ select public.set_my_status('drinks', null, 24) $$, '22023', null, '24 h nie');
select throws_ok($$ select public.set_my_status(null, repeat('x', 61), 2) $$, '22023', null, '61 znakov nie');
select throws_ok($$ select public.set_my_status('drinks', 'aj text', 2) $$, '22023', null,
  'predvoľba a vlastný text naraz nie');
select throws_ok($$ select public.set_my_status(null, '   ', 2) $$, '22023', null, 'prázdny text nie');
select throws_ok($$ select public.set_my_status('neexistuje', null, 2) $$, '22023', null,
  'neznáma predvoľba nie');

-- Platné nastavenie: čas určí server.
select is(public.set_my_status(null, E'  Len   pokec\n na chvíľu ', 4), now() + interval '4 hours',
  'vlastný text na 4 h – vypršanie určí server');
select is((select status_text from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  'Len pokec na chvíľu', 'text je orezaný a bez zalomení');
select lives_ok($$ select public.set_my_status(null, repeat('ž', 60), 2) $$, '60 znakov (aj s diakritikou) prejde');

-- A vidí aktívny status B v Okolí aj v detaile, ale nie čas vypršania.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.set_my_status('free_place', null, 2) $$, 'predvoľba na 2 h');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select status_preset from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000b'),
  'free_place', 'Okolie vracia aktívny status');
select is((select status_preset from public.get_profile('00000000-0000-0000-0000-00000000000b')),
  'free_place', 'detail profilu vracia aktívny status');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
     unnest(p.proargnames, p.proargmodes) as a(name, mode)
    where n.nspname = 'public' and p.proname not like 'admin\_%'
      and a.mode in ('o', 't', 'b') and a.name ~* 'status_expires'),
  0, 'žiadna verejná (ne-admin) RPC nevracia čas vypršania statusu');

-- Vypršaný status sa nevracia.
reset role;
update public.profiles set status_expires_at = now() - interval '1 second'
  where id = '00000000-0000-0000-0000-00000000000b';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select status_preset from public.discover_nearby() where id = '00000000-0000-0000-0000-00000000000b'),
  null, 'vypršaný status Okolie nevracia');
select is((select status_preset from public.get_profile('00000000-0000-0000-0000-00000000000b')),
  null, 'vypršaný status detail nevracia');

-- Zrušenie.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select lives_ok($$ select public.set_my_status('chat', null, 2) $$, 'nový status');
select lives_ok($$ select public.clear_my_status() $$, 'zrušenie statusu');
select is((select status_expires_at from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  null, 'po zrušení nie je status');

-- Zabanovaný si status nenastaví.
reset role;
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000b', 'test');
set local role authenticated;
select throws_ok($$ select public.set_my_status('chat', null, 2) $$, '42501', null,
  'zabanovaný si status nenastaví');

select * from finish();
rollback;
