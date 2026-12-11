-- Karty bez povolenej polohy: get_swipe_deck vráti profily bez obmedzenia vzdialenosti,
-- radené podľa aktivity a bez pásma vzdialenosti; bloky, bany a inkognito platia ďalej.
-- S uloženou polohou ostáva limit 100 km a ľudia bez polohy sa nezobrazia.
begin;
select plan(6);

-- A = ja bez polohy. B (Praha, aktívny teraz), C (bez polohy, pred dňom), G (Bratislava,
-- pred 2 dňami), D (zablokoval A), E (inkognito), F (zabanovaný), H (Bratislava, má polohu).
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d'),
  ('00000000-0000-0000-0000-00000000000e'), ('00000000-0000-0000-0000-00000000000f'),
  ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.entitlements (user_id, is_premium) values ('00000000-0000-0000-0000-00000000000e', true);
insert into public.profiles (id, display_name, birth_date, is_incognito) values
  ('00000000-0000-0000-0000-00000000000a', 'A', '1990-01-01', false),
  ('00000000-0000-0000-0000-00000000000b', 'B', '1991-01-01', false),
  ('00000000-0000-0000-0000-00000000000c', 'C', '1992-01-01', false),
  ('00000000-0000-0000-0000-00000000000d', 'D', '1993-01-01', false),
  ('00000000-0000-0000-0000-00000000000e', 'E', '1994-01-01', true),
  ('00000000-0000-0000-0000-00000000000f', 'F', '1995-01-01', false),
  ('00000000-0000-0000-0000-000000000001', 'G', '1996-01-01', false),
  ('00000000-0000-0000-0000-000000000002', 'H', '1997-01-01', false);
update public.profiles set last_active_at = now() - interval '3 days'
 where id <> '00000000-0000-0000-0000-00000000000b';
update public.profiles set last_active_at = now() - interval '1 day'
 where id = '00000000-0000-0000-0000-00000000000c';
update public.profiles set last_active_at = now() - interval '2 days'
 where id = '00000000-0000-0000-0000-000000000001';
insert into private.user_locations (user_id, location) values
  ('00000000-0000-0000-0000-00000000000b', private.snap_to_grid(50.0755, 14.4378)),
  ('00000000-0000-0000-0000-000000000001', private.snap_to_grid(48.1486, 17.1077)),
  ('00000000-0000-0000-0000-000000000002', private.snap_to_grid(48.1486, 17.1077));
insert into public.blocks (blocker_id, blocked_id) values
  ('00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000a');
insert into private.user_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000f', 'test ban');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);

select set_eq(
  $$ select id from public.get_swipe_deck() $$,
  $$ values ('00000000-0000-0000-0000-00000000000b'::uuid), ('00000000-0000-0000-0000-00000000000c'),
            ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002') $$,
  'bez polohy: karty bez obmedzenia vzdialenosti, bez blokov, inkognita a banov');
select ok((select bool_and(distance_bucket_km is null) from public.get_swipe_deck()),
  'bez polohy sa nevracia žiadne pásmo vzdialenosti');
select is((select id from public.get_swipe_deck() limit 1), '00000000-0000-0000-0000-00000000000b'::uuid,
  'bez polohy radené podľa aktivity');
select is((select count(*)::int from public.get_swipe_deck(p_limit => 2)), 2, 'limit dávky platí');

-- H má polohu: iba do 100 km a iba ľudia s polohou (nie A ani C, nie B v Prahe).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002"}', true);
select set_eq($$ select id from public.get_swipe_deck() $$,
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$,
  's polohou: do 100 km a bez ľudí bez polohy');
select is((select distance_bucket_km from public.get_swipe_deck()
            where id = '00000000-0000-0000-0000-000000000001'), 0::smallint,
  's polohou: pásmo vzdialenosti ako doteraz');

select * from finish();
rollback;
