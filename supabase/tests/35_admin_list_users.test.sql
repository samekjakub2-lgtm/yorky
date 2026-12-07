-- Admin: zoznam používateľov – najnovšie hore, stránkovanie, filtre, maskovaný e-mail,
-- audit každej strany, bežný používateľ ani moderátor bez 2. faktora nič nevidí.
begin;
select plan(13);

insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-0000000000e0', 'mod@example.com', now() - interval '10 days'),
  ('00000000-0000-0000-0000-0000000000e1', 'prvy@example.com', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000e2', 'druhy@example.com', now() - interval '2 days'),
  ('00000000-0000-0000-0000-0000000000e3', 'bezprofilu@example.com', now() - interval '1 day');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-0000000000e0', 'Mod', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000e1', 'Prvý', '1995-01-01'),
  ('00000000-0000-0000-0000-0000000000e2', 'Druhý', '1995-01-01');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000e0', 'moderator');
insert into private.user_bans (user_id, reason) values
  ('00000000-0000-0000-0000-0000000000e2', 'spam');
insert into private.premium_grants (user_id, expires_at, note) values
  ('00000000-0000-0000-0000-0000000000e1', now() + interval '30 days', 'test');

set local role authenticated;

-- Bežný používateľ
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","aal":"aal2"}', true);
select throws_ok($$ select * from public.admin_list_users() $$, '42501', null,
  'bežný používateľ nevidí zoznam');

-- Moderátor bez 2. faktora
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e0","aal":"aal1"}', true);
select throws_ok($$ select * from public.admin_list_users() $$, '42501', null,
  'bez 2. faktora zoznam nie je');

-- Moderátor s aal2
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e0","aal":"aal2"}', true);
select ok((select count(*) from public.admin_list_users()) >= 4, 'zoznam obsahuje všetky účty');
select is((select array_agg(id order by ord) from (
    select id, row_number() over () as ord from public.admin_list_users('all', 3)) q),
  array['00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e2',
        '00000000-0000-0000-0000-0000000000e1']::uuid[],
  'najnovšie účty hore, limit funguje');
select is((select id from public.admin_list_users('all', 1, 1)),
  '00000000-0000-0000-0000-0000000000e2'::uuid, 'offset posunie stranu');
select is((select array_agg(id) from public.admin_list_users('banned')),
  array['00000000-0000-0000-0000-0000000000e2']::uuid[], 'filter zabanovaní');
select is((select array_agg(id) from public.admin_list_users('premium')),
  array['00000000-0000-0000-0000-0000000000e1']::uuid[], 'filter prémium');
select ok((select bool_and(not has_profile) and bool_or(id = '00000000-0000-0000-0000-0000000000e3')
             from public.admin_list_users('no_profile')), 'filter bez profilu');
select is((select count(*)::int from public.admin_list_users('verified')
            where id between '00000000-0000-0000-0000-0000000000e0' and '00000000-0000-0000-0000-0000000000e3'),
  0, 'filter overení (nikto z testovacích)');
select is((select email_masked from public.admin_list_users('all', 100)
            where id = '00000000-0000-0000-0000-0000000000e1'), 'p•••@e•••.com',
  'e-mail je maskovaný');
select throws_ok($$ select * from public.admin_list_users('hocico') $$, '22023', null,
  'neznámy filter zlyhá');
select is((select action from public.admin_list_audit(1)), 'user_list', 'zobrazenie zoznamu je v audite');
select is((select metadata->>'filter' from public.admin_list_audit(1)), 'all',
  'audit obsahuje iba filter, nie dáta');

select * from finish();
rollback;
