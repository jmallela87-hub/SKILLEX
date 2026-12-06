#!/usr/bin/env bash
# Runs migrations + two-account RLS tests on a throwaway LOCAL PostgreSQL (>=15).
# Usage: PGHOST=/tmp PGPORT=5432 PGUSER=postgres ./supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=skillex_test_$$
psql -qc "create database $DB"
trap 'psql -qc "drop database if exists $DB" >/dev/null' EXIT
cat tests/00_supabase_shim.sql migrations/*.sql | psql -d "$DB" -v ON_ERROR_STOP=1 -q 2>&1 | { grep -v -e wal_level -e HINT || true; }
psql -d "$DB" -v ON_ERROR_STOP=1 -f tests/01_rls_two_accounts.sql 2>&1 | grep -E 'PASS|FAIL|ERROR|ALL DATABASE'
