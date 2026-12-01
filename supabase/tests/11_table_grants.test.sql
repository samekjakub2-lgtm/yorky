-- Supabase Cloud nedáva novým tabuľkám žiadne práva – migrácie ich musia udeliť explicitne.
-- Tento test stráži, že klienti majú práva, ktoré appka potrebuje, a nič navyše.
begin;
select plan(14);

-- anon nesmie nič na žiadnej tabuľke v public.
select is(
  (select array_agg(c.relname::text order by 1)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'select')
        or has_table_privilege('anon', c.oid, 'insert')
        or has_table_privilege('anon', c.oid, 'update')
        or has_table_privilege('anon', c.oid, 'delete'))),
  null,
  'anon nemá práva na žiadnu tabuľku v public'
);

-- Každá tabuľka v public (okrem stripe_customers, reports a verification_requests so stĺpcovými právami) je pre
-- authenticated čitateľná (riadky stráži RLS).
select is(
  (select array_agg(c.relname::text order by 1)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and c.relname not in ('stripe_customers', 'reports', 'verification_requests')
      and not has_table_privilege('authenticated', c.oid, 'select')),
  null,
  'authenticated má SELECT na tabuľky v public (okrem stripe_customers)'
);

select ok(not has_table_privilege('authenticated', 'public.stripe_customers', 'select'),
  'stripe_customers je pre klientov nedostupná');
select ok(has_table_privilege('service_role', 'public.stripe_customers', 'insert'),
  'service_role (webhook) zapisuje do stripe_customers');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'update'),
  'profiles: žiadny tabuľkový UPDATE pre authenticated');
select ok(has_column_privilege('authenticated', 'public.profiles', 'bio', 'update'),
  'profiles: UPDATE povolených stĺpcov');
select ok(has_column_privilege('authenticated', 'public.profiles', 'looking_for', 'update'),
  'profiles: UPDATE atribútov (role, orientation, looking_for, hide_online)');
select ok(not has_column_privilege('authenticated', 'public.profiles', 'last_active_at', 'update'),
  'profiles: last_active_at mení iba server (touch_activity)');
select ok(not has_table_privilege('authenticated', 'public.entitlements', 'insert'),
  'entitlements: klient nezapisuje');
select ok(not has_table_privilege('authenticated', 'public.matches', 'insert'),
  'matches: klient nezapisuje');

-- reports: nahlasujúci číta iba bezpečné stĺpce, nevidí poznámku moderátora ani kto riešil.
select ok(has_column_privilege('authenticated', 'public.reports', 'status', 'select'),
  'reports: nahlasujúci vidí stav svojho nahlásenia');
select ok(not has_column_privilege('authenticated', 'public.reports', 'admin_note', 'select')
      and not has_column_privilege('authenticated', 'public.reports', 'resolved_by', 'select'),
  'reports: admin_note a resolved_by klient nečíta');
select ok(not has_column_privilege('authenticated', 'public.reports', 'status', 'insert')
      and not has_column_privilege('authenticated', 'public.reports', 'admin_note', 'insert'),
  'reports: klient nevloží stav ani poznámku');
select ok(not has_table_privilege('authenticated', 'public.reports', 'update')
      and not has_table_privilege('authenticated', 'public.reports', 'delete'),
  'reports: klient nemení ani nemaže');

select * from finish();
rollback;
