'use server';

import { revalidatePath } from 'next/cache';

import { requireStaffAction } from '@/features/admin/guard';
import {
  ALBUM_URL_TTL_SECONDS,
  DeleteAlbumPhotoSchema,
  DeleteAlbumSchema,
  DeletePhotoSchema,
  DeleteProfileOptionSchema,
  DeleteStorySchema,
  GrantPremiumSchema,
  MoveProfileOptionSchema,
  ReportDecisionSchema,
  ReviewAlbumsSchema,
  SaveProfileOptionSchema,
  SearchQuerySchema,
  SetProfileOptionActiveSchema,
  UserActionSchema,
} from '@/features/admin/schemas';
import { RejectSchema, VERIFICATION_BUCKET } from '@/features/verification/schemas';
import { type ActionError, type ActionResult, fail, ok, UuidSchema } from '@/lib/action-result';
import { fromDbError } from '@/lib/db-error';
import { tryCreateAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// Každá akcia: Zod → requireStaffAction (session + rola + aal2) → admin_* RPC s reláciou
// admina (databáza overí znova a zapíše audit) → až potom kroky mimo databázy cez
// service_role (Storage, Supabase Auth Admin API, Edge Function). Logujeme iba kód chyby.

/** Ban v Supabase Auth: nedá sa prihlásiť ani obnoviť token (~100 rokov). */
const AUTH_BAN_DURATION = '876000h';

function logFailure(operation: string, code: string | undefined) {
  console.error(`admin_${operation}_failed`, code);
}

function revalidateAdmin() {
  revalidatePath('/admin', 'layout');
}

export async function decideReport(input: unknown): Promise<ActionResult> {
  const parsed = ReportDecisionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_set_report_status', {
    p_report_id: parsed.data.reportId,
    p_status: parsed.data.status,
    p_note: parsed.data.note,
  });
  if (error) {
    logFailure('decide_report', error.code);
    return fail(fromDbError(error, 'admin.decideReport'));
  }
  revalidateAdmin();
  return ok(undefined);
}

export async function deletePhoto(input: unknown): Promise<ActionResult> {
  const parsed = DeletePhotoSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc('admin_delete_photo', {
    p_photo_id: parsed.data.photoId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('delete_photo', error.code);
    return fail(fromDbError(error, 'admin.deletePhoto'));
  }
  // Riadok je zmazaný (fotku už nikto nevidí); súbor odstránime zo Storage. Ak by to
  // zlyhalo, osirelý súbor zmaže delete-account / admin-delete-user.
  const admin = tryCreateAdminClient();
  const { error: storageError } = admin
    ? await admin.storage.from('profile-photos').remove([path])
    : { error: null };
  if (storageError) logFailure('delete_photo_file', storageError.name);
  revalidateAdmin();
  return ok(undefined);
}

/** Zmaže príbeh (audit v DB); súbor zmaže fronta mazania (trigger), tu iba hneď navyše. */
export async function deleteStory(input: unknown): Promise<ActionResult> {
  const parsed = DeleteStorySchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_delete_story', {
    p_story_id: parsed.data.storyId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logFailure('delete_story', error.code);
    return fail(fromDbError(error, 'admin.deleteStory'));
  }
  revalidateAdmin();
  return ok(undefined);
}

// --- Súkromné albumy (kontrola obsahu) ------------------------------------------------

export type AdminAlbumPhoto = { id: string; position: number; url: string | null };
export type AdminAlbum = {
  id: string;
  title: string;
  createdAt: string;
  grantCount: number;
  isReported: boolean;
  photos: AdminAlbumPhoto[];
};

/**
 * Albumy používateľa s podpísanými URL na 60 s. Databáza overí rolu (moderátor iba
 * s nahlásením), dôvod a zapíše audit; až potom podpíše súbory service_role. URL sa
 * vracajú iba do pamäte prehliadača admina, nikam sa neukladajú ani nelogujú.
 */
export async function reviewUserAlbums(input: unknown): Promise<ActionResult<AdminAlbum[]>> {
  const parsed = ReviewAlbumsSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_user_albums', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('review_albums', error.code);
    return fail(fromDbError(error, 'admin.reviewUserAlbums'));
  }

  const paths = data.flatMap((row) => (row.storage_path ? [row.storage_path] : []));
  const admin = tryCreateAdminClient();
  const { data: signed, error: signError } =
    admin && paths.length > 0
      ? await admin.storage.from('album-photos').createSignedUrls(paths, ALBUM_URL_TTL_SECONDS)
      : { data: null, error: null };
  if (signError) logFailure('sign_album_photos', signError.name);
  const urlByPath = new Map(
    (signed ?? []).flatMap((item) =>
      item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [],
    ),
  );

  const albums = new Map<string, AdminAlbum>();
  for (const row of data) {
    let album = albums.get(row.album_id);
    if (!album) {
      album = {
        id: row.album_id,
        title: row.title,
        createdAt: row.created_at,
        grantCount: row.grant_count,
        isReported: row.is_reported,
        photos: [],
      };
      albums.set(row.album_id, album);
    }
    if (row.photo_id && row.storage_path) {
      album.photos.push({
        id: row.photo_id,
        position: row.photo_position,
        url: urlByPath.get(row.storage_path) ?? null,
      });
    }
  }
  return ok([...albums.values()]);
}

/** Zmaže fotku albumu (audit v DB); súbor zmaže fronta mazania (trigger). */
export async function deleteAlbumPhoto(input: unknown): Promise<ActionResult> {
  const parsed = DeleteAlbumPhotoSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_delete_album_photo', {
    p_photo_id: parsed.data.photoId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('delete_album_photo', error.code);
    return fail(fromDbError(error, 'admin.deleteAlbumPhoto'));
  }
  return ok(undefined);
}

/** Zmaže celý album aj s fotkami (audit v DB); súbory zmaže fronta mazania. */
export async function deleteAlbum(input: unknown): Promise<ActionResult> {
  const parsed = DeleteAlbumSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_delete_album', {
    p_album_id: parsed.data.albumId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('delete_album', error.code);
    return fail(fromDbError(error, 'admin.deleteAlbum'));
  }
  return ok(undefined);
}

async function setAuthBan(userId: string, banned: boolean): Promise<boolean> {
  const admin = tryCreateAdminClient();
  if (!admin) return false;
  const { error } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: banned ? AUTH_BAN_DURATION : 'none',
  });
  if (error) logFailure(banned ? 'auth_ban' : 'auth_unban', error.code);
  return !error;
}

export async function banUser(input: unknown): Promise<ActionResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_ban_user', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('ban', error.code);
    return fail(fromDbError(error, 'admin.banUser'));
  }
  // Ban v databáze platí okamžite (je zapojený do RLS); Auth ban zabráni prihláseniu.
  await setAuthBan(parsed.data.userId, true);
  revalidateAdmin();
  return ok(undefined);
}

export type WipeResult = ActionResult<{ dataDeleted: boolean }>;

/** Zabanovať a okamžite zmazať dáta. Iba admin. */
export async function banAndWipeUser(input: unknown): Promise<WipeResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  const session = await requireStaffAction('admin');
  if (!session) return fail('not_allowed');
  if (session.userId === parsed.data.userId) return fail('invalid_input');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_begin_wipe', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
    p_report_id: parsed.data.reportId,
  });
  if (error) {
    logFailure('begin_wipe', error.code);
    return fail(fromDbError(error, 'admin.banAndWipeUser'));
  }
  await setAuthBan(parsed.data.userId, true);

  // Edge Function znova overí admina (aal2) a ban cieľa, potom zmaže všetko.
  const { error: fnError } = await supabase.functions.invoke('admin-delete-user', {
    body: { userId: parsed.data.userId },
  });
  revalidateAdmin();
  if (fnError) {
    logFailure('wipe', fnError.name);
    return ok({ dataDeleted: false });
  }
  return ok({ dataDeleted: true });
}

/** Iba admin: zruší ban v DB (aj hash e-mailu) a v Supabase Auth. */
/** Zmaže nevhodný status „Práve teraz“ (moderátor; audit zapíše DB). */
export async function clearStatus(input: unknown): Promise<ActionResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_clear_status', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logFailure('clear_status', error.code);
    return fail(fromDbError(error, 'admin.clearStatus'));
  }
  revalidateAdmin();
  return ok(undefined);
}

export async function unbanUser(input: unknown): Promise<ActionResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_unban_user', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logFailure('unban', error.code);
    return fail(fromDbError(error, 'admin.unbanUser'));
  }
  await setAuthBan(parsed.data.userId, false);
  revalidateAdmin();
  return ok(undefined);
}

export async function grantPremium(input: unknown): Promise<ActionResult> {
  const parsed = GrantPremiumSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const until = new Date(Date.now() + parsed.data.days * 24 * 60 * 60 * 1000);
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_grant_premium', {
    p_user_id: parsed.data.userId,
    p_until: until.toISOString(),
    p_reason: parsed.data.reason,
    ...(parsed.data.userMessage ? { p_user_message: parsed.data.userMessage } : {}),
  });
  if (error) {
    logFailure('grant_premium', error.code);
    return fail(fromDbError(error, 'admin.grantPremium'));
  }
  revalidateAdmin();
  return ok(undefined);
}

export async function revokePremium(input: unknown): Promise<ActionResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_revoke_premium', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logFailure('revoke_premium', error.code);
    return fail(fromDbError(error, 'admin.revokePremium'));
  }
  revalidateAdmin();
  return ok(undefined);
}

export type UserSearchRow = {
  id: string;
  displayName: string | null;
  age: number | null;
  emailMasked: string | null;
  isBanned: boolean;
  isPremium: boolean;
  createdAt: string;
};

/**
 * Hľadanie cez Server Action (POST), nie cez ?q= v URL – e-mail ani meno sa tak nedostanú
 * do logov požiadaviek. DB obmedzí 20 výsledkov a 120 hľadaní za hodinu.
 */
export async function searchUsers(query: unknown): Promise<ActionResult<UserSearchRow[]>> {
  const parsed = SearchQuerySchema.safeParse(query);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_search_users', { p_query: parsed.data });
  if (error) {
    logFailure('search', error.code);
    return fail(fromDbError(error, 'admin.searchUsers'));
  }
  return ok(
    data.map((u) => ({
      id: u.id,
      displayName: u.display_name ?? null,
      age: u.age ?? null,
      emailMasked: u.email_masked ?? null,
      isBanned: u.is_banned,
      isPremium: u.is_premium,
      createdAt: u.created_at,
    })),
  );
}

// -----------------------------------------------------------------------------
// Overenia profilu
// -----------------------------------------------------------------------------

export type VerificationDecisionError = ActionError | 'photo_required';
export type VerificationDecisionResult =
  { ok: true; data: { nextId: string | null } } | { ok: false; error: VerificationDecisionError };

/**
 * Selfie po rozhodnutí hneď natrvalo zmažeme cez service_role. RPC ju v tej istej transakcii
 * zaradila aj do private.storage_purge_queue – ak by tento krok zlyhal, zmaže ju purge-storage.
 */
async function removeSelfie(path: string | null) {
  if (!path) return;
  // Bez kľúča selfie zmaže purge-storage z fronty (zaradila ju tam už RPC).
  const admin = tryCreateAdminClient();
  if (!admin) return;
  const { error } = await admin.storage.from(VERIFICATION_BUCKET).remove([path]);
  if (error) logFailure('remove_selfie', error.name);
}

/** Ďalšia čakajúca žiadosť (najstaršia), aby moderátor mohol pokračovať. */
async function nextPendingVerification(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('admin_list_verifications', { p_limit: 1, p_offset: 0 });
  return data?.[0]?.id ?? null;
}

export async function approveVerification(requestId: unknown): Promise<VerificationDecisionResult> {
  const parsed = UuidSchema.safeParse(requestId);
  if (!parsed.success) return { ok: false, error: 'invalid_input' };
  if (!(await requireStaffAction('moderator'))) return { ok: false, error: 'not_allowed' };

  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc('admin_approve_verification', {
    p_request_id: parsed.data,
  });
  if (error) {
    logFailure('approve_verification', error.code);
    return {
      ok: false,
      error:
        error.code === 'P0420' ? 'photo_required' : fromDbError(error, 'admin.approveVerification'),
    };
  }
  await removeSelfie(path);
  revalidateAdmin();
  return { ok: true, data: { nextId: await nextPendingVerification() } };
}

export async function rejectVerification(input: unknown): Promise<VerificationDecisionResult> {
  const parsed = RejectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid_input' };
  if (!(await requireStaffAction('moderator'))) return { ok: false, error: 'not_allowed' };

  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc('admin_reject_verification', {
    p_request_id: parsed.data.requestId,
    p_code: parsed.data.code,
    p_reason: parsed.data.reason || undefined,
  });
  if (error) {
    logFailure('reject_verification', error.code);
    return { ok: false, error: fromDbError(error, 'admin.rejectVerification') };
  }
  await removeSelfie(path);
  revalidateAdmin();
  return { ok: true, data: { nextId: await nextPendingVerification() } };
}

export async function revokeVerification(input: unknown): Promise<ActionResult> {
  const parsed = UserActionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('moderator'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_revoke_verification', {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logFailure('revoke_verification', error.code);
    return fail(fromDbError(error, 'admin.revokeVerification'));
  }
  revalidateAdmin();
  return ok(undefined);
}

// --- Voľby „O mne v skratke“ (/admin/moznosti) – iba rola admin -------------------------

export type ProfileOptionError = ActionError | 'duplicate' | 'limit_reached';

function optionError(code: string | undefined): ProfileOptionError {
  if (code === '23505') return 'duplicate';
  if (code === 'P0413') return 'limit_reached';
  return fromDbError({ code }, 'admin.optionError');
}

function revalidateOptions() {
  revalidatePath('/admin/moznosti');
  // Appka si katalóg načíta v layoute; nové načítanie stránky ukáže zmenu hneď.
  revalidatePath('/', 'layout');
}

export async function saveProfileOption(
  input: unknown,
): Promise<{ ok: true; data: string } | { ok: false; error: ProfileOptionError }> {
  const parsed = SaveProfileOptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'invalid_input' };
  if (!(await requireStaffAction('admin'))) return { ok: false, error: 'not_allowed' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_save_profile_option', {
    p_attribute: parsed.data.attribute,
    // RPC berie null ako „nová voľba“; vygenerované typy null nepoznajú.
    p_key: parsed.data.key as string,
    p_label_sk: parsed.data.labelSk,
    p_label_cs: parsed.data.labelCs,
  });
  if (error) {
    logFailure('save_profile_option', error.code);
    return { ok: false, error: optionError(error.code) };
  }
  revalidateOptions();
  return { ok: true, data };
}

export async function setProfileOptionActive(input: unknown): Promise<ActionResult> {
  const parsed = SetProfileOptionActiveSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_set_profile_option_active', {
    p_attribute: parsed.data.attribute,
    p_key: parsed.data.key,
    p_active: parsed.data.active,
  });
  if (error) {
    logFailure('set_profile_option_active', error.code);
    return fail(fromDbError(error, 'admin.setProfileOptionActive'));
  }
  revalidateOptions();
  return ok(undefined);
}

export async function moveProfileOption(input: unknown): Promise<ActionResult> {
  const parsed = MoveProfileOptionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_move_profile_option', {
    p_attribute: parsed.data.attribute,
    p_key: parsed.data.key,
    p_direction: parsed.data.direction,
  });
  if (error) {
    logFailure('move_profile_option', error.code);
    return fail(fromDbError(error, 'admin.moveProfileOption'));
  }
  revalidateOptions();
  return ok(undefined);
}

export async function deleteProfileOption(input: unknown): Promise<ActionResult<number>> {
  const parsed = DeleteProfileOptionSchema.safeParse(input);
  if (!parsed.success) return fail('invalid_input');
  if (!(await requireStaffAction('admin'))) return fail('not_allowed');

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_delete_profile_option', {
    p_attribute: parsed.data.attribute,
    p_key: parsed.data.key,
  });
  if (error) {
    logFailure('delete_profile_option', error.code);
    return fail(fromDbError(error, 'admin.deleteProfileOption'));
  }
  revalidateOptions();
  return ok(data);
}
