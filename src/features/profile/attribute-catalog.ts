import type { AttributeKind } from '@/features/profile/attributes';

/** Aktívna voľba z `public.profile_attribute_options` (RLS vráti iba aktívne). */
export type AttributeOption = {
  attribute: string;
  key: string;
  label_sk: string;
  label_cs: string;
  sort_order: number;
};

/** Voľby po skupinách v poradí z admin panela. */
export type AttributeCatalog = Record<AttributeKind, readonly AttributeOption[]>;

export const EMPTY_CATALOG: AttributeCatalog = { role: [], orientation: [], looking_for: [] };

export const ATTRIBUTE_CATALOG_COLUMNS = 'attribute, key, label_sk, label_cs, sort_order';

export function buildCatalog(rows: readonly AttributeOption[]): AttributeCatalog {
  const sorted = [...rows].sort(
    (a, b) => a.sort_order - b.sort_order || a.key.localeCompare(b.key),
  );
  return {
    role: sorted.filter((row) => row.attribute === 'role'),
    orientation: sorted.filter((row) => row.attribute === 'orientation'),
    looking_for: sorted.filter((row) => row.attribute === 'looking_for'),
  };
}

export function optionLabel(option: AttributeOption, locale: string): string {
  return locale === 'cs' ? option.label_cs : option.label_sk;
}

/** Názov voľby v jazyku; neznáma alebo skrytá voľba = null (nezobrazí sa). */
export function labelFor(
  catalog: AttributeCatalog,
  kind: AttributeKind,
  key: string | null | undefined,
  locale: string,
): string | null {
  if (!key) return null;
  const option = catalog[kind].find((item) => item.key === key);
  return option ? optionLabel(option, locale) : null;
}

/** Iba známe voľby z `values`, v poradí katalógu. */
export function visibleKeys(
  catalog: AttributeCatalog,
  kind: AttributeKind,
  values: readonly string[] | null | undefined,
): string[] {
  const set = new Set(values ?? []);
  return catalog[kind].filter((item) => set.has(item.key)).map((item) => item.key);
}
