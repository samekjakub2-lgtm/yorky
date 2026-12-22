// Pošle neutrálny e-mail ľuďom, ktorých čaká neprečítaná správa (cron yorky-message-email).
//
// Volá ju databáza (pg_net) s prázdnym telom. Funkcia nič neprijíma – dávku si vyzdvihne sama
// cez RPC claim_message_emails (iba service_role), kde sú všetky podmienky a limity, takže
// volanie zvonka nič neprezradí a nepošle nikomu nič navyše.
//
// Do logov ide iba počet a stavové kódy, nikdy adresy ani používatelia (pravidlo 7).
//
// Secrets: RESEND_API_KEY (iba odosielanie, doména yorky.sk). Bez neho funkcia skončí skôr,
// než niečo vyzdvihne.
import { buildMessageEmail, outcomeOf } from '../_shared/message-email.ts';
import { createAdminClient, json } from '../_shared/supabase-admin.ts';

type Job = {
  user_id: string;
  send_id: string;
  email: string;
  lang: string | null;
  unsubscribe_token: string;
};

const BATCH = 20;
const TIMEOUT_MS = 5_000;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const apiKey = Deno.env.get('RESEND_API_KEY');
  if (!apiKey) return json({ error: 'email_not_configured' }, 500);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('claim_message_emails', { p_limit: BATCH });
  if (error) {
    console.error('send-message-email: claim_failed', error.code);
    return json({ error: 'claim_failed' }, 500);
  }
  const jobs = (data ?? []) as Job[];
  const unsubscribeEndpoint = `${Deno.env.get('SUPABASE_URL')}/functions/v1/email-unsubscribe`;

  // Postupne, aby sme neprekročili limit požiadaviek Resendu za sekundu.
  const done: string[] = [];
  for (const job of jobs) {
    let status = 0;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          // Opakovanie po zlyhaní má rovnaký kľúč – Resend ten istý e-mail nepošle dvakrát.
          'Idempotency-Key': `message/${job.send_id}`,
        },
        body: JSON.stringify(
          buildMessageEmail({
            email: job.email,
            lang: job.lang,
            token: job.unsubscribe_token,
            unsubscribeEndpoint,
          }),
        ),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      await response.body?.cancel();
    } catch {
      // Sieť alebo timeout: status 0 → skúsi sa znova.
    }
    const outcome = outcomeOf(status);
    if (outcome === 'done') done.push(job.send_id);
    if (status < 200 || status >= 300) {
      console.error('send-message-email: send_failed', status || 'network');
    }
    if (outcome === 'stop') break;
  }

  if (done.length > 0) {
    const { error: finishError } = await admin.rpc('finish_message_emails', { p_send_ids: done });
    if (finishError) console.error('send-message-email: finish_failed', finishError.code);
  }
  return json({ sent: done.length, waiting: jobs.length - done.length });
});
