#!/usr/bin/env bash
# Nainštaluje postgresql-client-<verzia> z oficiálneho repozitára PGDG (Ubuntu/Debian).
set -euo pipefail
MAJOR="${1:?hlavná verzia PostgreSQL}"
KEYRING=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -fsSL -o "$KEYRING" https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=$KEYRING] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" |
  sudo tee /etc/apt/sources.list.d/pgdg-client.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq "postgresql-client-$MAJOR"
"/usr/lib/postgresql/$MAJOR/bin/pg_dump" --version
