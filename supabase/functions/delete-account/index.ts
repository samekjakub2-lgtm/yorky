// Úplné zmazanie vlastného účtu (tlačidlo v Profile). Samotné mazanie: _shared/delete-user.ts.
//
// Secrets: STRIPE_SECRET_KEY (voliteľné – bez neho sa krok Stripe preskočí).
import { createClient } from 'npm:@supabase/supabase-js@2';

import { deleteUserCompletely } from '../_shared/delete-user.ts';
import { createAdminClient, json } from '../_shared/supabase-admin.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  // Overenie volajúceho cez jeho JWT.
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  );
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);

  const result = await deleteUserCompletely(createAdminClient(), userData.user.id);
  return result.ok ? json({ ok: true }) : json({ error: result.error }, result.status);
});
