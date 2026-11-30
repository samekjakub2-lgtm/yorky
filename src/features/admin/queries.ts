import 'server-only';

import { notFound } from 'next/navigation';

import { PAGE_SIZE, type ReportStatus } from '@/features/admin/schemas';
import { createAdminClient } from '@/lib/supabase/admin';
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
  const { data: signed, error: signError } = await createAdminClient()
    .storage.from('profile-photos')
    .createSignedUrls(
      data.map((p) => p.storage_path),
      60,
    );
  if (signError) console.error('admin_sign_photos_failed', signError.name);
  return data.map((p, i) => ({
    id: p.id,
    position: p.position,
    url: signed?.[i]?.signedUrl ?? null,
  }));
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
