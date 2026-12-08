import {
  type LookingFor,
  type Orientation,
  parseLookingFor,
  parseOrientation,
  parseRole,
  ProfileAttributesSchema,
  type Role,
} from '@/features/profile/attributes';
import { type ProfilePrompt, parsePrompts, PromptsSchema } from '@/features/profile/prompts';
import { ProfileDetailsSchema } from '@/features/profile/schemas';
import type { z } from '@/lib/zod';

/**
 * Koncept záložky „Upraviť profil“ – všetky polia, ktoré sa ukladajú naraz tlačidlom
 * „Uložiť zmeny“. Čísla sú text z inputu (prázdne = údaj vymazaný); Zod ich overí až pri uložení.
 */
export type ProfileDraft = {
  display_name: string;
  bio: string;
  height_cm: string;
  weight_kg: string;
  penis_length_cm: string;
  role: Role | null;
  orientation: Orientation | null;
  looking_for: LookingFor[];
  /** Profilové otázky v poradí zobrazenia; odpoveď je text z poľa (orezaný až pri uložení). */
  prompts: ProfilePrompt[];
};

export type DraftField = keyof ProfileDraft;

/** Zlúčená schéma – tie isté pravidlá ako Server Action `updateMyProfile` a CHECK v DB. */
export const ProfileEditSchema = ProfileDetailsSchema.extend({
  ...ProfileAttributesSchema.shape,
  prompts: PromptsSchema,
});
export type ProfileEditValues = z.output<typeof ProfileEditSchema>;

type ProfileRow = {
  display_name: string;
  bio: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  penis_length_cm: number | null;
  role: string | null;
  orientation: string | null;
  looking_for: readonly string[] | null;
  /** jsonb z DB – neznáme alebo neplatné položky sa vynechajú. */
  prompts?: unknown;
};

const toText = (value: number | null) => value?.toString() ?? '';

export function draftFromProfile(profile: ProfileRow): ProfileDraft {
  return {
    display_name: profile.display_name,
    bio: profile.bio ?? '',
    height_cm: toText(profile.height_cm),
    weight_kg: toText(profile.weight_kg),
    penis_length_cm: toText(profile.penis_length_cm),
    role: parseRole(profile.role),
    orientation: parseOrientation(profile.orientation),
    looking_for: parseLookingFor(profile.looking_for),
    prompts: parsePrompts(profile.prompts),
  };
}

/** Prázdne pole = null (údaj vymazaný); inak číslo (Zod overí celé číslo a rozsah). */
const toNumberOrNull = (value: string) => (value.trim() === '' ? null : Number(value));

/** Vstup pre Zod z konceptu. */
export function draftToInput(draft: ProfileDraft) {
  return {
    display_name: draft.display_name,
    bio: draft.bio,
    height_cm: toNumberOrNull(draft.height_cm),
    weight_kg: toNumberOrNull(draft.weight_kg),
    penis_length_cm: toNumberOrNull(draft.penis_length_cm),
    role: draft.role,
    orientation: draft.orientation,
    looking_for: draft.looking_for,
    prompts: draft.prompts,
  };
}

/** Porovnateľná podoba poľa: orezaný text, čísla bez núl na začiatku, `looking_for` v poradí. */
function normalized(draft: ProfileDraft, field: DraftField): string {
  switch (field) {
    case 'display_name':
    case 'bio':
      return draft[field].trim();
    case 'height_cm':
    case 'weight_kg':
    case 'penis_length_cm': {
      const text = draft[field].trim();
      return text === '' ? '' : String(Number(text));
    }
    case 'role':
    case 'orientation':
      return draft[field] ?? '';
    case 'looking_for':
      return parseLookingFor(draft.looking_for).sort().join(',');
    case 'prompts':
      return JSON.stringify(
        draft.prompts.map((item) => [item.prompt_key, item.answer.trim()] as const),
      );
  }
}

export const DRAFT_FIELDS: readonly DraftField[] = [
  'display_name',
  'bio',
  'height_cm',
  'weight_kg',
  'penis_length_cm',
  'role',
  'orientation',
  'looking_for',
  'prompts',
];

/** Polia, ktoré sa líšia od uloženej verzie (keď zmenu vrátiš ručne, pole tu už nie je). */
export function changedFields(baseline: ProfileDraft, draft: ProfileDraft): DraftField[] {
  return DRAFT_FIELDS.filter((field) => normalized(baseline, field) !== normalized(draft, field));
}

export type DraftValidation =
  { ok: true; patch: Partial<ProfileEditValues> } | { ok: false; invalid: DraftField[] };

/**
 * Overí celý koncept a vráti iba zmenené polia na uloženie (jedno volanie updateMyProfile).
 * Chyba v nezmenenom poli (napr. staré údaje mimo rozsahu) uloženie nezablokuje.
 */
export function validateDraft(baseline: ProfileDraft, draft: ProfileDraft): DraftValidation {
  const changed = changedFields(baseline, draft);
  const parsed = ProfileEditSchema.safeParse(draftToInput(draft));
  if (!parsed.success) {
    const invalid = [
      ...new Set(parsed.error.issues.map((issue) => issue.path[0] as DraftField)),
    ].filter((field) => changed.includes(field));
    if (invalid.length > 0) return { ok: false, invalid };
    // Chybné je iba nezmenené pole – ulož zmenené polia overené samostatne.
    const partial = ProfileEditSchema.pick(
      Object.fromEntries(changed.map((field) => [field, true])) as Record<DraftField, true>,
    ).safeParse(draftToInput(draft));
    if (!partial.success) {
      return {
        ok: false,
        invalid: [...new Set(partial.error.issues.map((issue) => issue.path[0] as DraftField))],
      };
    }
    return { ok: true, patch: partial.data };
  }
  const patch: Partial<ProfileEditValues> = {};
  for (const field of changed) Object.assign(patch, { [field]: parsed.data[field] });
  return { ok: true, patch };
}
