-- =============================================================================
-- Yorky – explicitné práva na tabuľky v public
--
-- Supabase Cloud projekt má vypnuté „auto expose new tables“, takže tabuľky
-- z predošlých migrácií nedostali pre roly authenticated / service_role ŽIADNE
-- práva (PostgREST vracal 403 „permission denied“). Predošlé migrácie sa
-- spoliehali na predvolené granty, ktoré lokálny Supabase dáva.
--
-- Tu udeľujeme práva explicitne a znova uplatňujeme všetky obmedzenia
-- z predošlých migrácií. Riadky naďalej stráži RLS. anon nedostáva nič.
-- Každá ďalšia nová tabuľka musí mať vlastné GRANT-y v migrácii, kde vzniká.
-- =============================================================================

grant select, insert, update, delete on
  public.profiles,
  public.profile_photos,
  public.blocks,
  public.reports,
  public.conversations,
  public.messages,
  public.entitlements,
  public.likes,
  public.matches,
  public.subscriptions,
  public.push_subscriptions,
  public.stripe_customers
to authenticated, service_role;

-- profiles: zmena iba povolených stĺpcov (20261125000001_init)
revoke update on public.profiles from authenticated;
grant update (display_name, birth_date, bio, height_cm, locale, hide_distance, is_incognito)
  on public.profiles to authenticated;

-- profile_photos: zmena iba poradia (20261125000001_init)
revoke update on public.profile_photos from authenticated;
grant update (position) on public.profile_photos to authenticated;

-- messages: príjemca mení iba read_at (20261125000001_init)
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

-- entitlements: iba čítanie (20261125000001_init)
revoke insert, update, delete on public.entitlements from authenticated;

-- likes / matches: zápis iba cez RPC a triggery (20261125000002_likes_matches)
revoke insert, update on public.likes from authenticated;
revoke insert, update, delete on public.matches from authenticated;

-- subscriptions: iba čítanie (20261126000001_subscriptions)
revoke insert, update, delete on public.subscriptions from authenticated;

-- push_subscriptions: bez update (20261126000002_web_push_stripe)
revoke update on public.push_subscriptions from authenticated;

-- stripe_customers: nikto z klientov (20261126000002_web_push_stripe)
revoke all on public.stripe_customers from authenticated;
