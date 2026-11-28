# Migrácie databázy

Schéma databázy (tabuľky, RLS politiky, RPC funkcie, Storage politiky) žije **iba** v
`supabase/migrations/`. Každá zmena = nový SQL súbor, ktorý prejde PR, testami a až potom sa
nasadí do Supabase Cloud. V dashboarde sa schéma ručne nemení.

## Pravidlá

1. **Nová zmena = nová migrácia.** Súbor, ktorý je už v `main`, sa nikdy neupravuje, nepremenúva
   ani nemaže – na produkcii už bežal. Chyba sa opravuje ďalšou migráciou. (Stráži CI.)
2. **Názov** `YYYYMMDDHHMMSS_nazov_snake_case.sql`, verzia = UTC čas vytvorenia. Nová migrácia
   musí mať vyššiu verziu ako posledná v `main`. (Stráži `npm run db:check` a CI.)
3. **Jedna migrácia beží v jednej transakcii** – nepíš `begin`/`commit`. Ak zlyhá, nezmení nič.
4. **Nová tabuľka** má `enable row level security` v tej istej migrácii (stráži `db:check`
   aj pgTAP `00_rls_enabled`), politiky pre select/insert/update/delete a pgTAP test.
5. **Spätná kompatibilita.** Migrácia sa nasadzuje zhruba súčasne s novou verziou aplikácie,
   takže stará aj nová aplikácia musia fungovať so starou aj novou schémou. Deštruktívne zmeny rob v dvoch krokoch
   (expand → contract):
   - premenovanie stĺpca: pridaj nový stĺpec → aplikácia zapisuje do oboch / číta nový →
     ďalšou migráciou zmaž starý,
   - `not null` na existujúci stĺpec: najprv doplň hodnoty a default, až potom obmedzenie,
   - zmena signatúry RPC: vytvor novú funkciu (napr. `discover_nearby_v2`), starú zmaž až
     keď ju aplikácia nepoužíva.
6. **Súkromie platí aj v migráciách:** žiadne osobné údaje v seed/test dátach, žiadne stĺpce
   s polohou v návratových hodnotách RPC (`01_location_privacy`), `security definer` funkcie
   s kontrolou `auth.uid()` a `set search_path = ''`.
7. **Žiadne „down“ migrácie.** Supabase ich nepodporuje. Návrat = nová migrácia, ktorá zmenu
   vráti; pri rizikových zmenách predtým záloha (viď nižšie).

## Nová migrácia – postup

```bash
npm run db:new -- chat_photos        # vytvorí supabase/migrations/<čas>_chat_photos.sql so šablónou
# … napíš SQL, pridaj pgTAP test do supabase/tests/NN_*.test.sql
npm run db:check                     # názvy, RLS, transakcie (je aj súčasťou npm run check)
npm run test:db:local                # bez Dockeru: migrácie + pgTAP + test balíka pre SQL Editor
# alebo s Dockerom:
npx supabase start && npm run db:reset && npm run test:db && npm run db:types
```

Typy `src/types/database.ts` sa po pushnutí vetvy pregenerujú samé (workflow **DB types**);
CI na PR kontroluje, že sedia s migráciami.

**Dva PR s migráciou naraz:** ak sa medzitým do `main` dostala migrácia s vyššou verziou, CI
tvoj PR odmietne. Premenuj súbor na nový čas (napr. vytvor ho znova cez `npm run db:new` a
presuň obsah) a pushni znova.

## Nasadenie do Supabase Cloud

**Yorky používa spôsob A – Supabase GitHub integráciu.** Merge PR do `main` = migrácia sa
nasadí do produkčného Supabase projektu (overené 28. 11. 2026: história migrácií v databáze sa
zhoduje so súbormi v `main`). Spôsoby B–D sú iba záložné, keď integrácia nefunguje – nikdy ich
nepoužívaj súbežne s ňou, inak hrozí dvojité spustenie.

Aplikácia (Vercel) a migrácia sa po merge nasadzujú zhruba naraz, preto platí pravidlo 5
o spätnej kompatibilite: stará aj nová verzia aplikácie musia fungovať so starou aj novou schémou.

### A) Supabase GitHub integrácia (používame)

Supabase → Project Settings → Integrations → GitHub. Supabase po merge do `main` sám aplikuje
nové súbory z `supabase/migrations/`. Nič ďalšie netreba – po nasadení skontroluj históriu
(`npm run db:status` alebo v SQL Editore
`select version from supabase_migrations.schema_migrations order by version;`).
Ak sa migrácia neaplikuje, chybu nájdeš v Supabase → Project Settings → Integrations → GitHub.

### B) Workflow „DB migrate“ (GitHub Actions)

Ručné spustenie: **Actions → DB migrate → Run workflow**. Predvolene urobí iba dry-run
(zoznam migrácií, ktoré by sa aplikovali); s voľbou _apply_ ich naozaj aplikuje cez
`supabase db push`.

Jednorazové nastavenie v GitHube: Settings → Environments → `production` (odporúčané zapnúť
_Required reviewers_) a v ňom secrets:

| Secret                  | Kde ho nájdeš                                                         |
| ----------------------- | --------------------------------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens                                |
| `SUPABASE_DB_PASSWORD`  | heslo databázy projektu (Project Settings → Database)                 |
| `SUPABASE_PROJECT_REF`  | ID projektu z URL dashboardu (`supabase.com/dashboard/project/<ref>`) |

### C) Z vlastného počítača cez CLI

```bash
npx supabase login
npx supabase link --project-ref <ref>
npm run db:status                    # porovná lokálne súbory s históriou v databáze
npm run db:push -- --dry-run         # čo by sa aplikovalo
npm run db:push                      # aplikuje
```

### D) Ručne cez SQL Editor (bez CLI)

```sql
-- 1. V SQL Editore zisti poslednú aplikovanú verziu:
select max(version) from supabase_migrations.schema_migrations;
```

```bash
# 2. Vygeneruj balík všetkého novšieho:
npm run db:bundle -- --after 20261126000003 --out yorky-migracie.sql
```

3. Celý obsah súboru vlož do SQL Editora a spusti. Balík beží v jednej transakcii (všetko
   alebo nič) a zapíše verzie do histórie, takže neskôr na neho nadviaže `supabase db push`.
   Ak už niektorá migrácia z balíka v databáze je, skončí chybou a nič nezmení.

## Prvé zosúladenie histórie (baseline)

CLI aj balík rozhodujú podľa tabuľky `supabase_migrations.schema_migrations`. Ak bola schéma
kedysi vložená ručne (napr. veľký SQL súbor v SQL Editore), tabuľka môže chýbať alebo byť
neúplná a `db push` by sa pokúsil spustiť migrácie znova. Pred prvým nasadením novým spôsobom:

```sql
select version, name from supabase_migrations.schema_migrations order by version;
```

Ak tam chýbajú migrácie, ktoré v databáze **preukázateľne sú** (tabuľky a funkcie existujú),
označ ich ako aplikované – nič sa pri tom nespúšťa:

```bash
npx supabase migration repair --status applied 20261125000001 20261125000002 --remote
```

## Kontrola a záloha

```bash
npm run db:status                                      # história vs. súbory
npx supabase db diff --remote --schema public,private  # drift: zmeny mimo migrácií (Docker)
npx supabase db dump --remote -f schema.sql            # záloha schémy pred rizikovou zmenou
```

`db dump --data-only` obsahuje **osobné údaje používateľov** (čl. 9 GDPR) – nikdy ho
necommituj, neposielaj ani nenahrávaj do zdieľaných priečinkov; po použití ho zmaž.

## Príkazy

| Príkaz                                  | Čo robí                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `npm run db:new -- nazov`               | nová migrácia so šablónou a kontrolným zoznamom                           |
| `npm run db:check`                      | názvy, RLS v tej istej migrácii, bez `begin`/`commit`                     |
| `npm run db:reset`                      | lokálny Supabase (Docker): zmaže DB a aplikuje všetky migrácie            |
| `npm run test:db` / `test:db:local`     | pgTAP testy (s Dockerom / bez neho)                                       |
| `npm run db:types`                      | pregeneruje `src/types/database.ts` z lokálnej DB                         |
| `npm run db:status`                     | história migrácií v prepojenom Supabase projekte                          |
| `npm run db:push`                       | aplikuje nové migrácie do prepojeného projektu (`-- --dry-run` na skúšku) |
| `npm run db:bundle -- --after <verzia>` | jeden SQL skript pre SQL Editor                                           |
