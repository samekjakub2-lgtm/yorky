#!/usr/bin/env node
// Vytvorí novú prázdnu migráciu so šablónou:  npm run db:new -- nazov_zmeny
// Verzia = aktuálny UTC čas (ako `supabase migration new`), vždy vyššia ako posledná migrácia.
import { existsSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { MIGRATIONS_DIR, ROOT, listMigrations, utcTimestamp } from './migrations.mjs';

const raw = process.argv.slice(2).join('_');
const name = raw
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '');

if (!name) {
  console.error('Použitie: npm run db:new -- nazov_zmeny   (napr. npm run db:new -- chat_photos)');
  process.exit(2);
}

const last = listMigrations()
  .map((m) => m.version)
  .filter(Boolean)
  .at(-1);
let version = utcTimestamp();
if (last && version <= last) version = String(BigInt(last) + 1n);

const path = join(MIGRATIONS_DIR, `${version}_${name}.sql`);
if (existsSync(path)) {
  console.error(`Súbor už existuje: ${path}`);
  process.exit(1);
}

writeFileSync(
  path,
  `-- =============================================================================
-- Yorky – ${name.replace(/_/g, ' ')}
--
-- Čo a prečo táto migrácia mení (1–3 vety).
--
-- Kontrolný zoznam (CLAUDE.md → Databáza):
--   [ ] nová tabuľka: enable row level security + politiky select/insert/update/delete
--   [ ] väzba na profiles / auth.users cez on delete cascade (zmazanie účtu)
--   [ ] blokovanie oboma smermi cez private.is_blocked_with(other)
--   [ ] security definer funkcie: kontrola auth.uid() a set search_path = ''
--   [ ] žiadne stĺpce s polohou v návratových hodnotách RPC
--   [ ] pgTAP test v supabase/tests/NN_*.test.sql
--   [ ] migrácia je spätne kompatibilná s bežiacou verziou aplikácie
--
-- Migrácia beží v jednej transakcii – nepíš begin/commit. Po zlúčení do main sa už nemení.
-- =============================================================================

`,
);

process.stdout.write(`✓ Vytvorená ${relative(ROOT, path)}` + '\n');
