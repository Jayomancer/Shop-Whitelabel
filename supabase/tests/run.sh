#!/usr/bin/env bash
# Applies every migration, in number order, to a throwaway local Postgres and checks the access rules.
# Each file runs twice to prove it is safe to run again.
set -euo pipefail
cd "$(dirname "$0")"
dropdb --if-exists shop_test && createdb shop_test
run() { PGOPTIONS='-c client_min_messages=warning' psql -q -o /dev/null -v ON_ERROR_STOP=1 -d shop_test -f "$1"; }
twice() { for f in "$@"; do run "$f"; run "$f"; done; }
run stub.sql
twice ../migrations/0001_*.sql ../migrations/0002_*.sql
run rules.sql
twice ../migrations/0003_*.sql
run rules2.sql
# Migrations added later run here, in order.
for f in ../migrations/*.sql; do case "$(basename "$f")" in 000[1-3]_*) ;; *) twice "$f" ;; esac; done
echo "All database checks passed."
