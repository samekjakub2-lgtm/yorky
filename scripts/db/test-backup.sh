#!/usr/bin/env bash
# Kolobeh zálohy na vymyslených dátach: export → šifrovanie → S3 → stiahnutie → obnova → porovnanie.
# Potrebuje lokálne S3 (CI: moto_server) a premenné R2_*, BACKUP_PASSPHRASE.
#   scripts/db/test-backup.sh backup   # databáza s migráciami
#   scripts/db/test-backup.sh restore  # úplne prázdna databáza (ako nový projekt v Supabase Cloud)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB_URL="${TEST_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
[[ "$DB_URL" =~ @(127\.0\.0\.1|localhost)[:/] || "$DB_URL" == *"host=/tmp"* ]] || { echo "Iba lokálna databáza"; exit 1; }
[[ "$R2_ENDPOINT" =~ ^http://(127\.0\.0\.1|localhost): ]] || { echo "Iba lokálne S3"; exit 1; }

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=us-east-1
s3() { aws --endpoint-url "$R2_ENDPOINT" "$@"; }
sql() { "${PG_BIN:+$PG_BIN/}psql" "$DB_URL" -X -v ON_ERROR_STOP=1 -qAt "$@"; }
expect() { [ "$2" = "$3" ] || { echo "✗ $1: '$2' namiesto '$3'"; exit 1; }; echo "✓ $1"; }

A=00000000-0000-4000-8000-0000000000a1
B=00000000-0000-4000-8000-0000000000b1
C=00000000-0000-4000-8000-0000000000c1

case "${1:-}" in
backup)
  sql -f "$ROOT/scripts/db/disable-outbound-urls.sql"
  # Obnova musí zvládnuť aj zabanovaný účet, ktorého e-mail trigger pri registrácii odmieta.
  sql <<SQL
begin;
set local session_replication_role = replica;
insert into auth.users (id, email) values
  ('$A', 'a@example.test'), ('$B', 'b@example.test'), ('$C', 'zakazany@example.test');
insert into public.profiles (id, display_name, birth_date, bio) values
  ('$A', 'Účet A', '1990-01-01', E'Riadok 1\nRiadok 2\t\\\\.\n\\\\.'),
  ('$B', 'Účet B', '1991-01-01', null), ('$C', 'Účet C', '1992-01-01', null);
insert into public.likes (liker_id, likee_id) values ('$A', '$B');
insert into public.blocks (blocker_id, blocked_id) values ('$B', '$C');
insert into public.user_consents (user_id, kind, version) values ('$A', 'age_18', '2026-12-01');
insert into private.user_bans (user_id, reason) values ('$C', 'test');
insert into private.banned_email_hashes (email_hash, expires_at)
  values (private.email_hash('zakazany@example.test'), now() + interval '1 year');
commit;
SQL
  s3 s3api create-bucket --bucket "$R2_BUCKET" >/dev/null
  RECENT="yorky-$(date -u -d '13 days ago' +%Y%m%d-%H%M).tar.gz.gpg"
  for key in yorky-20200101-0237.tar.gz.gpg yorky-20200101.txt ine-20200101-0237.tar.gz.gpg "$RECENT"; do
    echo x | s3 s3 cp --only-show-errors - "s3://$R2_BUCKET/$key"
  done
  OUT="$("$ROOT/scripts/db/backup.sh" 2>&1)" || { echo "$OUT"; exit 1; }
  echo "$OUT"
  KEYS="$(s3 s3api list-objects-v2 --bucket "$R2_BUCKET" --query 'Contents[].[Key]' --output text)"
  expect "retencia zmazala starú zálohu" "$(grep -c '^yorky-20200101-0237' <<<"$KEYS" || true)" 0
  expect "retencia nechala 13-dňovú a cudzie súbory" \
    "$(grep -cE "^($RECENT|yorky-20200101\.txt|ine-20200101-0237\.tar\.gz\.gpg)$" <<<"$KEYS")" 3
  expect "log neprezrádza bucket ani adresu" "$(grep -cE "$R2_BUCKET|127\.0\.0\.1|example\.test" <<<"$OUT" || true)" 0

  # Zlyhanie: chyba sa ohlási bez hesla, adresy a mena používateľa z pripojenia.
  if BAD="$(BACKUP_DB_URL='postgresql://tajny_pouzivatel:tajne_heslo@127.0.0.1:1/postgres' "$ROOT/scripts/db/backup.sh" 2>&1)"; then
    echo "✗ nedostupná databáza neskončila chybou"; exit 1
  fi
  expect "chybový výpis je očistený" "$(grep -cE 'tajn|127\.0\.0\.1' <<<"$BAD" || true)" 0
  ;;
restore)
  RESTORE=("$ROOT/scripts/db/restore-backup.sh" --latest)
  "${RESTORE[@]}" --verify
  if BACKUP_PASSPHRASE=nespravne-heslo-nespravne "${RESTORE[@]}" --verify 2>/dev/null; then
    echo "✗ nesprávne heslo prešlo"; exit 1
  fi
  expect "obnova beží bez superusera" \
    "$(sql -c 'select rolsuper from pg_roles where rolname = current_user')" "${EXPECT_SUPERUSER:-f}"
  "${RESTORE[@]}" --db-url "$DB_URL" ${RESTORE_FLAGS---migrate}
  expect "účty" "$(sql -c 'select count(*) from auth.users')" 3
  expect "text s novým riadkom a \\." "$(sql -c "select md5(bio) from public.profiles where id = '$A'")" \
    "$(printf 'Riadok 1\nRiadok 2\t\\.\n\\.' | md5sum | cut -d' ' -f1)"
  expect "kľúč k odtlačkom e-mailov" \
    "$(sql -c "select count(*) from private.banned_email_hashes where email_hash = private.email_hash('zakazany@example.test')")" 1
  expect "zákaz registrácie znova platí" \
    "$(sql -c "insert into auth.users (id, email) values (gen_random_uuid(), 'zakazany@example.test')" 2>&1 | grep -c 'registration not allowed')" 1
  expect "ďalší súhlas dostane nové ID" \
    "$(sql -c "insert into public.user_consents (user_id, kind, version) values ('$B', 'age_18', '2026-12-01') returning id > (select min(id) from public.user_consents)")" t
  expect "produkčné adresy" "$(sql -c "select count(*) from pg_proc where prosrc ~ 'https?://[a-z0-9]+\.supabase\.co'")" 0
  if "${RESTORE[@]}" --db-url "$DB_URL" 2>/dev/null; then echo "✗ obnova prepísala databázu s účtami"; exit 1; fi
  echo "✓ databázu s účtami obnova odmietne"
  ;;
*) echo "Použitie: $0 backup|restore"; exit 1 ;;
esac
