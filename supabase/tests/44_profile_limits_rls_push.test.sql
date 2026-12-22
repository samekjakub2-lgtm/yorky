-- Limit na otváranie profilov, RLS s (select auth.uid()), indexy na cudzích kľúčoch,
-- uvoľnenie push endpointu predchádzajúceho účtu.
begin;
select plan(34);

insert into auth.users (id) select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid
  from generate_series(1, 9) i;
-- 1 = starší účet, 2 = nový účet, 3 = cieľ, 4 = bez profilu, 5 = starší, blokuje ho 3.
insert into public.profiles (id, display_name, birth_date, created_at)
  select ('00000000-0000-0000-0000-0000000000' || lpad(to_hex(i), 2, '0'))::uuid, 'U' || i, '1990-01-01',
         case when i = 2 then now() else now() - interval '10 days' end
    from generate_series(1, 5) i where i <> 4;
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005');

create function pg_temp.open_profile(n integer) returns bigint language sql as $$
  select count(*) from generate_series(1, n) i,
    lateral (select id from public.get_profile(
      case when i > 0 then '00000000-0000-0000-0000-000000000003'::uuid end)) p
$$;
create function pg_temp.open_albums(n integer) returns bigint language sql as $$
  select count(*) from generate_series(1, n) i
    left join lateral (select album_id from public.get_profile_albums(
      case when i > 0 then '00000000-0000-0000-0000-000000000003'::uuid end)) p on true
$$;

-- ---- Limity: bežný účet -----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);
select is(pg_temp.open_profile(30), 30::bigint, 'bežný účet otvorí 30 profilov za minútu');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '31. profil za minútu nie');
select is((select count(*)::int from public.get_profile('00000000-0000-0000-0000-000000000001')), 1,
  'vlastný profil sa nepočíta a otvorí sa aj po vyčerpaní limitu');
select is(pg_temp.open_albums(30), 30::bigint, 'albumy majú vlastné počítadlo (30 za minútu)');
select throws_ok($$ select * from public.get_profile_albums('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '31. načítanie albumov za minútu nie');
select lives_ok($$ select * from public.get_profile_albums('00000000-0000-0000-0000-000000000001') $$,
  'vlastné albumy sa nepočítajú');
reset role;

-- Minútové okno uplynulo, hodinové je takmer plné.
update private.rate_limits set window_start = now() - interval '2 minutes' where action = 'profile_open_minute';
update private.rate_limits set hits = 299 where action = 'profile_open_hour';
set local role authenticated;
select is(pg_temp.open_profile(1), 1::bigint, '300. profil za hodinu ide');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '301. profil za hodinu nie');
reset role;
update private.rate_limits set window_start = now() - interval '2 hours' where action = 'profile_open_hour';
update private.rate_limits set hits = 999 where action = 'profile_open_day';
set local role authenticated;
select is(pg_temp.open_profile(1), 1::bigint, '1000. profil za deň ide');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '1001. profil za deň nie');

-- ---- Limity: nový účet ------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002"}', true);
select is(pg_temp.open_profile(15), 15::bigint, 'nový účet otvorí 15 profilov za minútu');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '16. profil nového účtu za minútu nie');
reset role;
delete from private.rate_limits where action = 'profile_open_minute';
update private.rate_limits set hits = 60
 where action = 'profile_open_hour' and user_id = '00000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '61. profil nového účtu za hodinu nie');
reset role;
delete from private.rate_limits where action = 'profile_open_hour';
update private.rate_limits set hits = 200
 where action = 'profile_open_day' and user_id = '00000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '201. profil nového účtu za deň nie');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004"}', true);
select is(pg_temp.open_profile(15), 15::bigint, 'účet bez profilu má limit nového účtu');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, '16. profil účtu bez profilu nie');

-- Pokusy o zablokovaný profil sa tiež počítajú.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005"}', true);
select is(pg_temp.open_profile(30), 0::bigint, 'zablokovaný profil ostáva neviditeľný');
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  'P0429', null, 'aj pokusy o zablokovaný profil míňajú limit');
select throws_ok($$ select private.check_profile_open_limit('x') $$, '42501', null,
  'pomocnú funkciu klient nevolá');
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select * from public.get_profile('00000000-0000-0000-0000-000000000003') $$,
  '42501', null, 'bez relácie zlyhá');
reset role;
select ok(not has_function_privilege('anon', 'public.get_profile(uuid)', 'execute'),
  'neprihlásený profil neotvorí');

-- ---- Vek účtu ---------------------------------------------------------------
insert into public.user_consents (user_id, kind, version)
  select '00000000-0000-0000-0000-000000000006', k, '2026-12-09' from unnest(array['age_18', 'sensitive_data']) k;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000006"}', true);
insert into public.profiles (id, display_name, birth_date, created_at)
  values ('00000000-0000-0000-0000-000000000006', 'U6', '1990-01-01', now() - interval '1 year');
select is((select created_at from public.profiles), now(), 'dátum vzniku profilu si klient nevymyslí');
reset role;

-- ---- RLS a indexy -----------------------------------------------------------
select is_empty($$
  select schemaname || '.' || tablename || ': ' || policyname from pg_policies
   where schemaname in ('public', 'storage', 'realtime')
     and regexp_replace(coalesce(qual, '') || ' ' || coalesce(with_check, ''),
           'select\s+auth\.(uid|jwt|role)\(\)', '', 'gi') ~ 'auth\.(uid|jwt|role)\(\)'
$$, 'každá politika volá auth.uid() cez (select …)');
select is_empty($$
  select c.conrelid::regclass || '.' || c.conname from pg_constraint c
   where c.contype = 'f' and c.connamespace = 'public'::regnamespace
     and not exists (
       select 1 from pg_index i
        where i.indrelid = c.conrelid
          -- Čiastočný index „… is not null“ na cudzí kľúč stačí.
          and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) ~ '^\(\w+ IS NOT NULL\)$')
          and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
     )
$$, 'každý cudzí kľúč v schéme public má index');

-- ---- Push endpoint ----------------------------------------------------------
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-000000000001', 'https://push.example/shared', 'p', 'a'),
  ('00000000-0000-0000-0000-000000000001', 'https://push.example/own', 'p', 'a'),
  ('00000000-0000-0000-0000-000000000003', 'https://push.example/other', 'p', 'a');
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values ('00000000-0000-0000-0000-000000000002', 'https://push.example/shared', 'p', 'a') $$,
  '23505', null, 'jeden endpoint nemôže patriť dvom účtom');
select ok(not has_function_privilege('anon', 'public.release_push_endpoint(text)', 'execute'),
  'neprihlásený endpoint neuvoľní');
set local role authenticated;
select set_config('request.jwt.claims', '{}', true);
select throws_ok($$ select public.release_push_endpoint('https://push.example/shared') $$,
  '42501', null, 'bez relácie zlyhá');
-- 4 nemá profil (práve sa registruje na zdieľanom telefóne).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004"}', true);
select lives_ok($$ select public.release_push_endpoint('https://push.example/shared') $$,
  'účet bez profilu uvoľní endpoint zariadenia');
reset role;
select results_eq($$ select endpoint from public.push_subscriptions order by endpoint $$,
  $$ values ('https://push.example/other'), ('https://push.example/own') $$,
  'zmizne iba odber s týmto endpointom');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);
select lives_ok($$ select public.release_push_endpoint('https://push.example/own') $$,
  'uvoľnenie vlastného endpointu nič nepokazí');
select is((select count(*)::int from public.push_subscriptions), 1, 'vlastný odber ostane');
select lives_ok($$ select public.save_push_subscription('https://push.example/other', 'p1', 'a1') $$,
  'uloženie prevezme endpoint iného účtu');
reset role;
select results_eq($$ select user_id::text, p256dh from public.push_subscriptions
    where endpoint = 'https://push.example/other' $$,
  $$ values ('00000000-0000-0000-0000-000000000001', 'p1') $$, 'endpoint má jediného majiteľa');
select is((select count(*)::int from public.push_subscriptions
            where user_id = '00000000-0000-0000-0000-000000000003'), 0, 'predchádzajúci majiteľ odber stratil');

select * from finish();
rollback;
