#!/usr/bin/env bash
# Overenie a obnova zálohy (docs/zalohy.md). Funguje rovnako pre lokálny Supabase aj nový projekt
# v Supabase Cloud: beží pod rolou `postgres`, ktorá tam NIE JE superuser. Preto nemení vlastníkov,
# triggery ani schému `auth`/`storage` – tie vzniknú z migrácií a z platformy, skript vkladá iba dáta.
#
#   scripts/db/restore-backup.sh --latest --verify
#   scripts/db/restore-backup.sh --latest                         # lokálny Supabase
#   scripts/db/restore-backup.sh --latest --migrate --db-url URL  # nový prázdny projekt
set -euo pipefail
umask 077

usage() { sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
die() { echo "✗ $*" >&2; exit 1; }

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
SOURCE="" KEY="" VERIFY=0 MIGRATE=0 WITH_STORAGE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --latest) SOURCE=latest ;;
    --key) SOURCE=key; KEY="${2:?}"; shift ;;
    --file) SOURCE=file; KEY="${2:?}"; shift ;;
    --db-url) DB_URL="${2:?}"; shift ;;
    --verify) VERIFY=1 ;;
    --migrate) MIGRATE=1 ;;
    --with-storage-records) WITH_STORAGE=1 ;;
    -h|--help) usage ;;
    *) echo "Neznámy prepínač: $1" >&2; usage 1 ;;
  esac
  shift
done
[ -n "$SOURCE" ] || usage 1
BIN="${PG_BIN:+$PG_BIN/}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  read -rsp "Heslo zálohy (BACKUP_PASSPHRASE): " BACKUP_PASSPHRASE; echo
fi

# 1. Stiahnutie.
if [ "$SOURCE" = file ]; then
  cp -- "$KEY" "$WORK/backup.gpg"
else
  for v in R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
    [ -n "${!v:-}" ] || die "Chýba premenná $v"
  done
  export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  export AWS_DEFAULT_REGION=auto AWS_EC2_METADATA_DISABLED=true
  export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
  if [ "$SOURCE" = latest ]; then
    KEY="$(aws --endpoint-url "$R2_ENDPOINT" s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix yorky- \
      --query 'Contents[].[Key]' --output text | grep -E '^yorky-[0-9]{8}-[0-9]{4}\.tar\.gz\.gpg$' | sort | tail -1)" \
      || die "V úložisku nie je žiadna záloha"
  fi
  aws --endpoint-url "$R2_ENDPOINT" s3 cp --only-show-errors "s3://$R2_BUCKET/$KEY" "$WORK/backup.gpg"
fi
echo "→ $(basename "$KEY")"

# 2. Dešifrovanie a kontrola celistvosti.
export GNUPGHOME="$WORK/gnupg"
mkdir "$GNUPGHOME" "$WORK/data"
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt -o "$WORK/backup.tar.gz" \
  "$WORK/backup.gpg" 3<<<"$BACKUP_PASSPHRASE" || die "Nesprávne heslo alebo poškodený súbor"
tar -C "$WORK/data" -xzf "$WORK/backup.tar.gz"
cd "$WORK/data"
sha256sum --quiet -c SHA256SUMS || die "Kontrolné súčty nesedia"
VERSION="$(cat migration-version)"
[[ "$VERSION" =~ ^[0-9]+$ ]] || die "Neplatná verzia migrácií"
echo "✓ Záloha sa dá otvoriť a je celá (migrácie po $VERSION, commit $(cut -c1-7 commit))"
[ "$VERIFY" = 0 ] || exit 0

sql() { "${BIN}psql" "$DB_URL" -X -v ON_ERROR_STOP=1 -qAt "$@"; }

# 3. Poistky: iba prázdny cieľ (produkcia má účty, preto ju skript nikdy neprepíše).
[ "$(sql -c 'select count(*) from auth.users')" = 0 ] ||
  die "Cieľová databáza už obsahuje účty. Obnovuje sa iba do prázdnej (lokálne: npx supabase db reset)."
sql -c "begin; set local session_replication_role = replica; rollback" >/dev/null 2>&1 ||
  die "Rola v --db-url nesmie nastaviť session_replication_role. Použi rolu postgres zo Session pooler adresy."

# 4. Schéma z migrácií – presne po verziu, z ktorej je záloha (dáta musia sedieť na stĺpce).
if [ "$MIGRATE" = 1 ]; then
  PROJECT="$WORK/project"
  mkdir "$PROJECT"
  cp -r "$ROOT/supabase" "$PROJECT/supabase"
  for f in "$PROJECT"/supabase/migrations/*.sql; do
    v="$(basename "$f")"; v="${v%%_*}"
    if [ "$v" -gt "$VERSION" ]; then rm -- "$f"; fi
  done
  (cd "$ROOT" && npx supabase db push --workdir "$PROJECT" --remote="$DB_URL" --yes)
fi
TARGET="$(sql -c 'select max(version) from supabase_migrations.schema_migrations' 2>/dev/null || true)"
[ "$TARGET" = "$VERSION" ] || die "Cieľ má migrácie po '${TARGET:-žiadne}', záloha po $VERSION.
  Nový projekt: pridaj --migrate. Lokálne: npx supabase db reset --version $VERSION"

# 5. Dáta v jednej transakcii: buď sa obnoví všetko, alebo nič.
#    session_replication_role = replica vypne triggery (limity, push, zákaz registrácie) aj kontrolu
#    cudzích kľúčov iba pre túto transakciu; v Supabase ju smie nastaviť aj rola postgres.
{
  echo '\set ON_ERROR_STOP on'
  echo 'begin;'
  echo 'set local session_replication_role = replica;'
  # Migrácie vložili predvolené riadky (napr. voľby profilu) – záloha má svoje vlastné.
  cat <<'SQL'
do $$
declare t text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ') into t
    from pg_catalog.pg_tables where schemaname in ('public', 'private');
  execute 'truncate ' || t;
end
$$;
SQL
  echo '\i data.sql'
  if [ "$WITH_STORAGE" = 1 ]; then echo '\i storage-objects.sql'; fi
  # pg_dump si nastaví prázdny search_path; ďalšie príkazy majú plné názvy.
  cat <<'SQL'
\set pepper `cat ban-email-pepper`
do $$ begin
  if (select count(*) from vault.secrets where name = 'ban_email_pepper') <> 1 then
    raise exception 'Vo Vaulte chýba ban_email_pepper (mali ho vytvoriť migrácie)';
  end if;
end $$;
select vault.update_secret(id, :'pepper') from vault.secrets where name = 'ban_email_pepper' \g /dev/null
SQL
  # Do vypnutia adries by cron novej databázy volal pôvodnú produkciu.
  echo "\\i '$ROOT/scripts/db/disable-outbound-urls.sql'"
  echo 'commit;'
} > restore.sql
"${BIN}psql" "$DB_URL" -X -q -f restore.sql >/dev/null || die "Obnova zlyhala, databáza ostala bez zmeny"

# 6. Kontrola: počty riadkov ako v zálohe a žiadne osirelé profily.
while IFS=$'\t' read -r table expected; do
  actual="$(sql -c "select count(*) from $table")"
  [ "$actual" = "$expected" ] || die "Tabuľka $table: $actual riadkov namiesto $expected"
done < row-counts.tsv
[ "$(sql -c 'select count(*) from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id)')" = 0 ] ||
  die "Profily bez účtu"
sql -c 'analyze' >/dev/null 2>&1 || true
echo "✓ Obnovené: všetky tabuľky majú rovnaký počet riadkov ako záloha."
echo "  Volania Edge Functions sú vypnuté; čo ešte treba v novom projekte: docs/zalohy.md."
