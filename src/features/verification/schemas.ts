import { z } from '@/lib/zod';

/** Súkromný bucket – klienti doň iba nahrávajú, čítať ho nesmie nikto (iba server pre admina). */
export const VERIFICATION_BUCKET = 'verification-selfies';

/** Podpísané URL selfie a fotiek pre moderátora – krátka platnosť (CLAUDE.md). */
export const VERIFICATION_URL_TTL_SECONDS = 60;

/** Max. veľkosť vstupného súboru pred prekódovaním (upload je potom JPEG ≤ 1600 px). */
export const SELFIE_MAX_INPUT_BYTES = 25 * 1024 * 1024;

/** Gestá – musia sedieť s private.verification_gestures() v migrácii. */
export const GESTURES = [
  'peace_sign',
  'thumbs_up',
  'palm_cheek',
  'point_up',
  'ok_sign',
  'three_fingers',
  'hand_on_head',
  'wave',
] as const;
export type Gesture = (typeof GESTURES)[number];

export const GESTURE_EMOJI: Record<Gesture, string> = {
  peace_sign: '✌️',
  thumbs_up: '👍',
  palm_cheek: '🤚',
  point_up: '☝️',
  ok_sign: '👌',
  three_fingers: '🤟',
  hand_on_head: '🙆‍♂️',
  wave: '👋',
};

export function parseGesture(value: string | null | undefined): Gesture | null {
  return GESTURES.find((g) => g === value) ?? null;
}

/** Dôvody zamietnutia – musia sedieť s CHECK v public.verification_requests. */
export const REJECTION_CODES = [
  'unclear_gesture',
  'wrong_gesture',
  'photos_mismatch',
  'face_not_visible',
  'multiple_people',
  'other',
] as const;
export type RejectionCode = (typeof REJECTION_CODES)[number];

export function parseRejectionCode(value: string | null | undefined): RejectionCode | null {
  return REJECTION_CODES.find((c) => c === value) ?? null;
}

export const REQUEST_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'expired',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

const UUID_JPG = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.jpg';

/** "<user_id>/<uuid>.jpg" – rovnaký tvar overuje Storage politika aj RPC. */
export function selfiePath(userId: string, fileId: string): string {
  return `${userId}/${fileId}.jpg`;
}

export function isSelfiePathFor(userId: string, path: string): boolean {
  return new RegExp(`^${userId}/${UUID_JPG}$`).test(path);
}

export const SelfiePathSchema = z.string().regex(new RegExp(`^[0-9a-f-]{36}/${UUID_JPG}$`));

export const RejectSchema = z
  .object({
    requestId: z.uuid(),
    code: z.enum(REJECTION_CODES),
    reason: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.code !== 'other' || (v.reason ?? '').length >= 3, { path: ['reason'] });
