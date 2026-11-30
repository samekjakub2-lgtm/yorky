-- Admin RBAC: role iba v private.admin_users, každá admin_* RPC odmietne bežného
-- používateľa, moderátor nemá admin-only akcie, bez 2. faktora (aal2) nič, audit append-only.
begin;
select plan(28);

-- a = admin, m = moderátor, u = bežný používateľ, t = cieľ
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 'moderator@example.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'user@example.com'),
  ('00000000-0000-0000-0000-0000000000a4', 'target@example.com');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-0000000000a1', 'Admin', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a2', 'Moderátor', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a3', 'User', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000a4', 'Target', '1990-01-01');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-0000000000a2', 'moderator');

-- Zavolá každú public.admin_* funkciu s null argumentmi a vráti tie, ktoré NEodmietli
-- volajúceho chybou 42501 (beží s právami volajúceho).
create function pg_temp.admin_fns_not_refusing() returns text[] language plpgsql as $$
declare
  f record;
  failures text[] := '{}';
begin
  for f in
    select p.oid::regproc::text as name,
           coalesce((select string_agg('null::' || format_type(t, null), ', ' order by o)
                       from unnest(p.proargtypes) with ordinality as x(t, o)), '') as args
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'admin\_%'
  loop
    begin
      execute format('select * from %s(%s)', f.name, f.args);
      failures := failures || f.name;
    exception
      when insufficient_privilege then null;
      when others then failures := failures || (f.name || ':' || sqlstate);
    end;
  end loop;
  return failures;
end;
$$;
grant execute on function pg_temp.admin_fns_not_refusing() to authenticated;

-- Tabuľky: klienti nemajú žiadne práva.
select is(
  (select array_agg(t order by t) from unnest(array[
     'private.admin_users', 'private.admin_audit_logs', 'private.user_bans',
     'private.banned_email_hashes', 'private.premium_grants']) as t
    where has_table_privilege('authenticated', t, 'select')
       or has_table_privilege('authenticated', t, 'insert')
       or has_table_privilege('authenticated', t, 'update')
       or has_table_privilege('authenticated', t, 'delete')
       or has_table_privilege('anon', t, 'select')
       or has_table_privilege('anon', t, 'insert')),
  null, 'admin tabuľky nemajú žiadne práva pre authenticated ani anon');

select is(
  (select array_agg(p.proname::text order by 1)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'admin\_%'
      and has_function_privilege('anon', p.oid, 'execute')),
  null, 'anon nemôže volať žiadnu admin_* funkciu');

select ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'admin\_%') >= 14,
  'admin RPC existujú (strážny test má čo kontrolovať)');

-- Bežný používateľ (aj s aal2) ---------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a3","aal":"aal2"}', true);

select throws_ok($$ select * from private.admin_users $$, '42501', null,
  'bežný používateľ nečíta admin_users');
select throws_ok($$ insert into private.admin_users (user_id, role)
  values ('00000000-0000-0000-0000-0000000000a3', 'admin') $$, '42501', null,
  'bežný používateľ sa nevie spraviť adminom');
select throws_ok($$ select * from private.admin_audit_logs $$, '42501', null,
  'bežný používateľ nečíta audit log');
select throws_ok($$ select * from private.banned_email_hashes $$, '42501', null,
  'bežný používateľ nečíta hashe e-mailov');
select is(public.is_admin(), false, 'is_admin() = false pre bežného používateľa');
select is((select count(*)::int from public.my_staff_role()), 0, 'my_staff_role() je prázdne');
select is(pg_temp.admin_fns_not_refusing(), '{}'::text[],
  'každá admin_* funkcia odmietne bežného používateľa (42501)');

-- Admin bez 2. faktora --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal1"}', true);
select is(public.is_admin(), true, 'is_admin() = true pre admina');
select is((select mfa_verified from public.my_staff_role()), false, 'bez aal2 mfa_verified = false');
select is(pg_temp.admin_fns_not_refusing(), '{}'::text[],
  'admin bez 2. faktora neprejde žiadnou admin_* funkciou');

-- Moderátor s aal2 -------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2"}', true);
select is((select role from public.my_staff_role()), 'moderator', 'my_staff_role() = moderator');
select lives_ok($$ select * from public.admin_dashboard_stats() $$, 'moderátor vidí prehľad');
select throws_ok($$ select public.admin_grant_premium('00000000-0000-0000-0000-0000000000a4',
  now() + interval '30 days', 'test podpory') $$, '42501', null, 'moderátor neudelí prémium');
select throws_ok($$ select public.admin_begin_wipe('00000000-0000-0000-0000-0000000000a4', 'nelegálny obsah') $$,
  '42501', null, 'moderátor nespustí zmazanie dát');
select throws_ok($$ select public.admin_unban_user('00000000-0000-0000-0000-0000000000a4', 'omyl') $$,
  '42501', null, 'moderátor neodbanuje');
select throws_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-0000000000a1', 'pokus') $$,
  '42501', null, 'moderátor nezabanuje admina');
select throws_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-0000000000a4', 'x') $$,
  '22023', null, 'bez dôvodu (min. 3 znaky) sa akcia nevykoná');

-- Admin s aal2 + audit ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","aal":"aal2"}', true);
select lives_ok($$ select public.admin_grant_premium('00000000-0000-0000-0000-0000000000a4',
  now() + interval '30 days', 'test podpory') $$, 'admin udelí prémium');
select is((select action from public.admin_list_audit(1)), 'premium_grant',
  'akcia sa zapíše do audit logu');
select is((select admin_name from public.admin_list_audit(1)), 'Admin', 'audit vie, kto akciu spravil');
select is((select is_premium from public.admin_search_users('00000000-0000-0000-0000-0000000000a4')), true,
  'ručné prémium sa prejaví v has_premium');
select is((select email from public.admin_get_user('00000000-0000-0000-0000-0000000000a4')),
  'target@example.com', 'admin vidí celý e-mail');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2"}', true);
select ok((select email is null and email_masked = 't•••@e•••.com'
             from public.admin_get_user('00000000-0000-0000-0000-0000000000a4')),
  'moderátor vidí iba maskovaný e-mail');

-- Audit log je append-only aj pre vlastníka databázy ---------------------------------
reset role;
select throws_ok($$ update private.admin_audit_logs set reason = 'prepis' $$, '42501', null,
  'audit log sa nedá upraviť');
select throws_ok($$ delete from private.admin_audit_logs $$, '42501', null,
  'audit log sa nedá zmazať');

select * from finish();
rollback;
