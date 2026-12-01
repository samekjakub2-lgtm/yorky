// Zmaže zo Storage súbory, ktoré čakajú vo fronte private.storage_purge_queue: zmiznuté
// jednorazové fotky, fotky zmazaných správ (Unsend) a zmazané fotky albumov.
//
// Volá ju databáza (pg_net) s prázdnym telom hneď po zaradení do fronty a pg_cron každú
// minútu. Funkcia nič neprijíma – frontu si vyzdvihne sama cez RPC claim_storage_purge
// (iba service_role), takže volanie zvonka nič neprezradí ani nepodvrhne; zmaže sa iba to,
// čo do fronty zaradil server.
//
// Do logov ide iba počet a kód chyby, nikdy cesty súborov ani používatelia (pravidlo 7).
import { createAdminClient, json } from '../_shared/supabase-admin.ts';

type Job = { id: number; bucket: string; path: string };

const BATCH = 200;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('claim_storage_purge', { p_limit: BATCH });
  if (error) {
    console.error('purge-storage: claim_failed', error.code);
    return json({ error: 'claim_failed' }, 500);
  }
  const jobs = (data ?? []) as Job[];

  const byBucket = new Map<string, Job[]>();
  for (const job of jobs) byBucket.set(job.bucket, [...(byBucket.get(job.bucket) ?? []), job]);

  // Neúspešné položky ostanú vo fronte a skúsia sa znova o 5 minút (claim ich odložil).
  const done: number[] = [];
  for (const [bucket, items] of byBucket) {
    const { error: removeError } = await admin.storage
      .from(bucket)
      .remove(items.map((item) => item.path));
    if (removeError) {
      console.error('purge-storage: remove_failed', bucket);
      continue;
    }
    done.push(...items.map((item) => item.id));
  }

  if (done.length > 0) {
    const { error: finishError } = await admin.rpc('finish_storage_purge', { p_ids: done });
    if (finishError) console.error('purge-storage: finish_failed', finishError.code);
  }

  return json({ removed: done.length, failed: jobs.length - done.length });
});
