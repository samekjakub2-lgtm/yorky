import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';

import type { Database } from '../src/types/database';
import { requireLocalEnv } from './env';

const env = requireLocalEnv();

/** Lokálny service_role klient – iba na kontrolu a upratanie, scenár sám ide cez appku. */
export const admin = createClient<Database>(env.supabaseUrl, env.secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKETS = ['profile-photos', 'chat-photos', 'chat-voice', 'album-photos', 'stories'];

function sql(query: string): string {
  return execFileSync(
    'psql',
    [env.databaseUrl, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', query],
    {
      encoding: 'utf8',
    },
  ).trim();
}

/** Funkcie databázy, ktoré stále volajú Supabase Cloud (musí byť 0). */
export function countCloudUrls(): number {
  return Number(
    sql(String.raw`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosrc ~ 'https?://[a-z0-9]+\.supabase\.co'`),
  );
}

export async function findUserId(email: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  return data.users.find((u) => u.email === email)?.id ?? null;
}

/** Kde všade ostalo ID používateľa: `tabuľka.stĺpec` a `storage:bucket` (po zmazaní prázdne). */
export function findTraces(userId: string): string[] {
  if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error('Neplatné ID');
  const columns = sql(`select table_schema || '.' || table_name || '|' || column_name
    from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
    where t.table_type = 'BASE TABLE' and c.data_type = 'uuid'
      and (table_schema in ('public', 'private') or (table_schema = 'auth' and table_name in ('users', 'identities', 'sessions')))`)
    .split('\n')
    .map((line) => line.split('|') as [string, string]);
  const query = columns
    .map(
      ([t, c]) => `select '${t}.${c}' where exists (select 1 from ${t} where ${c} = '${userId}')`,
    )
    .concat(
      `select distinct 'storage:' || bucket_id from storage.objects where position('${userId}' in name) > 0`,
    )
    .join(' union all ');
  return sql(query).split('\n').filter(Boolean);
}

/** Záložné upratanie, keď test spadol skôr, než účty zmazal cez appku. */
export async function removeUser(email: string): Promise<void> {
  const userId = await findUserId(email);
  if (!userId) return;
  for (const bucket of BUCKETS) {
    const names = sql(`select name from storage.objects
      where bucket_id = '${bucket}' and position('${userId}' in name) > 0`)
      .split('\n')
      .filter(Boolean);
    if (names.length > 0) await admin.storage.from(bucket).remove(names);
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
}

/** Jednorazový kód z lokálnej schránky (Mailpit) – žiadny e-mail neodíde. */
export async function readCode(email: string): Promise<string | null> {
  const found = await fetch(
    `${env.mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
  );
  const { messages } = (await found.json()) as { messages: { ID: string }[] };
  const id = messages[0]?.ID;
  if (!id) return null;
  const mail = await fetch(`${env.mailUrl}/api/v1/message/${id}`);
  const { Text } = (await mail.json()) as { Text: string };
  return /(?<!\d)\d{6}(?!\d)/.exec(Text)?.[0] ?? null;
}
