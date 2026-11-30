-- Moderácia nahlásení: poradie fronty, zmena stavu s povinnou poznámkou, nahlasujúci
-- nevidí poznámku moderátora, zmazanie fotky, anonymizovaný záznam pred zmazaním účtu.
begin;
select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d0', 'mod@example.com'),
  ('00000000-0000-0000-0000-0000000000d9', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000d1', 'r@example.com'),
  ('00000000-0000-0000-0000-0000000000d2', 'x@example.com'),
  ('00000000-0000-0000-0000-0000000000d3', 'y@example.com');
insert into public.profiles (id, display_name, birth_date) values
  ('00000000-0000-0000-0000-0000000000d0', 'Mod', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000d1', 'Reporter', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000d2', 'Xaver', '1990-01-01'),
  ('00000000-0000-0000-0000-0000000000d3', 'Y', '2000-01-01');
insert into private.admin_users (user_id, role) values
  ('00000000-0000-0000-0000-0000000000d0', 'moderator'),
  ('00000000-0000-0000-0000-0000000000d9', 'admin');
insert into public.reports (id, reporter_id, reported_id, reason, details, created_at) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1',
   '00000000-0000-0000-0000-0000000000d2', 'spam', 'reklama', now() - interval '3 days'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1',
   '00000000-0000-0000-0000-0000000000d2', 'harassment', null, now() - interval '2 days'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000d1',
   '00000000-0000-0000-0000-0000000000d3', 'underage', 'vyzerá na 15', now() - interval '1 hour');
insert into public.profile_photos (id, user_id, storage_path) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2',
   '00000000-0000-0000-0000-0000000000d2/1.jpg');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d0","aal":"aal2"}', true);

select is((select array_agg(id order by ord) from (
    select id, row_number() over () as ord from public.admin_list_reports('open')) q),
  array['20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000002']::uuid[],
  'fronta: neplnoletá osoba hore, potom najstaršie');
select is((select reported_total_reports from public.admin_list_reports('open')
            where id = '20000000-0000-0000-0000-000000000001'), 2::bigint,
  'fronta ukazuje počet všetkých nahlásení na osobu');
select is((select open_reports from public.admin_dashboard_stats()), 3::bigint, 'prehľad: 3 otvorené');
select is((select open_underage_reports from public.admin_dashboard_stats()), 1::bigint,
  'prehľad: 1 neplnoletá osoba');

select is((select status::text from public.admin_get_report('20000000-0000-0000-0000-000000000001')),
  'in_review', 'otvorenie detailu prepne na „rieši sa“');
select throws_ok($$ select public.admin_set_report_status('20000000-0000-0000-0000-000000000001', 'dismissed') $$,
  '22023', null, 'zamietnutie bez poznámky zlyhá');
select lives_ok($$ select public.admin_set_report_status('20000000-0000-0000-0000-000000000001',
  'dismissed', 'nie je to spam') $$, 'moderátor zamietne nahlásenie');
select is((select action from public.admin_list_audit(1)), 'report_dismissed', 'zamietnutie je v audite');

select is(public.admin_delete_photo('30000000-0000-0000-0000-000000000001', 'nahota na profilovke',
  '20000000-0000-0000-0000-000000000002'), '00000000-0000-0000-0000-0000000000d2/1.jpg',
  'zmazanie fotky vráti cestu pre Storage');
select is((select photo_count from public.admin_get_user('00000000-0000-0000-0000-0000000000d2')), 0::bigint,
  'fotka je zmazaná, účet ostáva');
select is((select is_banned from public.admin_get_user('00000000-0000-0000-0000-0000000000d2')), false,
  'zmazanie fotky nezabanuje účet');
select is((select count(*)::int from public.admin_search_users('xa')), 1, 'hľadanie podľa začiatku mena');
select is((select count(*)::int from public.admin_search_users('x+tag@example.com')), 1,
  'hľadanie podľa e-mailu (normalizovaného)');

-- Admin: anonymizovaný záznam pred zmazaním účtu (Edge Function potom zmaže dáta).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d9","aal":"aal2"}', true);
select public.admin_begin_wipe('00000000-0000-0000-0000-0000000000d3', 'neplnoletá osoba',
  '20000000-0000-0000-0000-000000000003');
select ok((select metadata ? 'report_reasons' and not (metadata::text ilike '%vyzerá%')
             and not (metadata::text ilike '%y@example%')
             from public.admin_list_audit(1)),
  'záznam o zmazaní má iba kategórie a počty, nie texty ani e-mail');
select is((select is_banned from public.admin_get_user('00000000-0000-0000-0000-0000000000d3')), true,
  'pred zmazaním je účet zabanovaný');

-- Nahlasujúci vidí stav, ale nie poznámku moderátora.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
select is((select status::text from public.reports where id = '20000000-0000-0000-0000-000000000001'),
  'dismissed', 'nahlasujúci vidí stav svojho nahlásenia');
select throws_ok($$ select admin_note from public.reports $$, '42501', null,
  'nahlasujúci nevidí poznámku moderátora');

select * from finish();
rollback;
