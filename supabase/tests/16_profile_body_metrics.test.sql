-- Hmotnosť a dĺžka penisu v profile: rozsahy (CHECK), vymazanie, granty a get_profile.
begin;
select plan(19);

-- A (prihlásený), B (vyplnené údaje), C (zablokoval A), D (inkognito)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000d', true);
insert into public.profiles (id, display_name, birth_date, weight_kg, penis_length_cm, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', current_date - interval '30 years', null, null, false),
  ('00000000-0000-0000-0000-00000000000b', 'B', current_date - interval '30 years', 75, 18, false),
  ('00000000-0000-0000-0000-00000000000c', 'C', current_date - interval '30 years', 80, 16, false),
  ('00000000-0000-0000-0000-00000000000d', 'D', current_date - interval '30 years', 70, 15, true);
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a');

-- Granty: nové stĺpce smie vlastník meniť (stĺpcový grant), tabuľkový UPDATE stále nie je.
select ok(has_column_privilege('authenticated', 'public.profiles', 'weight_kg', 'update'),
  'profiles: UPDATE weight_kg');
select ok(has_column_privilege('authenticated', 'public.profiles', 'penis_length_cm', 'update'),
  'profiles: UPDATE penis_length_cm');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Hraničné hodnoty
select lives_ok($$ update public.profiles set weight_kg = 40, penis_length_cm = 5
                   where id = '00000000-0000-0000-0000-00000000000a' $$,
  'dolné hranice 40 kg a 5 cm sú povolené');
select lives_ok($$ update public.profiles set weight_kg = 200, penis_length_cm = 30
                   where id = '00000000-0000-0000-0000-00000000000a' $$,
  'horné hranice 200 kg a 30 cm sú povolené');
select throws_ok($$ update public.profiles set weight_kg = 39
                    where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'hmotnosť 39 kg je zamietnutá');
select throws_ok($$ update public.profiles set weight_kg = 201
                    where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'hmotnosť 201 kg je zamietnutá');
select throws_ok($$ update public.profiles set penis_length_cm = 4
                    where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'dĺžka 4 cm je zamietnutá');
select throws_ok($$ update public.profiles set penis_length_cm = 31
                    where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'dĺžka 31 cm je zamietnutá');

-- Vymazanie (späť na null)
select lives_ok($$ update public.profiles set weight_kg = null, penis_length_cm = null
                   where id = '00000000-0000-0000-0000-00000000000a' $$,
  'A vymaže oba údaje');
select is((select weight_kg::text || '/' || penis_length_cm::text from public.profiles
            where id = '00000000-0000-0000-0000-00000000000a'),
  null, 'po vymazaní sú oba údaje null');

-- Cudzí profil nezmení (RLS update iba vlastný riadok)
update public.profiles set weight_kg = 100, penis_length_cm = 25
 where id = '00000000-0000-0000-0000-00000000000b';
reset role;
select is((select weight_kg::int || '/' || penis_length_cm::int from public.profiles
            where id = '00000000-0000-0000-0000-00000000000b'),
  '75/18', 'A nemôže zmeniť údaje cudzieho profilu');

-- A nečíta cudzí riadok profiles priamo
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select count(*)::int from public.profiles
            where id = '00000000-0000-0000-0000-00000000000b'),
  0, 'cudzí profil (s údajmi) nie je čitateľný priamym SELECT-om');

-- get_profile
select is((select weight_kg::int || '/' || penis_length_cm::int
             from public.get_profile('00000000-0000-0000-0000-00000000000b')),
  '75/18', 'get_profile vracia hmotnosť a dĺžku');
select is((select weight_kg from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  null::smallint, 'nevyplnená hmotnosť je v get_profile null');
select is((select penis_length_cm from public.get_profile('00000000-0000-0000-0000-00000000000a')),
  null::smallint, 'nevyplnená dĺžka je v get_profile null');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-00000000000c')),
  0, 'blokovaný profil (aj jeho údaje) get_profile nevráti');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-00000000000d')),
  0, 'inkognito profil get_profile nevráti');

-- discover_nearby (mriežka Okolie) tieto údaje nevracia
reset role;
select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'discover_nearby'
      and exists (
        select 1 from unnest(p.proargnames, p.proargmodes) as a(name, mode)
         where a.mode in ('o', 't', 'b') and a.name in ('weight_kg', 'penis_length_cm')
      )),
  0, 'discover_nearby nevracia hmotnosť ani dĺžku');
select ok(not has_function_privilege('anon', 'public.get_profile(uuid)', 'execute'),
  'anon nemôže volať get_profile');

select * from finish();
rollback;
