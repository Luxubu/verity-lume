#!/usr/bin/env bash
# verity-lume's tests: the Lume code's own tests, the web app built, and the
# whole service — API and web app — asked by its own client and compared
# with tests/check.expected; then requests sent at the same moment, compared
# with tests/race.expected. Needs the PostgreSQL LUME_PG_URL names, or the
# one in Docker on 127.0.0.1:5440. It loads the test records afresh into the
# schema `mdm`, as `lume run -- load` does.
#
#   scripts/test.sh            compare
#   scripts/test.sh --update   record what it gives now
set -u
cd "$(dirname "$0")/.." || exit 1
export LUME_PG_URL="${LUME_PG_URL:-postgresql://lume:lume@127.0.0.1:5440/lume}"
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
