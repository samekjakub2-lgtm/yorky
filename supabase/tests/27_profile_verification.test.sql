-- Overenie profilu: bucket verification-selfies nečíta žiadny klient, cudzie žiadosti sú
-- nedostupné, is_verified si nikto nenastaví sám, schválenie/zamietnutie/zrušenie pošle
-- selfie na zmazanie, odznak zmizne po zmazaní overených fotiek.
begin;
select plan(61);

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-0000000000a2');
-- A sa pokúsi vložiť profil rovno overený – trigger to vynuluje.
insert into public.profiles (id, display_name, birth_date, is_verified, verified_at) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', true, now()),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1990-01-01', false, null),
  ('00000000-0000-0000-0000-00000000000c', 'Bez fotky', '1990-01-01', false, null),
  ('00000000-0000-0000-0000-0000000000a2', 'Mod', '1990-01-01', false, null);
insert into private.admin_users (user_id, role) values ('00000000-0000-0000-0000-0000000000a2', 'moderator');
insert into storage.objects (bucket_id, name) values
  ('profile-photos', '00000000-0000-0000-0000-00000000000a/p1.jpg'),
  ('profile-photos', '00000000-0000-0000-0000-00000000000a/p2.jpg'),
  ('profile-photos', '00000000-0000-0000-0000-00000000000b/p1.jpg');
insert into public.profile_photos (id, user_id, storage_path, position) values
  ('70000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p1.jpg', 0),
  ('70000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p2.jpg', 1),
  ('70000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b/p1.jpg', 0);
select set_config('storage.allow_delete_query', 'true', true);

select is((select is_verified from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), false,
  'INSERT profilu s is_verified = true sa vynuluje');
select is((select public from storage.buckets where id = 'verification-selfies'), false, 'bucket je súkromný');
select is((select allowed_mime_types from storage.buckets where id = 'verification-selfies'), array['image/jpeg'], 'bucket prijíma iba JPEG');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'is_verified', 'update')
      and not has_column_privilege('authenticated', 'public.profiles', 'verified_at', 'update')
      and not has_column_privilege('authenticated', 'public.profiles', 'verified_photo_ids', 'update'),
  'klient nemení overenie profilu');
select ok(not has_column_privilege('authenticated', 'public.verification_requests', 'reviewed_by', 'select')
      and not has_column_privilege('authenticated', 'public.verification_requests', 'selfie_storage_path', 'select'),
  'klient nečíta, kto rozhodol, ani cestu k selfie');
select ok(not has_table_privilege('authenticated', 'public.verification_requests', 'insert')
      and not has_table_privilege('authenticated', 'public.verification_requests', 'update')
      and not has_table_privilege('authenticated', 'public.verification_requests', 'delete'),
  'klient do verification_requests priamo nezapisuje');
select is((select count(*)::int from pg_policies where tablename = 'objects' and policyname = 'profile_photos_storage_update'), 0,
  'profilovú fotku nemožno prepísať (žiadna UPDATE politika)');

set local role authenticated;

-- Bez fotky ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select throws_ok($$ select public.begin_verification() $$, 'P0420', null, 'bez profilovej fotky sa overiť nedá');

-- A: gesto, upload, odoslanie ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ update public.profiles set is_verified = true where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A si is_verified nenastaví');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a0.jpg') $$,
  '42501', null, 'bez prideleného gesta sa selfie nenahrá');
select ok((select public.begin_verification()) = any (private.verification_gestures()), 'server pridelí gesto zo zoznamu');
select is(public.begin_verification(), (select challenge_gesture from public.my_verification_status()),
  'opakované otvorenie vráti to isté gesto');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000b/80000000-0000-0000-0000-0000000000a1.jpg') $$,
  '42501', null, 'A nenahrá do cudzieho priečinka');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000a/selfie.png') $$,
  '42501', null, 'iný tvar cesty neprejde');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a1.jpg') $$,
  'A nahrá selfie do svojho priečinka');
select is((select count(*)::int from storage.objects where bucket_id = 'verification-selfies'), 0,
  'A nevidí ani vlastnú selfie v Storage');
select throws_ok($$ select public.submit_verification('00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000ff.jpg', '2026-12-01') $$,
  '23514', null, 'nenahraná selfie neprejde');
select throws_ok($$ select public.submit_verification('00000000-0000-0000-0000-00000000000b/p1.jpg', '2026-12-01') $$,
  '22023', null, 'cudzia cesta neprejde');
select lives_ok($$ select public.submit_verification('00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a1.jpg', '2026-12-01') $$,
  'A odošle žiadosť');
select is((select count(*)::int from public.user_consents where kind = 'verification_selfie'), 1, 'súhlas so selfie je zapísaný');
select is((select request_status from public.my_verification_status()), 'pending', 'A vidí: čaká na overenie');
select is((select challenge_gesture from public.my_verification_status()), null, 'gesto sa po odoslaní spotrebuje');
select is((select status from public.verification_requests), 'pending', 'A číta vlastnú žiadosť');
select throws_ok($$ select selfie_storage_path from public.verification_requests $$, '42501', null, 'A nečíta cestu k selfie');
select throws_ok($$ select public.begin_verification() $$, 'P0409', null, 'druhá žiadosť počas čakania nevznikne');
select throws_ok($$ select * from public.admin_list_verifications() $$, '42501', null, 'A nevidí frontu overení');

-- B (cudzí) -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select count(*)::int from public.verification_requests), 0, 'B nevidí cudzie žiadosti');
select is((select count(*)::int from storage.objects where bucket_id = 'verification-selfies'), 0, 'B nevidí cudziu selfie');
select throws_ok($$ insert into public.verification_requests (user_id, gesture_code, selfie_storage_path) values ('00000000-0000-0000-0000-00000000000b', 'wave', '00000000-0000-0000-0000-00000000000b/80000000-0000-0000-0000-0000000000b1.jpg') $$,
  '42501', null, 'B nevloží žiadosť priamo');
select throws_ok($$ update public.verification_requests set status = 'approved' $$, '42501', null, 'B žiadosť nezmení');
select throws_ok($$ delete from public.verification_requests $$, '42501', null, 'B žiadosť nezmaže');
select throws_ok($$ select * from public.admin_get_verification((select id from public.verification_requests limit 1)) $$,
  '42501', null, 'B neotvorí detail žiadosti');
select throws_ok($$ select public.admin_approve_verification(null) $$, '42501', null, 'B neschváli');

-- Moderátor bez 2. faktora ------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal1"}', true);
select throws_ok($$ select public.admin_count_pending_verifications() $$, '42501', null, 'moderátor bez aal2 neprejde');
select is((select count(*)::int from storage.objects where bucket_id = 'verification-selfies'), 0,
  'ani moderátor nečíta bucket svojou reláciou');

-- Moderátor: schválenie --------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2"}', true);
select is(public.admin_count_pending_verifications(), 1::bigint, 'počet čakajúcich');
select is((select count(*)::int from public.admin_list_verifications()), 1, 'fronta má 1 žiadosť');
select is((select selfie_storage_path || '|' || array_length(photo_paths, 1)
             from public.admin_get_verification((select id from public.admin_list_verifications()))),
  '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a1.jpg|2', 'detail má selfie aj 2 profilové fotky');
select is((select action from public.admin_list_audit(1)), 'verification_view', 'otvorenie selfie je v audite');
select is(public.admin_approve_verification((select id from public.admin_list_verifications())),
  '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a1.jpg', 'schválenie vráti cestu na zmazanie');
select is((select action from public.admin_list_audit(1)), 'verification_approve', 'schválenie je v audite');
select is(public.admin_count_pending_verifications(), 0::bigint, 'fronta je prázdna');

reset role;
select is((select count(*)::int from private.storage_purge_queue where bucket = 'verification-selfies'), 1,
  'selfie je vo fronte na zmazanie');
select is((select selfie_storage_path from public.verification_requests where status = 'approved'), null,
  'cesta k selfie je po rozhodnutí vymazaná');
select is((select is_verified from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), true, 'A je overený');
set local role authenticated;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2"}', true);
select throws_ok($$ select public.admin_approve_verification((select id from public.verification_requests limit 1)) $$,
  'P0002', null, 'uzavretú žiadosť nemožno rozhodnúť znova');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b"}', true);
select is((select is_verified from public.get_profile('00000000-0000-0000-0000-00000000000a')), true,
  'get_profile vracia odznak');

-- Odznak a mazanie fotiek ------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select throws_ok($$ select public.begin_verification() $$, 'P0409', null, 'overený nežiada znova');
delete from public.profile_photos where id = '70000000-0000-0000-0000-0000000000a1';
select is((select is_verified from public.my_verification_status()), true, 'po zmazaní jednej overenej fotky ostáva');
reset role;
insert into storage.objects (bucket_id, name) values ('profile-photos', '00000000-0000-0000-0000-00000000000a/p3.jpg');
insert into public.profile_photos (id, user_id, storage_path, position) values
  ('70000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a/p3.jpg', 2);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
delete from public.profile_photos where id = '70000000-0000-0000-0000-0000000000a2';
select is((select is_verified from public.my_verification_status()), false,
  'po zmazaní všetkých overených fotiek odznak zmizne (aj keď ostala nová fotka)');

-- Zamietnutie ---------------------------------------------------------------------------
select public.begin_verification();
insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a2.jpg');
select public.submit_verification('00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a2.jpg', '2026-12-01');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","aal":"aal2"}', true);
select throws_ok($$ select public.admin_reject_verification((select id from public.admin_list_verifications()), 'other') $$,
  '22023', null, '„Iný dôvod“ vyžaduje text');
select throws_ok($$ select public.admin_reject_verification((select id from public.admin_list_verifications()), 'bad_code') $$,
  '22023', null, 'neznámy kód dôvodu neprejde');
select lives_ok($$ select public.admin_reject_verification((select id from public.admin_list_verifications()), 'unclear_gesture') $$,
  'moderátor zamietne');
select is((select action from public.admin_list_audit(1)), 'verification_reject', 'zamietnutie je v audite');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select is((select request_status || ':' || rejection_code from public.my_verification_status()), 'rejected:unclear_gesture',
  'A vidí zamietnutie s dôvodom');

-- Zrušenie ------------------------------------------------------------------------------
select public.begin_verification();
insert into storage.objects (bucket_id, name) values ('verification-selfies', '00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a3.jpg');
select public.submit_verification('00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a3.jpg', '2026-12-01');
select lives_ok($$ select public.cancel_verification() $$, 'A zruší čakajúcu žiadosť');
select throws_ok($$ select public.cancel_verification() $$, 'P0002', null, 'nie je čo zrušiť');
select throws_ok($$ select public.submit_verification('00000000-0000-0000-0000-00000000000a/80000000-0000-0000-0000-0000000000a3.jpg', '2026-12-01') $$,
  'P0408', null, 'bez nového gesta sa odoslať nedá');

reset role;
select is((select count(*)::int from private.storage_purge_queue where bucket = 'verification-selfies'), 3,
  'všetky 3 selfie (schválená, zamietnutá, zrušená) sú vo fronte na zmazanie');

-- Upratovanie: osirelá selfie a príliš dlho čakajúca žiadosť --------------------------
insert into storage.objects (bucket_id, name, created_at) values
  ('verification-selfies', '00000000-0000-0000-0000-00000000000b/80000000-0000-0000-0000-0000000000b9.jpg', now() - interval '2 hours'),
  ('verification-selfies', '00000000-0000-0000-0000-00000000000b/80000000-0000-0000-0000-0000000000b8.jpg', now() - interval '20 days');
insert into public.verification_requests (user_id, gesture_code, selfie_storage_path, created_at) values
  ('00000000-0000-0000-0000-00000000000b', 'wave', '00000000-0000-0000-0000-00000000000b/80000000-0000-0000-0000-0000000000b8.jpg', now() - interval '15 days');
select private.purge_verification_data();
select is((select status from public.verification_requests where user_id = '00000000-0000-0000-0000-00000000000b'), 'expired',
  'žiadosť po 14 dňoch vyprší');
select is((select count(*)::int from private.storage_purge_queue where bucket = 'verification-selfies'), 5,
  'osirelá aj vypršaná selfie idú na zmazanie');

select * from finish();
rollback;
