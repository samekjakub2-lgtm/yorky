#!/usr/bin/env bash
# E2E prihlásenej časti: lokálny Supabase (Docker) + produkčný build appky + Playwright.
# Kľúče si vygeneruje lokálny Supabase; žiadne tajomstvo ani produkčná adresa nie je potrebná.
set -euo pipefail
cd "$(dirname "$0")/../.."

SERVICES_OFF=studio,imgproxy,logflare,vector,supavisor,postgres-meta
npx supabase start -x "$SERVICES_OFF" >/dev/null

STATUS="$(npx supabase status -o env 2>/dev/null)"
value() { sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}\$/\1/p" <<<"$STATUS" | head -1; }
first() { for name in "$@"; do v="$(value "$name")"; if [ -n "$v" ]; then echo "$v"; return; fi; done; echo "V 'supabase status' chýba: $*" >&2; exit 1; }

NEXT_PUBLIC_SUPABASE_URL="$(first API_URL)"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(first PUBLISHABLE_KEY ANON_KEY)"
SUPABASE_SECRET_KEY="$(first SECRET_KEY SERVICE_ROLE_KEY)"
E2E_DATABASE_URL="$(first DB_URL)"
E2E_MAIL_URL="$(first MAILPIT_URL INBUCKET_URL)"
HEALTHCHECK_TOKEN="$(openssl rand -hex 32)"
export NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY \
  E2E_DATABASE_URL E2E_MAIL_URL HEALTHCHECK_TOKEN

case "$NEXT_PUBLIC_SUPABASE_URL $E2E_DATABASE_URL" in
  *supabase.co*) echo "Toto nie je lokálny Supabase – končím." >&2; exit 1 ;;
esac
psql "$E2E_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f scripts/db/disable-outbound-urls.sql

npm run build
npx playwright test --config playwright.app.config.ts "$@"
