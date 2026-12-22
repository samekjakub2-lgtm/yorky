-- Testovacia alebo obnovená databáza nesmie volať Edge Functions produkcie. Ich adresa je
-- v migráciách napevno (private.*_function_url()), preto ju tu prepíšeme na neplatnú.
-- Nová funkcia s adresou sa musí volať `private.<nieco>_function_url()`, aby ju tento skript našiel.
do $$
declare
  f record;
  leftover text;
begin
  for f in
    select p.proname
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.proname like '%\_function\_url' and p.pronargs = 0
  loop
    execute format(
      'create or replace function private.%I() returns text language sql immutable '
      'set search_path = '''' as $f$ select ''http://127.0.0.1:9/disabled''::text $f$',
      f.proname);
  end loop;

  select string_agg(n.nspname || '.' || p.proname, ', ') into leftover
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosrc ~ 'https?://[a-z0-9]+\.supabase\.co';
  if leftover is not null then
    raise exception 'Funkcie stále volajú Supabase Cloud: %', leftover;
  end if;
end
$$;
