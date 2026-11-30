import 'server-only';

import { getFormatter, getTranslations } from 'next-intl/server';

import { CONTACT } from '@/config/legal';
import { assembleExport, type ExportConversation } from '@/features/legal/export-data';
import { createClient } from '@/lib/supabase/server';
import { createZip, type ZipEntry } from '@/lib/zip';

const PAGE = 1000;

export type DataExportResult =
  { ok: true; zip: Uint8Array; fileName: string } | { ok: false; status: 401 | 429 | 500 };

type Client = Awaited<ReturnType<typeof createClient>>;

/** Všetky správy konverzácie, ktoré používateľ smie čítať (RLS), po stránkach. */
async function loadMessages(supabase: Client, conversationId: string) {
  const rows: ExportConversation['messages'] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('messages')
      .select('sender_id, body, photo_path, created_at, read_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error('export_messages_failed');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Vyhodí chybu bez detailov – do logu nesmú ísť osobné údaje (pravidlo 7). */
function must<T>(result: { data: T | null; error: unknown }, step: string): T {
  if (result.error || result.data === null) throw new Error(`export_${step}_failed`);
  return result.data;
}

/**
 * Export vlastných dát ako ZIP (data.json, README.txt, vlastné fotky).
 * Číta iba pod reláciou používateľa – RLS platí, žiadny service_role.
 * Rate limit 1× za 24 h stráži RPC begin_data_export.
 */
export async function buildMyDataExport(): Promise<DataExportResult> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return { ok: false, status: 401 };

  const limit = await supabase.rpc('begin_data_export');
  if (limit.error) return { ok: false, status: limit.error.code === 'P0429' ? 429 : 500 };

  try {
    const [
      profile,
      photos,
      consents,
      likes,
      matches,
      conversations,
      blocks,
      reports,
      entitlement,
      subscriptions,
      push,
      engagement,
    ] = await Promise.all([
      supabase.from('profiles').select('*').maybeSingle(),
      supabase.from('profile_photos').select('storage_path, position, created_at'),
      supabase
        .from('user_consents')
        .select('kind, version, created_at')
        .order('created_at', { ascending: true }),
      supabase.from('likes').select('created_at').eq('liker_id', user.id),
      supabase.rpc('list_matches'),
      supabase.rpc('list_conversations'),
      supabase.from('blocks').select('created_at').eq('blocker_id', user.id),
      supabase
        .from('reports')
        .select('reason, details, created_at, status')
        .eq('reporter_id', user.id),
      supabase.from('entitlements').select('is_premium, expires_at, updated_at').maybeSingle(),
      supabase
        .from('subscriptions')
        .select('store, period_type, purchased_at, expires_at, will_renew, updated_at'),
      supabase.from('push_subscriptions').select('created_at'),
      supabase.rpc('export_my_engagement'),
    ]);
    if (profile.error || entitlement.error) throw new Error('export_profile_failed');

    const conversationRows = must(conversations, 'conversations');
    const withMessages: ExportConversation[] = [];
    for (const c of conversationRows) {
      withMessages.push({
        with_display_name: c.display_name,
        messages: await loadMessages(supabase, c.conversation_id),
      });
    }

    const { json, files } = assembleExport({
      userId: user.id,
      generatedAt: new Date().toISOString(),
      account: { email: user.email ?? null, created_at: user.created_at },
      profile: profile.data,
      profilePhotos: must(photos, 'photos'),
      consents: must(consents, 'consents'),
      likesSent: must(likes, 'likes'),
      matches: must(matches, 'matches'),
      blocks: must(blocks, 'blocks'),
      reports: must(reports, 'reports'),
      entitlement: entitlement.data,
      subscriptions: must(subscriptions, 'subscriptions'),
      pushSubscriptions: must(push, 'push'),
      conversations: withMessages,
      engagement: must(engagement, 'engagement'),
    });

    const entries: ZipEntry[] = [];
    for (const file of files) {
      const { data, error } = await supabase.storage.from(file.bucket).download(file.path);
      // Chýbajúci súbor (napr. zmazaný) export nezastaví – v JSON ostane odkaz.
      if (error || !data) continue;
      entries.push({ name: file.zipName, data: new Uint8Array(await data.arrayBuffer()) });
    }

    const t = await getTranslations('legal.export');
    const format = await getFormatter();
    const readme = t('readme', {
      date: format.dateTime(new Date(), { dateStyle: 'long', timeStyle: 'short' }),
      supportEmail: CONTACT.supportEmail,
    });

    const zip = createZip([
      { name: 'README.txt', data: readme },
      { name: 'data.json', data: JSON.stringify(json, null, 2) },
      ...entries,
    ]);
    const day = new Date().toISOString().slice(0, 10);
    return { ok: true, zip, fileName: `${t('fileName')}-${day}.zip` };
  } catch {
    return { ok: false, status: 500 };
  }
}
