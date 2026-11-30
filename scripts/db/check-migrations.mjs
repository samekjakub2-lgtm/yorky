#!/usr/bin/env node
// Kontrola SQL migrácií (beží v `npm run check` a v CI).
//
//   node scripts/db/check-migrations.mjs                   # názvy súborov, RLS, transakcie
//   node scripts/db/check-migrations.mjs --base origin/main  # + nemennosť už zlúčených migrácií
//
// S --base navyše overí, že:
//   - migrácie, ktoré už sú v base vetve, sa nezmenili, nepremenovali ani nezmazali
//     (na produkcii už bežali – oprava = nová migrácia),
//   - nové migrácie majú verziu vyššiu ako najnovšia migrácia v base vetve
//     (inak by ich `supabase db push` na produkcii preskočil alebo odmietol).
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

import {
  MIGRATION_FILE_RE,
  MIGRATIONS_DIR,
  ROOT,
  lintMigrationSql,
  listMigrations,
  readMigration,
} from './migrations.mjs';

const args = process.argv.slice(2);
const baseIdx = args.indexOf('--base');
const base = baseIdx >= 0 ? args[baseIdx + 1] : null;
if (baseIdx >= 0 && !base) {
  console.error('Použitie: check-migrations.mjs [--base <git-ref>]');
  process.exit(2);
}

const errors = [];
const migrations = listMigrations();
const seen = new Map();

for (const m of migrations) {
  if (!m.version) {
    errors.push(`${m.file}: neplatný názov – očakávané YYYYMMDDHHMMSS_nazov_snake_case.sql`);
    continue;
  }
  if (seen.has(m.version)) {
    errors.push(`${m.file}: verzia ${m.version} je už použitá v ${seen.get(m.version)}`);
  }
  seen.set(m.version, m.file);
  for (const e of lintMigrationSql(readMigration(m))) errors.push(`${m.file}: ${e}`);
}

if (base) {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  const dir = relative(ROOT, MIGRATIONS_DIR);
  const baseFiles = git('ls-tree', '--name-only', `${base}:${dir}`)
    .split('\n')
    .filter((f) => MIGRATION_FILE_RE.test(f));
  const maxBase =
    baseFiles
      .map((f) => f.slice(0, 14))
      .sort()
      .at(-1) ?? '';

  const changed = git('diff', '--name-status', '--no-renames', `${base}...HEAD`, '--', dir);
  for (const line of changed.split('\n').filter(Boolean)) {
    const [status, path] = line.split('\t');
    const file = path.split('/').at(-1);
    if (status === 'A') {
      const version = file.slice(0, 14);
      if (MIGRATION_FILE_RE.test(file) && version <= maxBase) {
        errors.push(
          `${file}: verzia musí byť vyššia ako posledná migrácia v ${base} (${maxBase}) – ` +
            `premenuj súbor (npm run db:new vytvorí správny čas)`,
        );
      }
    } else if (baseFiles.includes(file)) {
      errors.push(
        `${file}: migrácia z ${base} sa zmenila (${status}) – zlúčené migrácie sa nemenia, ` +
          `pridaj novú migráciu`,
      );
    }
  }
}

if (errors.length) {
  console.error(`✗ Migrácie: ${errors.length} chýb\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
process.stdout.write(
  `✓ Migrácie v poriadku (${migrations.length} súborov${base ? `, base ${base}` : ''})` + '\n',
);
