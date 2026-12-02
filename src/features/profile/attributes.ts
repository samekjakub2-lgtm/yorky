import { z } from '@/lib/zod';

/** Povolené hodnoty profilových atribútov – musia sedieť s check obmedzeniami v DB. */
export const ROLES = ['top', 'bottom', 'versatile', 'married', 'scat', 'fake_gay'] as const;
export const ORIENTATIONS = ['gay', 'bi', 'curious'] as const;
export const LOOKING_FOR = [
  'relationship',
  'casual',
  'chat',
  'friends',
  'fling',
  'rimming',
  'facesitting',
  'gloryhole',
] as const;

export type Role = (typeof ROLES)[number];
export type Orientation = (typeof ORIENTATIONS)[number];
export type LookingFor = (typeof LOOKING_FOR)[number];

export const RoleSchema = z.enum(ROLES);
export const OrientationSchema = z.enum(ORIENTATIONS);
export const LookingForSchema = z.enum(LOOKING_FOR);

/** Multi-select: bez duplicít, v kanonickom poradí. */
export const LookingForListSchema = z
  .array(LookingForSchema)
  .max(LOOKING_FOR.length)
  .transform((values) => LOOKING_FOR.filter((value) => values.includes(value)));

export const ProfileAttributesSchema = z.object({
  role: RoleSchema.nullable(),
  orientation: OrientationSchema.nullable(),
  looking_for: LookingForListSchema,
});

/** Hodnota z DB (text) → známa hodnota alebo null (neznáme hodnoty ignorujeme). */
export function parseRole(value: string | null | undefined): Role | null {
  const parsed = RoleSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseOrientation(value: string | null | undefined): Orientation | null {
  const parsed = OrientationSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseLookingFor(values: readonly string[] | null | undefined): LookingFor[] {
  return LOOKING_FOR.filter((value) => values?.includes(value));
}
