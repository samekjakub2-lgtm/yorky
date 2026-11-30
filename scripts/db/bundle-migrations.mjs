#!/usr/bin/env node
// Zlepí migrácie do jedného SQL skriptu na ručné spustenie v Supabase → SQL Editor
// (keď nie je k dispozícii `supabase db push`).
//
//   npm run db:bundle -- --after 20261126000003          # všetko novšie ako daná verzia
//   npm run db:bundle -- --only 20261126000004           # iba vybrané verzie (čiarkou)
//   npm run db:bundle -- --after 20261126000003 --out deploy.sql
//
// Skript beží v JEDNEJ transakcii: buď sa aplikuje celý, alebo nič. Každú migráciu zapíše
// do supabase_migrations.schema_migrations (rovnako ako `supabase db push`), takže história
// ostáva konzistentná s CLI. Ak už niektorá verzia v databáze je, skript skončí chybou
// a nič nezmení – dvojité spustenie je teda bezpečné.
import { writeFileSync } from 'node:fs';

import { lintMigrationSql, listMigrations, readMigration } from './migrations.mjs';

const args = process.argv.slice(2);
const opt = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const after = opt('--after');
const only = opt('--only')
  ?.split(',')
  .map((v) => v.trim())
  .filter(Boolean);
const out = opt('--out');

if (!after && !only && !args.includes('--all')) {
  console.error(
    'Použitie: db:bundle -- (--after <verzia> | --only <v1,v2> | --all) [--out subor.sql]\n' +
      'Poslednú aplikovanú verziu zistíš v SQL Editore:\n' +
      '  select max(version) from supabase_migrations.schema_migrations;',
  );
  process.exit(2);
}

const all = listMigrations();
const invalid = all.filter((m) => !m.version);
if (invalid.length) {
  console.error(`Neplatné názvy migrácií: ${invalid.map((m) => m.file).join(', ')}`);
  process.exit(1);
}

const selected = all.filter((m) =>
  only ? only.includes(m.version) : after ? m.version > after : true,
);
const missing = (only ?? []).filter((v) => !all.some((m) => m.version === v));
if (missing.length) {
  console.error(`Neexistujúce verzie: ${missing.join(', ')}`);
  process.exit(1);
}
if (!selected.length) {
  console.error('Žiadne migrácie na zlepenie – databáza je aktuálna.');
  process.exit(1);
}
for (const m of selected) {
  const errs = lintMigrationSql(readMigration(m));
  if (errs.length) {
    console.error(`${m.file}: ${errs.join('; ')}`);
    process.exit(1);
  }
}

const lit = (s) => `'${s.replace(/'/g, "''")}'`;
const versions = selected.map((m) => lit(m.version)).join(', ');

const parts = [
  `-- Yorky – balík migrácií pre Supabase SQL Editor (vygenerované: npm run db:bundle).`,
  `-- Obsahuje: ${selected.map((m) => m.file).join(', ')}`,
  `-- Vlož celé do SQL Editora a spusti. Beží v jednej transakcii (všetko alebo nič).`,
  ``,
  `begin;`,
  ``,
  `create schema if not exists supabase_migrations;`,
  `create table if not exists supabase_migrations.schema_migrations (`,
  `  version text not null primary key,`,
  `  statements text[],`,
  `  name text`,
  `);`,
  ``,
  `do $bundle$`,
  `declare`,
  `  applied text;`,
  `begin`,
  `  select string_agg(version, ', ' order by version) into applied`,
  `    from supabase_migrations.schema_migrations where version in (${versions});`,
  `  if applied is not null then`,
  `    raise exception 'Migrácie % už sú v databáze aplikované – nič sa nezmenilo.', applied;`,
  `  end if;`,
  `end`,
  `$bundle$;`,
];

for (const m of selected) {
  parts.push(
    ``,
    `-- ===== ${m.file} =====`,
    readMigration(m).trimEnd(),
    ``,
    `insert into supabase_migrations.schema_migrations (version, name) values (${lit(m.version)}, ${lit(m.name)});`,
  );
}
parts.push(``, `commit;`, ``);

const sql = parts.join('\n');
if (out) {
  writeFileSync(out, sql);
  console.error(`✓ ${selected.length} migrácií → ${out}`);
} else {
  process.stdout.write(sql);
}
