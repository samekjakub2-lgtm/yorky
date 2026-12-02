-- Profilové atribúty, online stav (touch_activity) a serverové filtre v Okolí.
begin;
select plan(32);

-- A (prihlásený), B (25 r., bottom, chat+casual, s fotkou, online),
-- C (45 r., top, relationship, aktívny pred 20 min), D (30 r., bez roly, online, ale skrytý stav),
-- E (inkognito, prémium, online), F (25 r., bottom, online, zablokovaný A)
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e'), ('00000000-0000-0000-0000-00000000000f');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000e', true);
insert into public.profiles (id, display_name, birth_date, role, orientation, looking_for, hide_online, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', current_date - interval '36 years', null, null, '{}', false, false),
  ('00000000-0000-0000-0000-00000000000b', 'B', current_date - interval '25 years', 'bottom', 'gay', '{chat,casual}', false, false),
  ('00000000-0000-0000-0000-00000000000c', 'C', current_date - interval '45 years', 'top', 'bi', '{relationship}', false, false),
  ('00000000-0000-0000-0000-00000000000d', 'D', current_date - interval '30 years', null, null, '{}', true, false),
  ('00000000-0000-0000-0000-00000000000e', 'E', current_date - interval '25 years', 'bottom', null, '{chat}', false, true),
  ('00000000-0000-0000-0000-00000000000f', 'F', current_date - interval '25 years', 'bottom', null, '{chat}', false, false);
update public.profiles set last_active_at = case id
    when '00000000-0000-0000-0000-00000000000b' then now() - interval '2 minutes'
    when '00000000-0000-0000-0000-00000000000c' then now() - interval '20 minutes'
    when '00000000-0000-0000-0000-00000000000d' then now() - interval '1 minute'
    else now()
  end;
insert into private.user_locations (user_id, location)
select id, private.snap_to_grid(48.1513, 17.1077)
  from public.profiles where id <> '00000000-0000-0000-0000-00000000000a';
insert into public.profile_photos (user_id, storage_path) values
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/1.jpg');
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000f');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

-- Atribúty: vlastník ich mení, DB odmietne neplatné hodnoty, cudzí profil nezmení.
select lives_ok(
  $$ update public.profiles set role = 'versatile', orientation = 'gay',
       looking_for = '{chat,friends}', hide_online = true
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  'A si nastaví rolu, orientáciu, čo hľadá a skrytie online stavu');
select throws_ok($$ update public.profiles set role = 'xyz' $$,
  '23514', null, 'neplatná rola je zamietnutá');
select throws_ok($$ update public.profiles set orientation = 'straight' $$,
  '23514', null, 'neplatná orientácia je zamietnutá');
select throws_ok($$ update public.profiles set looking_for = '{chat,money}' $$,
  '23514', null, 'neplatná hodnota v looking_for je zamietnutá');
select throws_ok($$ update public.profiles set role = 'side' $$,
  '23514', null, 'odstránená rola side je zamietnutá');
select throws_ok($$ update public.profiles set looking_for = '{right_now}' $$,
  '23514', null, 'odstránená hodnota right_now je zamietnutá');
select lives_ok(
  $$ update public.profiles set role = 'fake_gay',
       looking_for = '{relationship,casual,chat,friends,fling,rimming,facesitting,gloryhole}'
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  'nové hodnoty: rola fake_gay a všetkých 8 možností čo hľadám');
update public.profiles set role = 'versatile', looking_for = '{chat,friends}'
 where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set role = 'top' where id = '00000000-0000-0000-0000-00000000000b';
select throws_ok($$ update public.profiles set last_active_at = now() $$,
  '42501', null, 'last_active_at klient priamo nemení');
reset role;
select is((select role from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  'bottom', 'A nemôže zmeniť rolu cudzieho profilu');

-- touch_activity: zápis najviac raz za 4 minúty.
update public.profiles set last_active_at = now() - interval '2 minutes'
 where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select lives_ok($$ select public.touch_activity() $$, 'A zavolá touch_activity');
reset role;
select is((select last_active_at from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  now() - interval '2 minutes', 'aktivita pred 2 min sa neprepíše (throttling)');
update public.profiles set last_active_at = now() - interval '6 minutes'
 where id = '00000000-0000-0000-0000-00000000000a';
set local role authenticated;
select public.touch_activity();
reset role;
select is((select last_active_at from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  now(), 'aktivita pred 6 min sa aktualizuje');
select ok(not has_function_privilege('anon', 'public.touch_activity()', 'execute'),
  'anon nemôže volať touch_activity');
select ok(not has_function_privilege('authenticated', 'private.is_online(timestamptz, boolean, boolean)', 'execute'),
  'klient nemôže volať private.is_online');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select public.update_my_location(48.1486, 17.1077);

-- Okolie bez filtrov
select is((select array_agg(display_name order by display_name) from public.discover_nearby()),
  array['B', 'C', 'D'], 'bez filtrov: B, C, D (nie inkognito E ani zablokovaný F)');
select is((select array_agg(display_name || ':' || is_online order by display_name) from public.discover_nearby()),
  array['B:true', 'C:false', 'D:false'],
  'is_online: B áno, C (20 min) nie, D so skrytým stavom nie');
select is((select role || '/' || orientation || '/' || array_to_string(looking_for, ',')
             from public.discover_nearby() where display_name = 'B'),
  'bottom/gay/chat,casual', 'discover vracia atribúty');

-- Filtre
select is((select array_agg(display_name order by display_name) from public.discover_nearby(p_age_min => 18, p_age_max => 30)),
  array['B', 'D'], 'vek 18–30');
select is((select array_agg(display_name order by display_name) from public.discover_nearby(p_roles => '{bottom}')),
  array['B'], 'rola bottom (profil bez roly vypadne)');
select is((select array_agg(display_name order by display_name) from public.discover_nearby(p_looking_for => '{relationship,friends}')),
  array['C'], 'čo hľadá: prekryv s aspoň jednou hodnotou');
select is((select array_agg(display_name order by display_name) from public.discover_nearby(p_with_photo => true)),
  array['B'], 'len s fotkou');
select is((select array_agg(display_name order by display_name) from public.discover_nearby(p_online_only => true)),
  array['B'], 'len online (nie skrytý D, inkognito E ani zablokovaný F)');
select is((select array_agg(display_name order by display_name)
             from public.discover_nearby(p_age_min => 40, p_roles => '{top,versatile}')),
  array['C'], 'kombinácia filtrov: vek 40+ a rola top/versatile');
select is((select distance_bucket_km from public.discover_nearby(p_roles => '{bottom}')),
  0::smallint, 'filtre nemenia pásmo vzdialenosti');

-- Neplatné parametre filtra
select throws_ok($$ select * from public.discover_nearby(p_age_min => 17) $$,
  '22023', null, 'vek pod 18 je neplatný filter');
select throws_ok($$ select * from public.discover_nearby(p_age_min => 40, p_age_max => 30) $$,
  '22023', null, 'vek od > do je neplatný filter');
select throws_ok($$ select * from public.discover_nearby(p_roles => '{xyz}') $$,
  '22023', null, 'neznáma rola je neplatný filter');
select throws_ok($$ select * from public.discover_nearby(p_roles => '{side}') $$,
  '22023', null, 'odstránená rola side je neplatný filter');
select throws_ok($$ select * from public.discover_nearby(p_looking_for => '{right_now}') $$,
  '22023', null, 'odstránené right_now je neplatný filter');
select is((select count(*)::int
             from public.discover_nearby(p_roles => '{married,scat}', p_looking_for => '{gloryhole}')),
  0, 'nové hodnoty sú platné filtre');

-- Detail profilu
select is((select role || '/' || is_online || '/' || array_to_string(looking_for, ',')
             from public.get_profile('00000000-0000-0000-0000-00000000000b')),
  'bottom/true/chat,casual', 'get_profile vracia atribúty a online stav');

-- Žiadna verejná funkcia nevracia čas aktivity, iba is_online.
reset role;
select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and exists (
        select 1 from unnest(p.proargnames, p.proargmodes) as a(name, mode)
         where a.mode in ('o', 't', 'b') and a.name ~* 'last_active'
      )),
  0, 'verejné funkcie nevracajú last_active_at');

select * from finish();
rollback;
