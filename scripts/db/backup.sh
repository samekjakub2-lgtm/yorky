#!/usr/bin/env bash
# Šifrovaná záloha databázy do S3 úložiska (Cloudflare R2). Spúšťa ju .github/workflows/db-backup.yml.
# Návod, obsah zálohy a obnova: docs/zalohy.md.
#
# Repozitár je verejný, teda aj logy: nič, čo prezrádza údaje, počty riadkov, adresy alebo názov
# bucketu, sa nesmie vypísať. Výstup nástrojov ide do súboru a pri chybe sa vypíše iba očistený.
set -euo pipefail
umask 077

RETENTION_DAYS="${RETENTION_DAYS:-14}"
PREFIX="yorky"
NAME_PATTERN="^${PREFIX}-[0-9]{8}-[0-9]{4}\.tar\.gz\.gpg$"

for v in BACKUP_DB_URL BACKUP_PASSPHRASE R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
  [ -n "${!v:-}" ] || { echo "::error::Chýba secret $v (docs/zalohy.md)"; exit 1; }
done
[ "${#BACKUP_PASSPHRASE}" -ge 20 ] || { echo "::error::BACKUP_PASSPHRASE musí mať aspoň 20 znakov"; exit 1; }

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
export AWS_DEFAULT_REGION=auto AWS_EC2_METADATA_DISABLED=true
# R2 nepodporuje všetky nové kontrolné súčty AWS CLI – posielaj ich iba tam, kde sú povinné.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
export PGCONNECT_TIMEOUT=30
BIN="${PG_BIN:+$PG_BIN/}"

WORK="$(mktemp -d)"
LOG="$WORK/log"
trap 'rm -rf "$WORK"' EXIT

# Spustí príkaz potichu; pri chybe vypíše koniec výstupu bez adries, hesiel a názvov z prostredia.
quiet() {
  local step="$1"; shift
  if ! "$@" >"$LOG" 2>&1; then
    echo "::error::Krok zlyhal: $step"
    tail -n 5 "$LOG" | scrub
    exit 1
  fi
}
scrub() {
  local text host user
  text="$(cat)"
  host="${BACKUP_DB_URL##*@}"; host="${host%%[:/?]*}"
  user="${BACKUP_DB_URL#*://}"; user="${user%%:*}"
  local endpoint_host="${R2_ENDPOINT#*://}"
  for secret in "$BACKUP_DB_URL" "$BACKUP_PASSPHRASE" "$R2_SECRET_ACCESS_KEY" "$R2_ACCESS_KEY_ID" \
    "$R2_ENDPOINT" "${endpoint_host%%/*}" "$R2_BUCKET" "$host" "$user"; do
    [ -z "$secret" ] || text="${text//"$secret"/***}"
  done
  printf '%s\n' "$text" | sed -E 's/[0-9]{1,3}(\.[0-9]{1,3}){3}/***/g'
}
s3() { aws --endpoint-url "$R2_ENDPOINT" "$@"; }
sql() { "${BIN}psql" "$BACKUP_DB_URL" -X -v ON_ERROR_STOP=1 -qAt "$@"; }

# 1. Verzia pg_dump nesmie byť staršia ako server (a obnova čaká rovnakú hlavnú verziu).
quiet "pripojenie k databáze" sql -o "$WORK/server_version" -c "show server_version_num"
SERVER_MAJOR="$(($(cat "$WORK/server_version") / 10000))"
CLIENT_MAJOR="$("${BIN}pg_dump" --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')"
[ "$CLIENT_MAJOR" = "$SERVER_MAJOR" ] || {
  echo "::error::pg_dump $CLIENT_MAJOR nesedí s databázou $SERVER_MAJOR – uprav verziu postgresql-client v db-backup.yml"
  exit 1
}

# 2. Export. Všetky dáta v jednom pg_dump = jeden konzistentný snapshot.
#    Z auth iba tabuľky, ktoré tvoria účet: bez relácií, jednorazových tokenov a logov, aby sa
#    ukradnutou zálohou nedalo prihlásiť. Zoznam je povolený výpočet – nová tabuľka v auth
#    sa sama nezálohuje; tabuľky v public a private áno.
DIR="$WORK/backup"
mkdir "$DIR"
quiet "pg_dump dát" "${BIN}pg_dump" "$BACKUP_DB_URL" --data-only --no-owner --no-privileges \
  -t 'auth.users' -t 'auth.identities' -t 'auth.mfa_factors' \
  -t 'auth.mfa_recovery_code_sets' -t 'auth.mfa_recovery_codes' -t 'auth.webauthn_credentials' \
  -t 'public.*' -t 'private.*' \
  --exclude-table-data='private.rate_limits' \
  --exclude-table-data='private.push_outbox' \
  --exclude-table-data='private.verification_challenges' \
  -f "$DIR/data.sql"
# Záznamy o súboroch sú použiteľné iba v pôvodnom projekte (v novom súbory nie sú) – zvlášť.
quiet "pg_dump záznamov úložiska" "${BIN}pg_dump" "$BACKUP_DB_URL" --data-only --no-owner \
  -t 'storage.objects' -f "$DIR/storage-objects.sql"
# Schéma je iba na porovnanie, pri obnove vzniká z migrácií.
quiet "pg_dump schémy" "${BIN}pg_dump" "$BACKUP_DB_URL" --schema-only --no-owner \
  -n public -n private -f "$DIR/schema.sql"
# Kľúč k odtlačkom zabanovaných e-mailov (Vault ho šifruje kľúčom projektu, pg_dump by nestačil).
quiet "export kľúča" sql -o "$DIR/ban-email-pepper" \
  -c "select decrypted_secret from vault.decrypted_secrets where name = 'ban_email_pepper'"
[ -s "$DIR/ban-email-pepper" ] || { echo "::error::Vo Vaulte chýba ban_email_pepper"; exit 1; }
quiet "verzia migrácií" sql -o "$DIR/migration-version" \
  -c "select max(version) from supabase_migrations.schema_migrations"
[ -s "$DIR/migration-version" ] || { echo "::error::Chýba história migrácií"; exit 1; }

# Počty riadkov priamo z exportu (nie z databázy, tá sa medzitým mení): tabuľka<TAB>počet.
awk '/^COPY /{t=$2; n=0; copying=1; next} copying && /^\\\.$/{print t "\t" n; copying=0; next} copying{n++}' \
  "$DIR/data.sql" > "$DIR/row-counts.tsv"
awk -F '\t' '$1=="auth.users" && $2>0{ok=1} END{exit !ok}' "$DIR/row-counts.tsv" || {
  echo "::error::Záloha neobsahuje žiadne účty – nenahrávam ju"; exit 1; }
printf '%s\n' "${GITHUB_SHA:-local}" > "$DIR/commit"
(cd "$DIR" && sha256sum -- * > "$WORK/SHA256SUMS" && mv "$WORK/SHA256SUMS" .)

# 3. Kompresia a šifrovanie (AES-256, heslo cez popisovač, nie v argumentoch), hneď aj kontrola.
STAMP="$(date -u +%Y%m%d-%H%M)"
FILE="$PREFIX-$STAMP.tar.gz.gpg"
export GNUPGHOME="$WORK/gnupg"
mkdir "$GNUPGHOME"
tar -C "$DIR" -czf "$WORK/plain.tar.gz" .
quiet "šifrovanie" gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --symmetric --cipher-algo AES256 --s2k-digest-algo SHA512 --s2k-count 65011712 \
  -o "$WORK/$FILE" "$WORK/plain.tar.gz" 3<<<"$BACKUP_PASSPHRASE"
quiet "kontrola šifrovania" gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --decrypt -o "$WORK/check.tar.gz" "$WORK/$FILE" 3<<<"$BACKUP_PASSPHRASE"
cmp -s "$WORK/plain.tar.gz" "$WORK/check.tar.gz" || { echo "::error::Dešifrovaná záloha sa nezhoduje"; exit 1; }

# 4. Nahratie a kontrola veľkosti.
quiet "nahratie" s3 s3 cp --only-show-errors "$WORK/$FILE" "s3://$R2_BUCKET/$FILE"
quiet "kontrola nahratia" s3 s3api head-object --bucket "$R2_BUCKET" --key "$FILE" \
  --query ContentLength --output text
[ "$(tr -d '[:space:]' < "$LOG")" = "$(stat -c %s "$WORK/$FILE")" ] || {
  echo "::error::Nahratý súbor má inú veľkosť"; exit 1; }

# 5. Retencia – až po úspešnom nahratí a iba súbory s naším menom. Hodina tolerancie: cron nebeží
#    presne. Zárukou lehoty zo zásad súkromia je lifecycle pravidlo bucketu (docs/zalohy.md).
CUTOFF="$(date -u -d "$RETENTION_DAYS days ago 1 hour" +%Y%m%d%H%M)"
quiet "zoznam záloh" s3 s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$PREFIX-" \
  --query 'Contents[].[Key]' --output text
cp "$LOG" "$WORK/keys"
while read -r key; do
  [[ "$key" =~ $NAME_PATTERN ]] || continue
  taken="${key#"$PREFIX"-}"; taken="${taken%.tar.gz.gpg}"; taken="${taken/-/}"
  if [ "$taken" -lt "$CUTOFF" ]; then
    quiet "mazanie starej zálohy" s3 s3api delete-object --bucket "$R2_BUCKET" --key "$key"
  fi
done < "$WORK/keys"
echo "✓ Záloha je nahratá a overená, staré zálohy sú zmazané."
