import 'server-only';

import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';

import { isStaffRole, type StaffRole, staffRoleAllows } from '@/features/admin/roles';
import { createClient } from '@/lib/supabase/server';

export type StaffSession = { userId: string; role: StaffRole; mfaVerified: boolean };

export const ADMIN_MFA_PATH = '/admin/mfa';

/**
 * Overený admin/moderátor alebo null. Session overí getClaims (JWT), rolu a 2. faktor
 * databáza (RPC my_staff_role – iba o volajúcom). Rola sa nikdy neberie z klienta.
 */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;
  const { data, error } = await supabase.rpc('my_staff_role');
  const row = data?.[0];
  if (error || !row || !isStaffRole(row.role)) return null;
  return { userId, role: row.role, mfaVerified: row.mfa_verified === true };
});

/**
 * Pre stránky panelu: neprihlásený a bežný používateľ dostane 404 (panel „neexistuje“),
 * admin bez 2. faktora ide na overenie, moderátor na admin-only stránke tiež 404.
 */
export async function requireStaffPage(minRole: StaffRole = 'moderator'): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) notFound();
  if (!session.mfaVerified) redirect(ADMIN_MFA_PATH);
  if (!staffRoleAllows(session.role, minRole)) notFound();
  return session;
}

/** Pre Server Actions (verejné endpointy – layout ich nechráni): null = zamietnuť. */
export async function requireStaffAction(
  minRole: StaffRole = 'moderator',
): Promise<StaffSession | null> {
  const session = await getStaffSession();
  if (!session || !session.mfaVerified || !staffRoleAllows(session.role, minRole)) return null;
  return session;
}
