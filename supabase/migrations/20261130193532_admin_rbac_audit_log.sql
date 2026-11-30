-- =============================================================================
-- Yorky – roly admin/moderátor a append-only audit log
--
-- Prístup do admin panelu NEstojí na stĺpci, ktorý si používateľ upravuje sám:
-- role sú v private.admin_users (schéma private nie je vystavená cez API, klienti
-- nemajú na tabuľku žiadne práva). Správa rolí iba cez SQL / service_role.
-- Každá admin RPC začína private.require_staff(...) – overí rolu aj 2. faktor (aal2)
-- – a zapisuje do private.admin_audit_logs, ktorý sa nedá upraviť ani zmazať.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] nová tabuľka: enable row level security; politiky zámerne žiadne (viď nižšie)
--   [x] väzba na auth.users cez on delete cascade (admin_users); audit log bez FK, aby prežil zmazanie
--   [x] blokovanie: netýka sa
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/17_admin_rbac.test.sql
--   [x] spätne kompatibilné: iba nové objekty
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- service_role (Edge Functions, SQL správa) potrebuje schému private vidieť.
grant usage on schema private to service_role;

-- -----------------------------------------------------------------------------
-- 1. Roly
-- -----------------------------------------------------------------------------

create table private.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'moderator')),
  created_at timestamptz not null default now()
);
alter table private.admin_users enable row level security;
-- Politiky zámerne žiadne: authenticated/anon nemajú na tabuľku ani GRANT, takže nečítajú
-- ani nezapisujú. Pridanie/odobratie roly = SQL v Supabase (rola postgres) alebo service_role.
revoke all on private.admin_users from public, anon, authenticated;
grant select, insert, update, delete on private.admin_users to service_role;

comment on table private.admin_users is
  'Admini a moderátori panelu /admin. Správa iba cez SQL / service_role, klienti nemajú prístup.';

-- Rola konkrétneho používateľa (iba pre ostatné security definer funkcie).
create or replace function private.staff_role(uid uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.role from private.admin_users a where a.user_id = uid;
$$;
revoke all on function private.staff_role(uuid) from public, anon, authenticated;

-- Či je session overená druhým faktorom (Supabase MFA → claim aal = aal2).
create or replace function private.is_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;
revoke all on function private.is_aal2() from public, anon, authenticated;

-- Je VOLAJÚCI admin alebo moderátor? Bez parametra – nedá sa ním zisťovať rola iných.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and private.staff_role(auth.uid()) is not null;
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Rola volajúceho a či má session overenú 2. faktorom – pre layout admin panelu.
-- Bežnému používateľovi vráti prázdny výsledok.
create or replace function public.my_staff_role()
returns table (role text, mfa_verified boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.role, private.is_aal2()
    from private.admin_users a
   where a.user_id = auth.uid();
$$;
revoke all on function public.my_staff_role() from public, anon;
grant execute on function public.my_staff_role() to authenticated;

-- Strážca každej admin RPC: rola (moderator < admin) + aal2. Inak chyba 42501.
create or replace function private.require_staff(p_min_role text default 'moderator')
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r text := private.staff_role(auth.uid());
begin
  if auth.uid() is null
     or r is null
     or not private.is_aal2()
     or (p_min_role = 'admin' and r <> 'admin')
  then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return r;
end;
$$;
revoke all on function private.require_staff(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Audit log (append-only)
-- -----------------------------------------------------------------------------

create table private.admin_audit_logs (
  id bigint generated always as identity primary key,
  -- Bez cudzích kľúčov: záznam musí prežiť zmazanie účtu admina aj cieľa.
  admin_id uuid,
  action text not null check (action ~ '^[a-z_]{3,40}$'),
  target_user_id uuid,
  report_id uuid,
  reason text check (char_length(reason) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table private.admin_audit_logs enable row level security;
-- Politiky zámerne žiadne: klienti nemajú GRANT; zápis iba cez private.audit()
-- (volajú ho admin RPC), čítanie cez public.admin_list_audit().
revoke all on private.admin_audit_logs from public, anon, authenticated;
grant select on private.admin_audit_logs to service_role;
create index admin_audit_logs_created_idx on private.admin_audit_logs (created_at desc);
create index admin_audit_logs_target_idx on private.admin_audit_logs (target_user_id);

comment on table private.admin_audit_logs is
  'Append-only záznam každej moderačnej akcie. Uchováva sa 3 roky (private.purge_expired_moderation_data).';

-- UPDATE/DELETE/TRUNCATE zakázané každému – výnimka iba pre mazanie záznamov
-- starších ako 3 roky cez private.purge_expired_moderation_data().
create or replace function private.protect_audit_log()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     and current_setting('yorky.audit_purge', true) = 'on'
     and old.created_at < now() - interval '3 years'
  then
    return old;
  end if;
  raise exception 'admin_audit_logs is append-only' using errcode = '42501';
end;
$$;
revoke all on function private.protect_audit_log() from public, anon, authenticated;

create trigger admin_audit_logs_append_only
  before update or delete on private.admin_audit_logs
  for each row execute function private.protect_audit_log();
create trigger admin_audit_logs_no_truncate
  before truncate on private.admin_audit_logs
  for each statement execute function private.protect_audit_log();

-- Zápis do auditu za volajúceho admina (volajú ho iba admin RPC po require_staff).
create or replace function private.audit(
  p_action text,
  p_target_user_id uuid default null,
  p_report_id uuid default null,
  p_reason text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.admin_audit_logs (admin_id, action, target_user_id, report_id, reason, metadata)
  values (auth.uid(), p_action, p_target_user_id, p_report_id, p_reason, coalesce(p_metadata, '{}'::jsonb));
$$;
revoke all on function private.audit(text, uuid, uuid, text, jsonb) from public, anon, authenticated;
