-- =============================================================================
-- Yorky – oprava claim_push_outbox pri volaní cez PostgREST
--
-- Supabase pre požiadavky cez API načítava rozšírenie pg-safeupdate, ktoré odmietne
-- DELETE bez WHERE (chyba 21000). Edge Function send-push preto nevedela vyzdvihnúť
-- frontu. Funkcia je inak rovnaká; práva sa pri create or replace zachovajú.
-- =============================================================================

create or replace function public.claim_push_outbox()
returns table (subscription_id uuid, endpoint text, p256dh text, auth text, type text)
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
  select s.id, s.endpoint, s.p256dh, s.auth, claimed.type
    from claimed
    join public.push_subscriptions s on s.user_id = claimed.recipient_id;
end;
$$;
