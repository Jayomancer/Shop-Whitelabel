#!/usr/bin/env bash
# Runs the database rules against a throwaway local Postgres database.
set -euo pipefail
cd "$(dirname "$0")"
dropdb --if-exists shop_test && createdb shop_test
for f in stub.sql ../stage1-core.sql ../stage1-core.sql rules.sql; do psql -q -o /dev/null -v ON_ERROR_STOP=1 -d shop_test -f "$f"; done
echo "All database checks passed."
