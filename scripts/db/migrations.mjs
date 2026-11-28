// Spoločné pomocné funkcie pre prácu so SQL migráciami v supabase/migrations/.
// Používajú ich check-migrations.mjs, new-migration.mjs a bundle-migrations.mjs.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');

/** `<14 číslic UTC času>_<snake_case_nazov>.sql` – rovnaký tvar ako `supabase migration new`. */
export const MIGRATION_FILE_RE = /^(\d{14})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;

/** Zoradený zoznam migrácií `{ file, version, name, path }`; neplatné názvy majú version null. */
export function listMigrations(dir = MIGRATIONS_DIR) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((file) => {
      const m = MIGRATION_FILE_RE.exec(file);
      return { file, version: m?.[1] ?? null, name: m?.[2] ?? null, path: join(dir, file) };
    });
}

export function readMigration(migration) {
  return readFileSync(migration.path, 'utf8');
}

/** Odstráni SQL komentáre (-- … aj /* … *\/), aby kontroly nereagovali na text v komentároch. */
export function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

function normalizeTable(raw) {
  const name = raw.replace(/"/g, '').toLowerCase();
  return name.includes('.') ? name : `public.${name}`;
}

/** Tabuľky vytvorené v migrácii (`create table [if not exists] x`). */
export function createdTables(sql) {
  const re = /\bcreate\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?([\w."]+)/gi;
  return [...stripComments(sql).matchAll(re)].map((m) => normalizeTable(m[1]));
}

/** Tabuľky, ktorým migrácia zapína RLS. */
export function rlsEnabledTables(sql) {
  const re =
    /\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)\s+enable\s+row\s+level\s+security/gi;
  return new Set([...stripComments(sql).matchAll(re)].map((m) => normalizeTable(m[1])));
}

/**
 * Chyby v jednej migrácii (pravidlá z CLAUDE.md):
 * - každá nová tabuľka má RLS zapnuté v tej istej migrácii,
 * - migrácia neriadi transakciu sama (Supabase CLI aj bundle ju obalia jednou transakciou).
 */
export function lintMigrationSql(sql) {
  const errors = [];
  const rls = rlsEnabledTables(sql);
  for (const table of createdTables(sql)) {
    if (!rls.has(table)) {
      errors.push(`tabuľka ${table} nemá v tej istej migrácii "enable row level security"`);
    }
  }
  if (/(^|;)\s*(begin|commit|rollback|start\s+transaction)\s*;/im.test(stripComments(sql))) {
    errors.push('migrácia nesmie obsahovať begin/commit/rollback – transakciu riadi nástroj');
  }
  return errors;
}

/** Aktuálny UTC čas vo formáte YYYYMMDDHHMMSS (ako `supabase migration new`). */
export function utcTimestamp(date = new Date()) {
  return date.toISOString().replace(/[-:T]/g, '').slice(0, 14);
}
