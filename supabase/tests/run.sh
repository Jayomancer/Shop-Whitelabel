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
twice ../migrations/0004_*.sql
run rules3.sql
twice ../migrations/0005_*.sql
run rules4.sql
twice ../migrations/0006_*.sql
run rules5.sql
twice ../migrations/0007_*.sql
run rules6.sql
twice ../migrations/0008_*.sql
run rules7.sql
twice ../migrations/0009_*.sql
run rules8.sql
# Add each new migration (and its checks) above this line.
echo "All database checks passed."
