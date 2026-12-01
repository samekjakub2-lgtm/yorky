-- =============================================================================
-- Yorky – ručne zvolený jazyk (prepínač SK | CZ)
--
-- profiles.preferred_language: jazyk, ktorý si používateľ zvolil ručne (null = automaticky
-- podľa prehliadača). Prepínač ho zapíše a pri prihlásení na inom zariadení sa načíta.
-- Existujúci profiles.locale ostáva: jazyk pri registrácii, fallback pre upozornenia.
--
-- claim_push_outbox vracia aj jazyk príjemcu – send-push ho pošle v šifrovanom payloade
-- { type, lang } a service worker podľa neho zloží text (CLAUDE.md, pravidlo 6).
-- Stĺpec nevracia žiadna RPC o iných používateľoch.
-- =============================================================================

alter table public.profiles
  add column preferred_language text
    check (preferred_language in ('sk', 'cs'));

comment on column public.profiles.preferred_language is
  'Ručne zvolený jazyk aplikácie (sk/cs); null = podľa prehliadača.';

-- Tabuľkový UPDATE grant pre authenticated neexistuje (20261130000001) – iba stĺpcový.
grant update (preferred_language) on public.profiles to authenticated;

-- Zmena návratového typu → drop + create; práva treba nastaviť znova.
drop function public.claim_push_outbox();

create function public.claim_push_outbox()
returns table (
  subscription_id uuid,
  endpoint text,
  p256dh text,
  auth text,
  type text,
  lang text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Iba server (service_role nemá auth.uid()); prihlásený klient nikdy.
  if auth.uid() is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  return query
  with claimed as (
    delete from private.push_outbox o
    where o.recipient_id is not null -- PostgREST má zapnuté pg-safeupdate: DELETE bez WHERE skončí chybou 21000
    returning o.recipient_id, o.type
  )
  select s.id, s.endpoint, s.p256dh, s.auth, claimed.type,
         coalesce(p.preferred_language, p.locale, 'sk')
    from claimed
    join public.push_subscriptions s on s.user_id = claimed.recipient_id
    left join public.profiles p on p.id = claimed.recipient_id;
end;
$$;

revoke all on function public.claim_push_outbox() from public, anon, authenticated;
grant execute on function public.claim_push_outbox() to service_role;
