-- Upozornenie na ručné prémium: admin pošle správu pre používateľa, používateľ vidí iba
-- svoje prémium (dátum, správa, neprečítané upozornenie), nikdy interný dôvod;
-- udelenie zaradí neutrálny push { type: "premium" }.
begin;
select plan(17);

-- a = admin, u = používateľ s ručným prémiom, o = iný používateľ, s = Stripe
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'user@example.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'other@example.com'),
  ('00000000-0000-0000-0000-0000000000a4', 'stripe@example.com');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-0000000000a1', 'Admin', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a2', 'User', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a3', 'Other', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a4', 'Stripe', '1990-01-01');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('00000000-0000-0000-0000-0000000000a2', 'https://push.example/u', 'k', 'a');
insert into public.entitlements (user_id, is_premium, expires_at) values
  ('00000000-0000-0000-0000-0000000000a4', true, now() + interval '20 days');

set local role authenticated;

-- Admin udelí prémium so správou --------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal2"}', true);
select throws_ok($$ select public.admin_grant_premium('00000000-0000-0000-0000-0000000000a2',
  now() + interval '30 days', 'interný dôvod #123', repeat('x', 301)) $$,
  '22023', null, 'správa nad 300 znakov sa odmietne');
select lives_ok($$ select public.admin_grant_premium('00000000-0000-0000-0000-0000000000a2',
  now() + interval '30 days', 'interný dôvod #123', '  Ďakujeme za testovanie!  ') $$,
  'admin udelí prémium so správou');
select is((select metadata ->> 'user_message' from public.admin_list_audit(1)),
  'Ďakujeme za testovanie!', 'správa sa zapíše do auditu');
select lives_ok($$ select public.admin_grant_premium('00000000-0000-0000-0000-0000000000a3',
  now() + interval '10 days', 'bez správy') $$,
  'staré volanie s tromi parametrami funguje (spätná kompatibilita)');

-- Používateľ vidí svoje prémium -----------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2"}', true);
select is((select source from public.my_premium_details()), 'manual', 'zdroj = ručné prémium');
select ok((select expires_at between now() + interval '29 days' and now() + interval '31 days'
             from public.my_premium_details()), 'vidí dátum konca');
select is((select admin_message from public.my_premium_details()), 'Ďakujeme za testovanie!',
  'vidí správu od admina (orezanú)');
select is((select notice_unseen from public.my_premium_details()), true, 'upozornenie je neprečítané');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'my_premium_details'
      and (pg_get_function_result(p.oid) ilike '%note%' or pg_get_function_result(p.oid) ilike '%granted_by%')),
  0, 'RPC nevracia interný dôvod ani kto prémium udelil');
select lives_ok($$ select public.mark_premium_notice_seen() $$, 'zavrie upozornenie');
select is((select notice_unseen from public.my_premium_details()), false, 'upozornenie sa už neukáže');

-- Iný používateľ bez správy ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3"}', true);
select is((select admin_message from public.my_premium_details()), null, 'bez správy je admin_message null');
select is((select notice_unseen from public.my_premium_details()), true,
  'zavretie iného používateľa sa ho netýka');

-- Stripe ----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4"}', true);
select is((select source from public.my_premium_details()), 'stripe', 'Stripe prémium má zdroj stripe');

reset role;
select is(
  (select notice_seen_at from private.premium_grants where user_id = '00000000-0000-0000-0000-0000000000a3'),
  null, 'cudzie upozornenie ostalo neprečítané');
select is(
  (select array_agg(type) from private.push_outbox where recipient_id = '00000000-0000-0000-0000-0000000000a2'),
  array['premium'], 'udelenie zaradí push { type: premium } (iba s odberom)');

-- Anon ------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.my_premium_details()', 'execute'),
  'anon nevolá my_premium_details');

select * from finish();
rollback;
