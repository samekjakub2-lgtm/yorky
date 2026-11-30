-- =============================================================================
-- Yorky – právne súhlasy (audit trail) a rate limit exportu dát (GDPR)
--
-- 1. public.user_consents: append-only história súhlasov (VOP, zásady, vek 18+,
--    výslovný súhlas podľa čl. 9 GDPR). Žiadne IP adresy ani user-agent –
--    minimalizácia dát. Zmazaním účtu zmizne kaskádou.
-- 2. RPC accept_legal_consents: jediná cesta zápisu; oba povinné súhlasy musia byť
--    udelené, inak chyba. Verzie dokumentov posiela server (src/config/legal.ts).
-- 3. Poistka: klient nevytvorí profil bez súhlasu s vekom 18+ a čl. 9.
-- 4. RPC begin_data_export: rate limit exportu dát (1× za 24 hodín).
--
-- Spätne kompatibilné: existujúce profily sa nemenia; aplikácia si chýbajúce
-- súhlasy vyžiada obrazovkou /suhlas. Stará verzia appky (bez checkboxov) by počas
-- nasadenia nevedela vytvoriť nový profil – okno je iba pár minút.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. user_consents
-- -----------------------------------------------------------------------------

create table public.user_consents (
  id bigint generated always as identity primary key,
  -- auth.users, nie profiles: súhlas vzniká skôr ako profil.
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('terms', 'privacy', 'sensitive_data', 'age_18')),
  version text not null check (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  created_at timestamptz not null default now()
);
alter table public.user_consents enable row level security;
create index user_consents_user_idx on public.user_consents (user_id, kind, created_at desc);

comment on table public.user_consents is
  'Append-only audit trail právnych súhlasov. Zápis iba cez RPC accept_legal_consents.';
comment on column public.user_consents.kind is
  'terms = VOP, privacy = zásady ochrany súkromia, sensitive_data = výslovný súhlas čl. 9 GDPR, age_18 = potvrdenie veku.';

-- Používateľ číta iba vlastné súhlasy.
create policy user_consents_select_own on public.user_consents
  for select to authenticated
  using (user_id = (select auth.uid()));
-- INSERT: žiadna politika – klient zapisuje iba cez RPC accept_legal_consents (definer).
-- UPDATE / DELETE: žiadna politika – história sa nemení; maže ju iba kaskáda pri zmazaní účtu.

grant select on public.user_consents to authenticated;
grant select, insert, delete on public.user_consents to service_role;

-- -----------------------------------------------------------------------------
-- 2. RPC accept_legal_consents
-- -----------------------------------------------------------------------------

create or replace function public.accept_legal_consents(
  p_terms_version text,
  p_privacy_version text,
  p_age_18 boolean,
  p_sensitive_data boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_age_18 is not true or p_sensitive_data is not true then
    raise exception 'both consents are required' using errcode = '22023';
  end if;
  if p_terms_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or p_privacy_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid document version' using errcode = '22023';
  end if;

  perform private.check_rate_limit('accept_consents', 10, interval '1 hour');

  insert into public.user_consents (user_id, kind, version) values
    (uid, 'age_18', p_terms_version),
    (uid, 'terms', p_terms_version),
    (uid, 'privacy', p_privacy_version),
    (uid, 'sensitive_data', p_privacy_version);
end;
$$;
revoke all on function public.accept_legal_consents(text, text, boolean, boolean)
  from public, anon;
grant execute on function public.accept_legal_consents(text, text, boolean, boolean)
  to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Profil iba so súhlasmi
-- -----------------------------------------------------------------------------

-- Platí pre klientov (auth.uid() je nastavené); service_role a migrácie neobmedzuje.
-- Profil za iného používateľa zamietne RLS (with check), preto ho tu nekontrolujeme.
-- Invoker: vlastné súhlasy používateľ vidí cez RLS.
create or replace function private.require_profile_consents()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id = auth.uid() and not (
    exists (select 1 from public.user_consents c
             where c.user_id = new.id and c.kind = 'age_18')
    and exists (select 1 from public.user_consents c
                 where c.user_id = new.id and c.kind = 'sensitive_data')
  ) then
    raise exception 'legal consents required' using errcode = 'P0403';
  end if;
  return new;
end;
$$;
revoke all on function private.require_profile_consents() from public, anon;
grant execute on function private.require_profile_consents() to authenticated;

-- Názov je abecedne za profiles_adult – neplnoletý dostane najprv chybu veku.
create trigger profiles_require_consents before insert on public.profiles
  for each row execute function private.require_profile_consents();

-- -----------------------------------------------------------------------------
-- 4. Rate limit exportu dát
-- -----------------------------------------------------------------------------

create or replace function public.begin_data_export()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform private.check_rate_limit('data_export', 1, interval '24 hours');
end;
$$;
revoke all on function public.begin_data_export() from public, anon;
grant execute on function public.begin_data_export() to authenticated;
