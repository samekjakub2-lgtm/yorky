import { z } from '@/lib/zod';

/** Max. veľkosť vybraného súboru pred prekódovaním (výsledok má max. 1600 px a pár stoviek kB). */
export const MAX_PHOTO_INPUT_BYTES = 25 * 1024 * 1024;

export const MAX_PHOTOS = 6; // profile_photos.position je 0–5
export const MIN_AGE = 18;

/** Najneskorší povolený dátum narodenia (YYYY-MM-DD) pre vek MIN_AGE k dátumu `today` (UTC). */
export function latestAdultBirthDate(today: Date = new Date()): string {
  const limit = new Date(
    Date.UTC(today.getUTCFullYear() - MIN_AGE, today.getUTCMonth(), today.getUTCDate()),
  );
  return limit.toISOString().slice(0, 10);
}

/** Je osoba narodená `birthDate` (YYYY-MM-DD) k dátumu `today` plnoletá? Server to overí znova (trigger). */
export function isAdult(birthDate: string, today: Date = new Date()): boolean {
  return birthDate <= latestAdultBirthDate(today);
}

const IsoDateSchema = z.iso.date();

export const DisplayNameSchema = z.string().trim().min(1).max(30);

export const CreateProfileSchema = z.object({
  display_name: DisplayNameSchema,
  birth_date: IsoDateSchema.refine((value) => isAdult(value), { message: 'too_young' }).refine(
    (value) => value >= '1900-01-01',
    { message: 'invalid_date' },
  ),
});

/** Rozsahy nepovinných telesných údajov – zhodné s CHECK obmedzeniami v DB. */
export const HEIGHT_RANGE = { min: 120, max: 230 } as const;
export const WEIGHT_RANGE = { min: 40, max: 200 } as const;
export const PENIS_LENGTH_RANGE = { min: 5, max: 30 } as const;

export const ProfileDetailsSchema = z.object({
  display_name: DisplayNameSchema,
  bio: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value === '' ? null : value)),
  height_cm: z.number().int().min(HEIGHT_RANGE.min).max(HEIGHT_RANGE.max).nullable(),
  weight_kg: z.number().int().min(WEIGHT_RANGE.min).max(WEIGHT_RANGE.max).nullable(),
  penis_length_cm: z
    .number()
    .int()
    .min(PENIS_LENGTH_RANGE.min)
    .max(PENIS_LENGTH_RANGE.max)
    .nullable(),
});

/** Cesta fotky v bucketi: "<user_id>/<uuid>.jpg". */
export const PhotoPathSchema = z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/);

/** Vek k dátumu `today` (UTC) z dátumu narodenia YYYY-MM-DD – iba na zobrazenie vlastného veku. */
export function ageOn(birthDate: string, today: Date = new Date()): number {
  const [year, month, day] = birthDate.split('-').map(Number);
  let age = today.getUTCFullYear() - year;
  const beforeBirthday =
    today.getUTCMonth() + 1 < month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}
