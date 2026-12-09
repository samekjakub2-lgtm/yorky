import { z } from '@/lib/zod';

import { ATTRIBUTE_KINDS, AttributeKeySchema } from '@/features/profile/attributes';

export const REPORT_STATUSES = ['open', 'in_review', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const ReportStatusSchema = z.enum(REPORT_STATUSES);

/** Povinný krátky dôvod každej moderačnej akcie (rovnako overuje DB: 3–500 znakov). */
export const ReasonSchema = z.string().trim().min(3).max(500);

export const ReportDecisionSchema = z.object({
  reportId: z.uuid(),
  status: z.enum(['resolved', 'dismissed']),
  note: ReasonSchema,
});

export const DeletePhotoSchema = z.object({
  photoId: z.uuid(),
  reason: ReasonSchema,
  reportId: z.uuid().optional(),
});

export const DeleteStorySchema = z.object({
  storyId: z.uuid(),
  reason: ReasonSchema,
});

/** Kontrola súkromných albumov: admin kedykoľvek, moderátor iba s nahlásením (overí DB). */
export const ReviewAlbumsSchema = z.object({
  userId: z.uuid(),
  reason: ReasonSchema,
  reportId: z.uuid().optional(),
});

export const DeleteAlbumPhotoSchema = z.object({
  photoId: z.uuid(),
  reason: ReasonSchema,
  reportId: z.uuid().optional(),
});

export const DeleteAlbumSchema = z.object({
  albumId: z.uuid(),
  reason: ReasonSchema,
  reportId: z.uuid().optional(),
});

/** Platnosť podpísaných URL fotiek albumu v paneli (rovnako ako profilové fotky). */
export const ALBUM_URL_TTL_SECONDS = 60;

export const UserActionSchema = z.object({
  userId: z.uuid(),
  reason: ReasonSchema,
  reportId: z.uuid().optional(),
});

/** Ručné prémium najviac na rok (DB pripúšťa 366 dní). */
export const MAX_PREMIUM_DAYS = 365;

/** Správa pre používateľa pri udelení prémia (zobrazí sa v appke, nie v push notifikácii). */
export const MAX_PREMIUM_MESSAGE = 300;

export const GrantPremiumSchema = z.object({
  userId: z.uuid(),
  reason: ReasonSchema,
  days: z.coerce.number().int().min(1).max(MAX_PREMIUM_DAYS),
  userMessage: z.string().trim().max(MAX_PREMIUM_MESSAGE).optional(),
});

export const SearchQuerySchema = z.string().trim().min(2).max(254);

/** Stránkovanie zoznamov v paneli (?page=N, od 1). */
export const PAGE_SIZE = 50;
export function parsePage(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}

/** Filtre zoznamu používateľov (?filter=…), rovnaké hodnoty overuje admin_list_users. */
export const USER_FILTERS = ['all', 'premium', 'banned', 'verified', 'no_profile'] as const;
export type UserFilter = (typeof USER_FILTERS)[number];
export const UserFilterSchema = z.enum(USER_FILTERS);

/** Voľby „O mne v skratke“ (/admin/moznosti) – rovnaké pravidlá overujú admin_*_profile_option. */
export const MAX_OPTION_LABEL = 24;
const OptionLabelSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1).max(MAX_OPTION_LABEL));
const OptionRefSchema = z.object({
  attribute: z.enum(ATTRIBUTE_KINDS),
  key: AttributeKeySchema,
});

export const SaveProfileOptionSchema = z.object({
  attribute: z.enum(ATTRIBUTE_KINDS),
  /** null = nová voľba (kľúč vytvorí DB zo SK názvu). */
  key: AttributeKeySchema.nullable(),
  labelSk: OptionLabelSchema,
  labelCs: OptionLabelSchema,
});
export const SetProfileOptionActiveSchema = OptionRefSchema.extend({ active: z.boolean() });
export const MoveProfileOptionSchema = OptionRefSchema.extend({
  direction: z.enum(['up', 'down']),
});
export const DeleteProfileOptionSchema = OptionRefSchema;
