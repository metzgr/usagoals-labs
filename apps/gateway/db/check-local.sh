#!/bin/sh
# Rehearse with the public staging files and a throwaway local Postgres server.
set -eu
work=$(mktemp -d /tmp/labs-pg.XXXXXXXX)
trap 'pg_ctl -D "$work/cluster" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
initdb -D "$work/cluster" --no-locale -E UTF8 --auth-local=trust --auth-host=reject -U tester >/dev/null
pg_ctl -D "$work/cluster" -l "$work/log" -o "-c listen_addresses='' -c unix_socket_directories=$work" -w start >/dev/null
pnpm exec tsx db/check-local.ts "$work"
