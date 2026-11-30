-- Zakázané e-maily: po bane sa ten istý e-mail (aj v obmenách) nedá znova zaregistrovať;
-- uložený je iba HMAC, nie čitateľný e-mail. Odbanovanie hash zmaže.
begin;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c0', 'admin@example.com'),
  ('00000000-0000-0000-0000-0000000000c1', 'Jozko.Mrkvicka+yorky@gmail.com'),
  ('00000000-0000-0000-0000-0000000000c2', 'iny@example.com');
insert into private.admin_users (user_id, role) values ('00000000-0000-0000-0000-0000000000c0', 'admin');

select is(private.normalize_email('  Jozko.Mrkvicka+yorky@GoogleMail.com '), 'jozkomrkvicka@gmail.com',
  'normalizácia: malé písmená, bez +tag, Gmail bez bodiek');
select is(private.normalize_email('Jan.Novak+x@Seznam.cz'), 'jan.novak@seznam.cz',
  'normalizácia: bodky mimo Gmailu ostávajú');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0","aal":"aal2"}', true);
select public.admin_ban_user('00000000-0000-0000-0000-0000000000c1', 'falošný profil');
reset role;

select is((select count(*)::int from private.banned_email_hashes), 1, 'uložený je jeden hash');
select is((select count(*)::int from private.banned_email_hashes
            where encode(email_hash, 'escape') ilike '%mrkvicka%'
               or email_hash = extensions.digest('jozkomrkvicka@gmail.com', 'sha256')), 0,
  'hash nie je čitateľný e-mail ani čisté SHA-256 (je s tajným kľúčom)');

-- Supabase Auth vkladá používateľov do auth.users – trigger to zastaví.
select throws_ok($$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000101', 'jozko.mrkvicka+yorky@gmail.com') $$,
  '42501', null, 'registrácia s rovnakým e-mailom zlyhá');
select throws_ok($$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000102', 'JOZKOMRKVICKA@gmail.com') $$,
  '42501', null, 'registrácia s obmenou (veľké písmená, bez bodiek) zlyhá');
select throws_ok($$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000103', 'jozko.mrkvicka+iny@googlemail.com') $$,
  '42501', null, 'registrácia s iným +tag a googlemail.com zlyhá');
select lives_ok($$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000104', 'novy@example.com') $$,
  'iný e-mail sa zaregistruje');
select throws_ok($$ update auth.users set email = 'jozkomrkvicka@gmail.com'
  where id = '00000000-0000-0000-0000-0000000000c2' $$,
  '42501', null, 'zmena e-mailu na zakázaný zlyhá');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c0","aal":"aal2"}', true);
select public.admin_unban_user('00000000-0000-0000-0000-0000000000c1', 'odvolanie uznané');
reset role;
select is((select count(*)::int from private.banned_email_hashes), 0, 'odbanovanie zmaže hash');
select lives_ok($$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000105', 'jozko.mrkvicka@gmail.com') $$,
  'po odbanovaní sa e-mail dá znova použiť');

select * from finish();
rollback;
