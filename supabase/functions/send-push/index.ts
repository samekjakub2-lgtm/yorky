// Odošle čakajúce Web Push upozornenia (nová správa, like, match).
//
// Volá ju databáza (pg_net) s prázdnym telom hneď po novej správe / like-u. Funkcia nič
// neprijíma – frontu si vyzdvihne sama cez RPC claim_push_outbox (iba service_role),
// takže volanie zvonka nič neprezradí ani nepodvrhne.
//
// Payload je IBA { "type": …, "lang": "sk" | "cs" } – žiadny text, meno, fotka ani ID
// (CLAUDE.md, pravidlo 6). Je šifrovaný pre konkrétne zariadenie (RFC 8291); jazyk určí,
// v akom jazyku service worker zloží text (ručná voľba v profile → jazyk pri registrácii).
// Do logov ide iba počet a stavové kódy, nikdy endpointy ani používatelia (pravidlo 7).
//
// Secrets: VAPID_PRIVATE_KEY (povinné). Verejný kľúč je rovnaký ako v src/features/push/vapid.ts
// (VAPID_PUBLIC_KEY ho môže prepísať), VAPID_SUBJECT má predvolene https://www.yorky.sk.
import webpush from 'npm:web-push@3.6.7';

import { createAdminClient, json } from '../_shared/supabase-admin.ts';

type Job = {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  type: string;
  lang: string | null;
};

const DEFAULT_VAPID_PUBLIC_KEY =
  'BEu-FxmE5gyGiyqO96nmPGz9vE-johgV5flo6bzYAJTKIJHEYbfJvnsRQJnTa_0CaP3Ik9rEkRT8WQ308wPJc2Y';

const TTL_SECONDS: Record<string, number> = {
  message: 60 * 60,
  like: 6 * 60 * 60,
  match: 24 * 60 * 60,
  premium: 24 * 60 * 60,
  report: 24 * 60 * 60,
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? DEFAULT_VAPID_PUBLIC_KEY;
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT') ?? 'https://www.yorky.sk';
  if (!privateKey) return json({ error: 'push_not_configured' }, 500);
  webpush.setVapidDetails(subject, publicKey, privateKey);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('claim_push_outbox');
  if (error) {
    console.error('send-push: claim_failed', error.code);
    return json({ error: 'claim_failed' }, 500);
  }
  const jobs = (data ?? []) as Job[];

  const expired: string[] = [];
  let sent = 0;
  await Promise.all(
    jobs.map(async (job) => {
      try {
        await webpush.sendNotification(
          { endpoint: job.endpoint, keys: { p256dh: job.p256dh, auth: job.auth } },
          JSON.stringify({ type: job.type, lang: job.lang === 'cs' ? 'cs' : 'sk' }),
          {
            TTL: TTL_SECONDS[job.type] ?? 3600,
            urgency: job.type === 'message' ? 'high' : 'normal',
          },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // 404/410 = odber v prehliadači zanikol (odinštalovaná PWA, zrušené povolenie).
        if (status === 404 || status === 410) expired.push(job.subscription_id);
        else console.error('send-push: send_failed', status ?? 'network');
      }
    }),
  );

  if (expired.length > 0) {
    const { error: deleteError } = await admin
      .from('push_subscriptions')
      .delete()
      .in('id', expired);
    if (deleteError) console.error('send-push: cleanup_failed', deleteError.code);
  }

  return json({ sent, expired: expired.length });
});
