// Vypne e-maily o neprečítaných správach podľa kľúča z e-mailu, bez prihlásenia.
//
// POST = odhlásenie: tlačidlo „Odhlásiť“ v Gmaile / Apple Mail (List-Unsubscribe-Post, RFC 8058,
// kľúč v ?t=) alebo stránka /odhlasit-emaily (kľúč v JSON tele). GET nikdy nič nevypne – odkazy
// otvárajú aj antispamové kontroly – iba presmeruje na stránku s tlačidlom.
//
// Odpoveď je pri známom aj neznámom kľúči rovnaká. Kľúč sa neloguje.
import { createAdminClient, json } from '../_shared/supabase-admin.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_URL = 'https://www.yorky.sk/odhlasit-emaily';

async function readToken(req: Request): Promise<string | null> {
  const fromQuery = new URL(req.url).searchParams.get('t');
  if (fromQuery) return fromQuery;
  const body: unknown = await req.json().catch(() => null);
  const token = body && typeof body === 'object' ? (body as { token?: unknown }).token : null;
  return typeof token === 'string' ? token : null;
}

Deno.serve(async (req) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const token = new URL(req.url).searchParams.get('t') ?? '';
    const location = UUID.test(token) ? `${PAGE_URL}#t=${token}` : PAGE_URL;
    return new Response(null, { status: 302, headers: { Location: location } });
  }
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = await readToken(req);
  if (!token || !UUID.test(token)) return json({ error: 'invalid_token' }, 400);

  const { error } = await createAdminClient().rpc('unsubscribe_message_emails', {
    p_token: token,
  });
  if (error) {
    console.error('email-unsubscribe: failed', error.code);
    return json({ error: 'failed' }, 500);
  }
  return new Response(null, { status: 200 });
});
