import 'server-only';

import { getFormatter, getLocale, getTranslations } from 'next-intl/server';

import { CONTACT } from '@/config/legal';
import {
  assembleExport,
  type ExportAlbum,
  type ExportConversation,
} from '@/features/legal/export-data';
import { type AttributeCatalog, labelFor } from '@/features/profile/attribute-catalog';
import { getAttributeCatalog } from '@/features/profile/queries';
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
      .select(
        'sender_id, body, photo_path, voice_path, voice_duration_ms, album_id, album_revoked_at, view_once, deleted_at, created_at, read_at',
      )
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error('export_messages_failed');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Moje súkromné albumy s fotkami a s tým, komu som dal prístup (mená iba cez RPC). */
async function loadAlbums(supabase: Client): Promise<ExportAlbum[]> {
  const { data, error } = await supabase
    .from('private_albums')
    .select('id, title, created_at, private_album_photos (storage_path, position, created_at)')
    .order('created_at');
  if (error) throw new Error('export_albums_failed');
  const albums: ExportAlbum[] = [];
  for (const album of data) {
    const grants = await supabase.rpc('list_album_grants', { p_album_id: album.id });
    if (grants.error) throw new Error('export_album_grants_failed');
    albums.push({
      title: album.title,
      created_at: album.created_at,
      photos: album.private_album_photos,
      grants: grants.data.map((g) => ({
        display_name: g.display_name,
        granted_at: g.granted_at,
        expires_at: g.expires_at,
      })),
    });
  }
  return albums;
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
/** Ručné prémium z my_premium_details – iba ak je aktívne udelenie od admina. */
function manualGrant(
  rows: { source: string; expires_at: string; admin_message: string }[],
): { expires_at: string | null; admin_message: string | null } | null {
  const row = rows[0];
  if (!row || (row.source !== 'manual' && !row.admin_message)) return null;
  return {
    expires_at: row.source === 'manual' ? row.expires_at : null,
    admin_message: row.admin_message ?? null,
  };
}

/** Čitateľné názvy volieb „O mne v skratke“ k uloženým kľúčom (skrytá voľba = kľúč). */
function attributeLabels(
  catalog: AttributeCatalog,
  row: { role: string | null; orientation: string | null; looking_for: string[] | null },
  locale: string,
) {
  return {
    role: row.role ? (labelFor(catalog, 'role', row.role, locale) ?? row.role) : null,
    orientation: row.orientation
      ? (labelFor(catalog, 'orientation', row.orientation, locale) ?? row.orientation)
      : null,
    looking_for: (row.looking_for ?? []).map(
      (key) => labelFor(catalog, 'looking_for', key, locale) ?? key,
    ),
  };
}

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
      passes,
      matches,
      conversations,
      blocks,
      reports,
      entitlement,
      subscriptions,
      push,
      engagement,
      albums,
      albumAccessReceived,
      verificationRequests,
      premiumDetails,
      stories,
      deletedChatMessages,
    ] = await Promise.all([
      supabase.from('profiles').select('*').maybeSingle(),
      supabase.from('profile_photos').select('storage_path, position, created_at'),
      supabase
        .from('user_consents')
        .select('kind, version, created_at')
        .order('created_at', { ascending: true }),
      supabase.from('likes').select('created_at').eq('liker_id', user.id),
      supabase.from('profile_passes').select('created_at, expires_at').eq('user_id', user.id),
      supabase.rpc('list_matches'),
      supabase.rpc('list_conversations'),
      supabase.from('blocks').select('created_at').eq('blocker_id', user.id),
      supabase
        .from('reports')
        .select('reason, details, created_at, status, album_id')
        .eq('reporter_id', user.id),
      supabase.from('entitlements').select('is_premium, expires_at, updated_at').maybeSingle(),
      supabase
        .from('subscriptions')
        .select('store, period_type, purchased_at, expires_at, will_renew, updated_at'),
      supabase.from('push_subscriptions').select('created_at'),
      supabase.rpc('export_my_engagement'),
      loadAlbums(supabase),
      supabase
        .from('private_album_grants')
        .select('granted_at, expires_at')
        .eq('granted_to_user_id', user.id),
      supabase
        .from('verification_requests')
        .select('gesture_code, status, created_at, reviewed_at, rejection_code, rejection_reason')
        .order('created_at', { ascending: true }),
      supabase.rpc('my_premium_details'),
      supabase.rpc('my_stories'),
      supabase.rpc('export_cleared_sent_messages'),
    ]);
    if (profile.error || entitlement.error) throw new Error('export_profile_failed');
    const [catalog, locale] = await Promise.all([getAttributeCatalog(), getLocale()]);

    const conversationRows = must(conversations, 'conversations');
    const withMessages: ExportConversation[] = [];
    for (const c of conversationRows) {
      withMessages.push({
        with_display_name: c.display_name,
        archived: c.is_archived,
        messages: await loadMessages(supabase, c.conversation_id),
      });
    }

    const { json, files } = assembleExport({
      userId: user.id,
      generatedAt: new Date().toISOString(),
      account: { email: user.email ?? null, created_at: user.created_at },
      profile: profile.data
        ? { ...profile.data, attribute_labels: attributeLabels(catalog, profile.data, locale) }
        : null,
      profilePhotos: must(photos, 'photos'),
      consents: must(consents, 'consents'),
      likesSent: must(likes, 'likes'),
      profilePasses: must(passes, 'passes'),
      matches: must(matches, 'matches'),
      blocks: must(blocks, 'blocks'),
      reports: must(reports, 'reports'),
      entitlement: entitlement.data,
      subscriptions: must(subscriptions, 'subscriptions'),
      pushSubscriptions: must(push, 'push'),
      conversations: withMessages,
      deletedChatMessages: must(deletedChatMessages, 'deleted_chats'),
      engagement: must(engagement, 'engagement'),
      albums,
      albumAccessReceived: must(albumAccessReceived, 'album_access'),
      verificationRequests: must(verificationRequests, 'verification_requests'),
      premiumGrant: manualGrant(must(premiumDetails, 'premium_details')),
      stories: must(stories, 'stories'),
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
