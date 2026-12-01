-- =============================================================================
-- Yorky – profilová fotka a odkaz na profil v chate
--
-- list_conversations vracia navyše hlavnú fotku druhej strany (primary_photo_path) a či je
-- jej profil viditeľný (profile_visible). Inkognito profil: fotka null a odkaz sa nezobrazí –
-- rovnako ako get_profile a Storage politika private.can_view_photos_of. Blokovanie/ban
-- ostáva cez private.is_blocked_with; žiadna poloha.
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [x] žiadna nová tabuľka
--   [x] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [x] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [x] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [x] pgTAP test v supabase/tests/24_chat_partner_photo.test.sql
--   [x] spätne kompatibilné – iba nové stĺpce na konci výsledku
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

-- Zmena návratového typu → drop + create (v jednej transakcii, bez výpadku).
drop function public.list_conversations(uuid);

create function public.list_conversations(p_conversation_id uuid default null)
returns table (
  conversation_id uuid,
  user_id uuid,
  display_name text,
  last_message_body text,
  last_message_is_photo boolean,
  last_message_from_me boolean,
  last_message_at timestamptz,
  unread_count integer,
  primary_photo_path text,
  profile_visible boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  return query
  select
    c.id,
    p.id,
    p.display_name,
    left(last_msg.body, 120),
    coalesce(last_msg.photo_path is not null, false),
    last_msg.sender_id = uid,
    c.last_message_at,
    (select count(*)::integer from public.messages m
      where m.conversation_id = c.id and m.sender_id <> uid and m.read_at is null),
    -- Inkognito: žiadna fotka (Storage by ju aj tak nevydal) a žiadny odkaz na profil.
    case when p.is_incognito then null else (
      select ph.storage_path from public.profile_photos ph
       where ph.user_id = p.id order by ph.position limit 1
    ) end,
    not p.is_incognito
  from public.conversations c
  join public.profiles p on p.id = case when c.user_a = uid then c.user_b else c.user_a end
  left join lateral (
    select m.body, m.photo_path, m.sender_id from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc, m.id desc
    limit 1
  ) last_msg on true
  where uid in (c.user_a, c.user_b)
    and not private.is_blocked_with(p.id)
    and (p_conversation_id is null or c.id = p_conversation_id)
  order by c.last_message_at desc nulls last, c.created_at desc
  limit 200;
end;
$$;
revoke all on function public.list_conversations(uuid) from public, anon;
grant execute on function public.list_conversations(uuid) to authenticated;
