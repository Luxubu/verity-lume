#!/usr/bin/env bash
# verity-lume's tests: the Lume code's own tests, the web app built, and the
# whole service — API and web app — asked by its own client and compared
# with tests/check.expected; then requests sent at the same moment, compared
# with tests/race.expected. It loads the test records afresh, so it uses a
# database of its own, never LUME_PG_URL's: VERITY_TEST_PG_URL's, or
# verity_lume_test in the Docker PostgreSQL on 127.0.0.1:5440, made there if
# it is missing. A database that holds anyone else's records is refused.
#
#   scripts/test.sh            compare
#   scripts/test.sh --update   record what it gives now
set -u
cd "$(dirname "$0")/.." || exit 1
if [ -z "${VERITY_TEST_PG_URL:-}" ]; then
  VERITY_TEST_PG_URL=postgresql://lume:lume@127.0.0.1:5440/verity_lume_test
  there=$(docker exec lume-postgres psql -U lume -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'verity_lume_test'" 2>/dev/null) || {
    echo "set VERITY_TEST_PG_URL to a database for the tests, or start the Docker PostgreSQL the README describes (lume-postgres)"; exit 1
  }
  [ "$there" = 1 ] || docker exec lume-postgres createdb -U lume verity_lume_test || exit 1
fi
export LUME_PG_URL="$VERITY_TEST_PG_URL"
fail=0

echo "== lume test"
lume test 2>/dev/null | tail -1 || fail=1
lume test >/dev/null 2>&1 || { echo "lume test failed"; fail=1; }

echo "== the web app"
(cd frontend && npm run build >/tmp/verity-lume-build.log 2>&1) && echo "built frontend/dist" || { echo "the build failed: /tmp/verity-lume-build.log"; fail=1; }

echo "== the service"
got=$(lume run -- check 2>/tmp/verity-lume-check.log)
if [ $? -ne 0 ]; then
  echo "the check did not run: /tmp/verity-lume-check.log"; tail -5 /tmp/verity-lume-check.log; exit 1
fi
if [ "${1:-}" = "--update" ]; then
  printf '%s\n' "$got" > tests/check.expected
  echo "recorded tests/check.expected"
elif diff <(printf '%s\n' "$got") tests/check.expected; then
  echo "as recorded"
else
  echo "differs from tests/check.expected"; fail=1
fi

echo "== many at once"
got=$(lume run -- race 2>/tmp/verity-lume-race.log)
if [ $? -ne 0 ]; then
  echo "the race test did not run: /tmp/verity-lume-race.log"; tail -5 /tmp/verity-lume-race.log; exit 1
fi
if [ "${1:-}" = "--update" ]; then
  printf '%s\n' "$got" > tests/race.expected
  echo "recorded tests/race.expected"
elif diff <(printf '%s\n' "$got") tests/race.expected; then
  echo "as recorded"
else
  echo "differs from tests/race.expected"; fail=1
fi
exit $fail
