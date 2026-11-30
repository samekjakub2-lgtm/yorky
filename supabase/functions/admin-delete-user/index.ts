// Admin: zabanovať a okamžite zmazať dáta (napr. neplnoletá osoba, nelegálny obsah).
// Volá ju iba Server Action banAndWipeUser po RPC admin_begin_wipe (ban + anonymizovaný
// audit). Funkcia sama znova overí, že volajúci je admin s 2. faktorom (aal2) a že cieľ
// je zabanovaný – bez toho nič nezmaže. Mazanie: _shared/delete-user.ts.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { deleteUserCompletely } from '../_shared/delete-user.ts';
import { createAdminClient, json } from '../_shared/supabase-admin.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } },
  );
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);

  // Rola a 2. faktor podľa databázy (my_staff_role číta JWT volajúceho).
  const { data: staff, error: staffError } = await userClient.rpc('my_staff_role');
  const me = Array.isArray(staff) ? staff[0] : null;
  if (staffError || !me || me.role !== 'admin' || me.mfa_verified !== true) {
    return json({ error: 'forbidden' }, 403);
  }

  let userId: unknown;
  try {
    ({ userId } = await req.json());
  } catch {
    return json({ error: 'invalid_input' }, 400);
  }
  if (typeof userId !== 'string' || !UUID.test(userId) || userId === userData.user.id) {
    return json({ error: 'invalid_input' }, 400);
  }

  // Cieľ musí byť zabanovaný (admin_begin_wipe ho zabanuje a zapíše audit).
  const { data: target, error: targetError } = await userClient.rpc('admin_get_user', {
    p_user_id: userId,
  });
  const t = Array.isArray(target) ? target[0] : null;
  if (targetError || !t) return json({ error: 'not_found' }, 404);
  if (t.is_banned !== true) return json({ error: 'not_banned' }, 409);

  const result = await deleteUserCompletely(createAdminClient(), userId);
  return result.ok ? json({ ok: true }) : json({ error: result.error }, result.status);
});
