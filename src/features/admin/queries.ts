import 'server-only';

import { notFound } from 'next/navigation';

import { PAGE_SIZE, type ReportStatus, type UserFilter } from '@/features/admin/schemas';
import { VERIFICATION_BUCKET, VERIFICATION_URL_TTL_SECONDS } from '@/features/verification/schemas';
import { tryCreateAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// Všetky čítania idú cez admin_* RPC s reláciou admina – databáza sama overí rolu
// a 2. faktor (require_staff) a zapíše citlivé čítania do audit logu.
// Chyby logujeme iba ako názov operácie + kód (CLAUDE.md, pravidlo 7).

function fail(operation: string, code: string | undefined): never {
  console.error(`admin_${operation}_failed`, code);
  if (code === 'P0002') notFound();
  throw new Error(`admin_${operation}_failed`);
}

export async function getDashboardStats() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_dashboard_stats');
  if (error || !data?.[0]) fail('dashboard', error?.code);
  return data[0];
}

export async function listReports(status: ReportStatus, page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_reports', {
    p_status: status,
    p_limit: PAGE_SIZE + 1,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) fail('list_reports', error.code);
  return { rows: data.slice(0, PAGE_SIZE), hasMore: data.length > PAGE_SIZE };
}

export async function getReport(reportId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_get_report', { p_report_id: reportId });
  if (error) fail('get_report', error.code);
  const report = data[0];
  if (!report) notFound();
  return report;
}

/** Zoznam účtov (najnovšie hore). Každú stranu zapíše databáza do audit logu. */
export async function listUsers(filter: UserFilter, page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_filter: filter,
    p_limit: PAGE_SIZE + 1,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) fail('list_users', error.code);
  return { rows: data.slice(0, PAGE_SIZE), hasMore: data.length > PAGE_SIZE };
}

export async function getUser(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_get_user', { p_user_id: userId });
  if (error) fail('get_user', error.code);
  const user = data[0];
  if (!user) notFound();
  return user;
}

export type AdminPhoto = { id: string; position: number; url: string | null };

/** Fotky používateľa s podpísanými URL na 60 s (iba po úspešnej admin RPC). */
export async function listUserPhotos(userId: string): Promise<AdminPhoto[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_user_photos', { p_user_id: userId });
  if (error) fail('list_photos', error.code);
  if (data.length === 0) return [];

  // Storage politiky adminovi nič navyše nepovoľujú – podpis vytvorí service_role,
  // a to až potom, čo databáza overila rolu (RPC vyššie).
  const admin = tryCreateAdminClient();
  const { data: signed, error: signError } = admin
    ? await admin.storage.from('profile-photos').createSignedUrls(
        data.map((p) => p.storage_path),
        60,
      )
    : { data: null, error: null };
  if (signError) console.error('admin_sign_photos_failed', signError.name);
  return data.map((p, i) => ({
    id: p.id,
    position: p.position,
    url: signed?.[i]?.signedUrl ?? null,
  }));
}

/** Iba počty albumov a fotiek (obsah sa načíta až po zadaní dôvodu – Server Action). */
export async function getUserAlbumSummary(userId: string, reportId?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_user_album_summary', {
    p_user_id: userId,
    p_report_id: reportId,
  });
  if (error) fail('album_summary', error.code);
  return data[0] ?? { album_count: 0, photo_count: 0, reported_album: false };
}

export type AdminStory = {
  id: string;
  caption: string | null;
  expiresAt: string;
  viewCount: number;
  url: string | null;
};

/** Príbeh z nahlásenia (ak ešte existuje) s podpísanou URL na 60 s – až po admin RPC. */
export async function getReportStory(reportId: string): Promise<AdminStory | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_report_story', { p_report_id: reportId });
  if (error) fail('report_story', error.code);
  const story = data[0];
  if (!story) return null;
  const admin = tryCreateAdminClient();
  const { data: signed, error: signError } = admin
    ? await admin.storage.from('stories').createSignedUrl(story.photo_path, 60)
    : { data: null, error: null };
  if (signError) console.error('admin_sign_story_failed', signError.name);
  return {
    id: story.id,
    caption: story.caption,
    expiresAt: story.expires_at,
    viewCount: story.view_count,
    url: signed?.signedUrl ?? null,
  };
}

export async function listAudit(page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_audit', {
    p_limit: PAGE_SIZE + 1,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) fail('list_audit', error.code);
  return { rows: data.slice(0, PAGE_SIZE), hasMore: data.length > PAGE_SIZE };
}

// -----------------------------------------------------------------------------
// Overenia profilu
// -----------------------------------------------------------------------------

export async function countPendingVerifications(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_count_pending_verifications');
  if (error) fail('count_verifications', error.code);
  return Number(data ?? 0);
}

export async function listVerifications(page: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_verifications', {
    p_limit: PAGE_SIZE + 1,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) fail('list_verifications', error.code);
  return { rows: data.slice(0, PAGE_SIZE), hasMore: data.length > PAGE_SIZE };
}

export type VerificationDetail = {
  id: string;
  userId: string;
  displayName: string;
  age: number | null;
  gestureCode: string;
  status: string;
  createdAt: string;
  selfieUrl: string | null;
  photoUrls: (string | null)[];
  /** Server nemá SUPABASE_SECRET_KEY – fotky sa nedajú podpísať (chyba nasadenia). */
  signingUnavailable: boolean;
};

/**
 * Detail žiadosti: selfie a profilové fotky s podpísanými URL na 60 s. Podpis vytvorí
 * service_role až po úspešnej admin_get_verification (rola + aal2 + audit v DB) – Storage
 * politiky bucketu verification-selfies nepovoľujú čítanie nikomu.
 */
export async function getVerification(requestId: string): Promise<VerificationDetail> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_get_verification', {
    p_request_id: requestId,
  });
  if (error) fail('get_verification', error.code);
  const row = data[0];
  if (!row) notFound();

  const admin = tryCreateAdminClient();
  const [selfie, photos] = await Promise.all([
    admin && row.selfie_storage_path
      ? admin.storage
          .from(VERIFICATION_BUCKET)
          .createSignedUrl(row.selfie_storage_path, VERIFICATION_URL_TTL_SECONDS)
      : null,
    admin && row.photo_paths.length > 0
      ? admin.storage
          .from('profile-photos')
          .createSignedUrls(row.photo_paths, VERIFICATION_URL_TTL_SECONDS)
      : null,
  ]);
  if (selfie?.error) console.error('admin_sign_selfie_failed', selfie.error.name);
  if (photos?.error) console.error('admin_sign_photos_failed', photos.error.name);

  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    age: row.age,
    gestureCode: row.gesture_code,
    status: row.status,
    createdAt: row.created_at,
    selfieUrl: selfie?.data?.signedUrl ?? null,
    photoUrls: row.photo_paths.map((_, i) => photos?.data?.[i]?.signedUrl ?? null),
    signingUnavailable: !admin,
  };
}

export async function getUserVerification(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_user_verification', { p_user_id: userId });
  if (error) fail('user_verification', error.code);
  return data[0] ?? null;
}

/** Všetky voľby „O mne v skratke“ vrátane skrytých + počet profilov (iba admin). */
export async function listProfileOptions() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_profile_options');
  if (error) fail('list_profile_options', error.code);
  return data;
}
