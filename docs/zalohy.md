# Zálohy databázy a obnova

Workflow **DB backup** (`.github/workflows/db-backup.yml`) každý deň o 02:37 UTC vytvorí zálohu produkčnej
databázy, zašifruje ju a nahrá do Cloudflare R2. Zálohy majú najviac 14 dní.

> Repozitár aj logy GitHub Actions sú verejné. Skutočný názov bucketu, adresu úložiska, ID účtu ani heslá
> nikdy nepíš do repa, issue ani PR. V tomto návode sú iba zástupné hodnoty v `<…>`.

## Čo v zálohe je a čo nie

| V zálohe                                                 | Nie je v zálohe                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| účty, heslá (iba hash), 2. faktor                        | prihlásené relácie a jednorazové kódy (každý sa prihlási znova) |
| všetky tabuľky `public` a `private`                      | počítadlá limitov, fronta push upozornení, pridelené gestá      |
| kľúč k odtlačkom zabanovaných e-mailov                   | ostatné tajomstvá (Edge Functions, SMTP, Vercel)                |
| záznamy o súboroch (použiteľné iba v tom istom projekte) | **samotné fotky a hlasovky**                                    |

Schéma sa pri obnove vytvára z migrácií v repe. `schema.sql` v zálohe je iba na porovnanie.

## Nastavenie

1. **Cloudflare R2:** vytvor súkromný bucket s umiestnením v EÚ (jurisdikcia „European Union“). Verejný prístup nechaj vypnutý.
2. **Lifecycle pravidlo (povinné):** v nastaveniach bucketu pridaj pravidlo _Delete objects after **13 days**_ pre celý bucket.
   Cloudflare maže do 24 hodín po uplynutí lehoty, takže žiadna záloha neprežije 14 dní, ani keď workflow prestane bežať.
   Toto je záruka lehoty zo zásad ochrany súkromia; mazanie v skripte je iba druhá poistka.
3. **API token:** oprávnenie _Object Read & Write_, obmedzené **iba na tento bucket**.
4. **GitHub:** Settings → Environments → nové prostredie `backup`, _Deployment branches_ = iba `main`. Doň vlož:

| Secret                 | Hodnota                                                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `BACKUP_DB_URL`        | Supabase → Connect → **Session pooler** (port 5432) s doplneným heslom databázy. Priama adresa je iba IPv6 a z GitHubu nefunguje. |
| `BACKUP_PASSPHRASE`    | dlhé náhodné heslo, napr. z `openssl rand -base64 48`                                                                             |
| `R2_ENDPOINT`          | S3 adresa z nastavení bucketu, `https://<…>.r2.cloudflarestorage.com` (bez názvu bucketu na konci)                                |
| `R2_BUCKET`            | názov bucketu                                                                                                                     |
| `R2_ACCESS_KEY_ID`     | z API tokenu                                                                                                                      |
| `R2_SECRET_ACCESS_KEY` | z API tokenu                                                                                                                      |
| `ALERT_WEBHOOK_URL`    | nepovinné – kam prísť s hlásením `db_backup_failed`                                                                               |

Znaky ako `@ : / # %` v hesle databázy musia byť v `BACKUP_DB_URL` zakódované (napr. `@` → `%40`).

**`BACKUP_PASSPHRASE` si ulož aj do správcu hesiel.** GitHub ho späť neukáže a bez neho sa záloha nedá otvoriť.

Potom spusti Actions → DB backup → _Run workflow_ a over zálohu príkazom nižšie.

GitHub vo verejnom repozitári vypne plánované workflow po 60 dňoch bez aktivity. Workflow sa preto denne sám znova
zapína, GitHub to však nezaručuje. Pri dlhšej prestávke skontroluj Actions → DB backup (tlačidlo _Enable workflow_).

## Overenie zálohy

Treba `gpg`, `aws` CLI a premenné z tabuľky vyššie v termináli (nie v súbore v repe):

```bash
export R2_ENDPOINT='<…>' R2_BUCKET='<…>' R2_ACCESS_KEY_ID='<…>' R2_SECRET_ACCESS_KEY='<…>'
./scripts/db/restore-backup.sh --latest --verify   # stiahne, dešifruje, skontroluje; nič nezapíše
```

## Obnova do lokálnej databázy

Treba aj `psql` 17 a Docker. Obnovené dáta sú skutočné údaje ľudí: po skúške ich zmaž.

```bash
npx supabase start
./scripts/db/restore-backup.sh --latest
npx supabase stop --no-backup                      # po skúške zmaže aj dáta
```

## Havarijná obnova do nového projektu v Supabase Cloud

Rola `postgres` v Supabase Cloud **nie je superuser** a nevlastní tabuľky v `auth` a `storage`. Bežná obnova celého
dumpu (`pg_restore --disable-triggers`, `ALTER TABLE … DISABLE TRIGGER ALL`, `ALTER … OWNER`) tam preto zlyhá. Skript to
nerobí:

- schému `public`/`private`, politiky úložiska, trigger na `auth.users` a cron úlohy vytvoria migrácie,
- schémy `auth` a `storage` vytvorí platforma; do `auth` skript iba vkladá riadky, na čo rola `postgres` právo má,
- triggery vypína cez `set local session_replication_role = replica` iba v rámci transakcie. Toto nastavenie Supabase role
  `postgres` výslovne povoľuje (`supautils.privileged_role_allowed_configs`); overené na produkčnom projekte 2026-12-22.
  Ak by to Supabase zmenil, skript skončí ešte pred zápisom.

Rovnaký postup skúša CI na každom PR (job `backup-restore`): prázdny projekt, rola `postgres` bez superusera.

1. Vytvor nový projekt: rovnaká verzia Postgresu (17), región v EÚ, **bez** automatického sprístupnenia nových tabuliek.
2. Z adresy _Session pooler_ nového projektu obnov dáta. Migrácie sa použijú iba po verziu, z ktorej je záloha:

   ```bash
   ./scripts/db/restore-backup.sh --latest --migrate --db-url '<session pooler nového projektu>'
   ```

   Všetko beží v jednej transakcii: pri chybe ostane databáza bez dát, nie napoly. Databázu, v ktorej už sú účty,
   skript odmietne, takže produkciu neprepíše.

3. Volania Edge Functions sú po obnove vypnuté. Pridaj migráciu (`npm run db:new -- adresy-funkcii`), ktorá nastaví
   `private.push_function_url()`, `private.purge_function_url()` a `private.message_email_function_url()` na nový projekt.
4. Nasaď Edge Functions (`npx supabase functions deploy`) a nastav im secrets `VAPID_PRIVATE_KEY`, `RESEND_API_KEY`.
5. V novom projekte nastav Auth: vlastné SMTP, e-mailové šablóny (`docs/email-sablony.md`), Site URL a Redirect URLs, 2FA (TOTP).
6. Pripoj GitHub integráciu na nový projekt (ona potom doplní aj novšie migrácie vrátane tej z kroku 3).
7. Vo Verceli zmeň `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` a znova nasaď.
8. Aktualizuj `BACKUP_DB_URL`.

Čo treba po obnove čakať:

- **Fotky a hlasovky chýbajú**, v appke po nich ostanú prázdne miesta. Prepínač `--with-storage-records` nepoužívaj:
  v novom projekte by vytvoril záznamy o neexistujúcich súboroch. Má zmysel iba vtedy, keď sa obnovuje databáza toho
  istého projektu a súbory v úložisku ostali.
- **Všetci sa musia prihlásiť znova** heslom, ktoré mali.
- **Zmeny od poslednej zálohy sú stratené**, najviac asi za 24 hodín. Platí to aj pre zmazania: účet zmazaný až po
  zálohe sa obnovou vráti. Zoznam takých účtov neexistuje a pri strate databázy sa nedá zistiť. Preto vždy použi
  najnovšiu zálohu a používateľom oznám, aby si zmazanie z posledného dňa zopakovali.
