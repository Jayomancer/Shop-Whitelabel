#!/usr/bin/env bash
# Runs the database rules against a throwaway local Postgres database.
set -euo pipefail
cd "$(dirname "$0")"
dropdb --if-exists shop_test && createdb shop_test
run() { PGOPTIONS='-c client_min_messages=warning' psql -q -o /dev/null -v ON_ERROR_STOP=1 -d shop_test -f "$1"; }
for f in stub.sql ../stage1-core.sql ../stage1-core.sql ../storage.sql rules.sql ../stage2-all-features.sql ../stage2-all-features.sql rules2.sql; do run "$f"; done
echo "All database checks passed."
