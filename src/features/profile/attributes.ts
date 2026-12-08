import { z } from '@/lib/zod';

/**
 * Profilové atribúty „O mne v skratke“. Zoznam volieb a ich názvy sú v DB
 * (`public.profile_attribute_options`, spravuje admin v /admin/moznosti) – v kóde je iba
 * formát kľúča. Či je kľúč platná aktívna voľba, overí server (trigger na profiles).
 */
export const ATTRIBUTE_KINDS = ['role', 'orientation', 'looking_for'] as const;
export type AttributeKind = (typeof ATTRIBUTE_KINDS)[number];

/** Najviac volieb v jednej skupine (stráži aj DB). */
export const MAX_OPTIONS_PER_ATTRIBUTE = 30;

const KEY_PATTERN = /^[a-z0-9_]{1,32}$/;

export type Role = string;
export type Orientation = string;
export type LookingFor = string;

export const AttributeKeySchema = z.string().regex(KEY_PATTERN);
export const RoleSchema = AttributeKeySchema;
export const OrientationSchema = AttributeKeySchema;
export const LookingForSchema = AttributeKeySchema;

/** Multi-select: bez duplicít, v poradí výberu (zobrazenie radí podľa katalógu). */
export const LookingForListSchema = z
  .array(LookingForSchema)
  .max(MAX_OPTIONS_PER_ATTRIBUTE)
  .transform((values) => [...new Set(values)]);

export const ProfileAttributesSchema = z.object({
  role: RoleSchema.nullable(),
  orientation: OrientationSchema.nullable(),
  looking_for: LookingForListSchema,
});

const isKey = (value: unknown): value is string =>
  typeof value === 'string' && KEY_PATTERN.test(value);

/** Hodnota z DB (text) → kľúč alebo null. Či ho zobraziť, rozhodne katalóg. */
export function parseRole(value: string | null | undefined): Role | null {
  return isKey(value) ? value : null;
}

export function parseOrientation(value: string | null | undefined): Orientation | null {
  return isKey(value) ? value : null;
}

export function parseLookingFor(values: readonly string[] | null | undefined): LookingFor[] {
  return [...new Set((values ?? []).filter(isKey))];
}
