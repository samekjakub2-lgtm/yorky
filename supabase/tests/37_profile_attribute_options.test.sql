-- Katalóg volieb „O mne v skratke“: čítanie iba aktívnych volieb, zápis iba admin RPC (rola admin
-- + aal2, audit), trigger na profiles pustí iba aktívne voľby (skrytú už uloženú nezhodí),
-- filtre Okolia overujú voľby proti katalógu, mazanie vyčistí profily.
begin;
select plan(34);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f0', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000f1', 'mod@example.com'),
  ('00000000-0000-0000-0000-0000000000f2', 'user@example.com');
insert into public.profiles (id, display_name, birth_date, role, looking_for) values
  ('00000000-0000-0000-0000-0000000000f0', 'Admin', '1990-01-01', null, '{}'),
  ('00000000-0000-0000-0000-0000000000f1', 'Mod', '1990-01-01', null, '{}'),
  ('00000000-0000-0000-0000-0000000000f2', 'User', '1990-01-01', 'top', '{chat,friends}');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000f0', 'admin'),
  ('00000000-0000-0000-0000-0000000000f1', 'moderator');

-- Štruktúra a práva
select is((select count(*)::int from public.profile_attribute_options), 17, 'katalóg má dnešných 17 volieb');
select ok((select relrowsecurity from pg_class where oid = 'public.profile_attribute_options'::regclass),
  'RLS je zapnuté');
select ok(not has_table_privilege('authenticated', 'public.profile_attribute_options', 'insert')
      and not has_table_privilege('authenticated', 'public.profile_attribute_options', 'update')
      and not has_table_privilege('authenticated', 'public.profile_attribute_options', 'delete'),
  'klienti do katalógu priamo nezapisujú');
select ok(not has_table_privilege('anon', 'public.profile_attribute_options', 'select'),
  'anon katalóg nečíta');
select is(private.profile_option_key_base('Ženáč'), 'zenac', 'kľúč bez diakritiky');
select is(private.profile_option_key_base('  Ľúbostný  vzťah!! '), 'lubostny_vztah', 'kľúč z viacerých slov');
select is(private.profile_option_key_base('🔥'), 'volba', 'kľúč z názvu bez písmen');

set local role authenticated;

-- Bežný používateľ: číta, nezapisuje, admin RPC odmietnu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","aal":"aal2"}', true);
select is((select count(*)::int from public.profile_attribute_options where attribute = 'looking_for'), 8,
  'používateľ vidí aktívne voľby');
select throws_ok($$ select public.admin_save_profile_option('role', null, 'Nové', 'Nové') $$, '42501', null,
  'bežný používateľ nepridá voľbu');
select throws_ok($$ update public.profile_attribute_options set label_sk = 'X' $$, '42501', null,
  'priamy UPDATE je zakázaný');

-- Moderátor nemá admin akciu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","aal":"aal2"}', true);
select throws_ok($$ select public.admin_save_profile_option('role', null, 'Nové', 'Nové') $$, '42501', null,
  'moderátor nepridá voľbu');

-- Admin bez 2. faktora
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f0","aal":"aal1"}', true);
select throws_ok($$ select * from public.admin_list_profile_options() $$, '42501', null,
  'bez 2. faktora nič');

-- Admin s aal2
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f0","aal":"aal2"}', true);
select is(public.admin_save_profile_option('looking_for', null, ' Ľúbostný   vzťah ', 'Láska'),
  'lubostny_vztah', 'admin pridá voľbu, kľúč zo SK názvu, medzery normalizované');
select is((select label_sk || '/' || sort_order from public.profile_attribute_options
            where key = 'lubostny_vztah'), 'Ľúbostný vzťah/9', 'nová voľba je na konci');
select is(public.admin_save_profile_option('looking_for', null, 'Lubostny vztah', 'Láska 2'),
  'lubostny_vztah_2', 'rovnaký kľúč dostane príponu');
select throws_ok($$ select public.admin_save_profile_option('looking_for', null, 'pokec', 'Nový') $$,
  '23505', null, 'duplicitný názov v skupine je zamietnutý');
select throws_ok($$ select public.admin_save_profile_option('looking_for', null, '', 'X') $$,
  '22023', null, 'prázdny názov je zamietnutý');
select throws_ok($$ select public.admin_save_profile_option('looking_for', null, repeat('a', 25), 'X') $$,
  '22023', null, 'príliš dlhý názov je zamietnutý');
select is(public.admin_save_profile_option('role', 'top', 'Aktívny', 'Aktivní'), 'top', 'premenovanie');
select is((select label_sk || '/' || label_cs from public.profile_attribute_options
            where attribute = 'role' and key = 'top'), 'Aktívny/Aktivní', 'premenovanie zmení iba texty');

select public.admin_move_profile_option('role', 'bottom', 'up');
select is((select array_agg(key order by sort_order, key) from public.profile_attribute_options
            where attribute = 'role' and key in ('top', 'bottom')),
  array['bottom', 'top'], 'posun hore vymení poradie so susedom');

select is((select profile_count from public.admin_list_profile_options()
            where attribute = 'looking_for' and key = 'chat'), 1, 'admin vidí počet profilov s voľbou');

select public.admin_set_profile_option_active('looking_for', 'chat', false);

-- Používateľ a skrytá voľba
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","aal":"aal2"}', true);
select is((select count(*)::int from public.profile_attribute_options where key = 'chat'), 0,
  'skrytú voľbu používateľ nevidí');
select lives_ok($$ update public.profiles set bio = 'ahoj' where id = auth.uid() $$,
  'skrytá voľba v profile nezhodí uloženie iných polí');
select lives_ok($$ update public.profiles set looking_for = '{chat,lubostny_vztah}' where id = auth.uid() $$,
  'skrytú voľbu, ktorú už má, si môže ponechať');
select lives_ok($$ update public.profiles set looking_for = '{casual}' where id = auth.uid() $$,
  'odobratie skrytej voľby prejde');
select throws_ok($$ update public.profiles set looking_for = '{casual,chat}' where id = auth.uid() $$,
  '23514', null, 'skrytú voľbu si nikto nepridá znova');
select throws_ok($$ update public.profiles set role = 'nieco' where id = auth.uid() $$,
  '23514', null, 'neznáma pozícia je zamietnutá');
select lives_ok($$ select * from public.discover_nearby(p_looking_for => '{lubostny_vztah}') $$,
  'filter prijme novú voľbu');
select throws_ok($$ select * from public.discover_nearby(p_looking_for => '{chat}') $$,
  '22023', null, 'filter odmietne skrytú voľbu');

-- Admin zmaže voľbu natrvalo
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f0","aal":"aal2"}', true);
select is(public.admin_delete_profile_option('role', 'top'), 1, 'mazanie vráti počet dotknutých profilov');

reset role;
select is((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'), null,
  'zmazaná voľba zmizla z profilu');
select is((select metadata->>'affected_profiles' from private.admin_audit_logs
            where action = 'profile_option_delete'), '1', 'mazanie je v audit logu s počtom');

select ok(exists (select 1 from private.admin_audit_logs where action = 'profile_option_hide'),
  'skrytie je v audit logu');

select * from finish();
rollback;
