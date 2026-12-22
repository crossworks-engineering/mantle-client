#!/usr/bin/env bash
set -euo pipefail
#
# run-local.sh — run the Playwright suite against a brain, with the owner UI
# from THIS checkout in front of it.
#
# WHAT CHANGED, AND WHY IT HAD TO. This script used to boot a whole hermetic
# stack: throwaway Postgres and MinIO in Docker, `@mantle/db` migrations,
# pg-boss, and the server app on :3900. None of that lives here any more. The
# repo split moved the server, the database package and infra/ to the mantle
# repo, so the old script referenced four paths that do not exist and could not
# run at all — which is why 117 tests sat unrunnable rather than merely
# failing.
#
# jackdaw is the CLIENT. It cannot boot a brain, so it POINTS AT one: you bring
# the brain, this brings the owner UI and the browser.
#
# Usage:
#   E2E_SERVER_URL=https://brain.example e2e/scripts/run-local.sh
#   E2E_SERVER_URL=… e2e/scripts/run-local.sh up     # client only, for iterating
#   E2E_SERVER_URL=… e2e/scripts/run-local.sh test   # suite against an `up`'d client
#                    e2e/scripts/run-local.sh down   # stop the client
#
# Credentials default to the e2e owner (see e2e/lib/env.ts); override with
# E2E_EMAIL / E2E_PASSWORD. On a brain with no owner yet, the suite's
# global-setup creates one through the real signup + onboarding path.
#
# ⚠ The suite CREATES AND DELETES CONTENT on whatever brain you point it at.
# Point it at a throwaway one, never at a brain anyone relies on.

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"

client_port="${E2E_CLIENT_PORT:-3901}"
# The owner UI's own log and pid live OUTSIDE the checkout, one dir per port.
# Every request the dev server answers appends to its log, and turbopack.root
# (client/web/next.config.ts) is this checkout's root. Under Next 16.4.0 a copy
# with no .git, after a full suite, rebuilt on each write to e2e/.artifacts/
# client.log and reloaded the page, which made another request: /draw/<id>
# reloaded about eight times a second and never settled. Out here no write of
# ours can feed that loop, whatever the Next version.
run_dir="${TMPDIR:-/tmp}"
run_dir="${run_dir%/}/jackdaw-e2e-$client_port"
client_pid_file="$run_dir/client.pid"
client_log="$run_dir/client.log"
client_url="http://localhost:$client_port"

require_brain() {
  if [ -z "${E2E_SERVER_URL:-}" ]; then
    cat >&2 <<'EOF'
✗ E2E_SERVER_URL is not set.

  This repo is the client: it has no server workspace and no database, so it
  cannot start a brain for you. Point it at one that is already running:

      E2E_SERVER_URL=https://brain.example e2e/scripts/run-local.sh

  The suite creates and deletes content, so use a throwaway brain.
EOF
    return 1
  fi
  # Strip any trailing slash so the URL matches what lib/env.ts normalises to.
  E2E_SERVER_URL="${E2E_SERVER_URL%/}"
}

up() {
  require_brain
  mkdir -p "$run_dir"

  # Reach the brain BEFORE starting anything. Without this the only symptom of
  # a wrong or unreachable URL is global-setup failing several minutes later,
  # with the client already up and its log to wade through.
  echo "→ checking the brain at $E2E_SERVER_URL"
  if ! curl -sf --max-time 15 "$E2E_SERVER_URL/api/version" >/dev/null; then
    echo "✗ no answer from $E2E_SERVER_URL/api/version — is the brain up, and the URL right?" >&2
    return 1
  fi

  echo "→ owner UI on :$client_port against that brain (log: $client_log)"
  # Next 16 permits only ONE dev server per project DIRECTORY — not per port.
  # A `bun run dev` stack holding client/web therefore makes this one exit at once,
  # and the only symptom is the useless 120s "did not become ready" below, with
  # the real reason ("Another next dev server is already running") buried in the
  # client log. Fail fast and name the process instead.
  #
  # Matched by CWD, not by process name, so a `next dev` for an unrelated
  # project doesn't trip it. Needs /proc; where that's absent we skip the check
  # rather than guess (fail open — worst case is the old 120s timeout).
  if [ -d /proc ]; then
    for pid in $(pgrep -f 'next dev' 2>/dev/null); do
      cwd="$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)"
      if [ "$cwd" = "$root/client/web" ]; then
        echo "✗ a 'next dev' server (PID $pid) is already running in client/web." >&2
        echo "  Next allows only one per project dir, so the e2e client cannot start." >&2
        echo "  Stop your dev stack first (e.g. kill -TERM -\$(ps -o pgid= -p $pid | tr -d ' '))." >&2
        return 1
      fi
    done
  fi

  # A stale client from an interrupted run holds the port and answers with the
  # WRONG brain — sweep it before starting.
  fuser -k "$client_port/tcp" 2>/dev/null && sleep 1 || true

  # Explicit env so a stray client/web/.env.local (which `next dev` always
  # loads, and which may point at a different brain) cannot decide which brain
  # the run tests. Explicit process env beats .env.local in Next.
  #
  # setsid gives the bun→next chain its own process GROUP so teardown can kill
  # the whole tree; killing just the bun wrapper leaves next alive, which is
  # the stale-port failure mode above.
  ( setsid env \
      PORT="$client_port" \
      MANTLE_SERVER_ORIGIN="$E2E_SERVER_URL" \
      NODE_ENV=development \
      bun run --cwd client/web dev >"$client_log" 2>&1 & echo $! >"$client_pid_file" )

  for i in $(seq 1 120); do
    # /env.js, not /: it is the route that proves the runtime config the split
    # topology depends on is actually being served, and it needs no session.
    if curl -sf "$client_url/env.js" >/dev/null 2>&1; then
      echo "→ owner UI ready at $client_url"
      warm
      return 0
    fi
    sleep 1
  done
  echo "✗ the owner UI did not become ready in 120s — tail of $client_log:" >&2
  tail -30 "$client_log" >&2
  return 1
}

# Compile every screen once before the suite runs. `next dev` compiles a route
# the first time it is asked for, and a spec that lands on a cold route races
# that compile: the page snapshot of such a failure shows Next's "Compiling"
# badge, and the same spec passes on the next run. Seen as one or two
# different failures per full run (a MasterDetail width that did not come back
# after a reload, a ToggleGroup not yet on screen), never the same one twice.
# GET only, no session; the routes are derived from client/web/app so a
# new screen is warmed without a list to keep. E2E_WARM=0 skips it.
#
# The screens of one item too (/events/[id], /contacts/[id]): each is a route
# of its own, and a spec that opened the first item of a kind waited for its
# compile (about 5 s on a GitHub runner, as long as expect waits), so
# contacts.spec.ts and events.spec.ts failed on the first try and passed on
# the retry. A `[param]` is asked as `_`, the placeholder the static build
# exports (client/web/lib/static-param.ts); no item has to exist for the
# route to compile.
warm() {
  [ "${E2E_WARM:-1}" = "0" ] && return 0
  local routes n=0
  routes="$(cd "$root/client/web/app" && find . -name page.tsx \
    | sed -e 's#/page\.tsx$##' -e 's#^\.##' -e 's#/([^/]*)##g' -e 's#\[[^]]*\]#_#g' -e 's#^$#/#' \
    | sort -u)"
  echo "→ compiling $(echo "$routes" | wc -l | tr -d ' ') screens before the suite (E2E_WARM=0 skips)"
  for r in $routes; do
    curl -s -o /dev/null --max-time 120 "$client_url$r" && n=$((n + 1))
  done
  echo "→ warmed $n screens"
}

run_tests() {
  require_brain
  # SPLIT ONLY, and that is not a limitation being papered over: the owner UI
  # here runs on its own origin in front of a brain on another, which IS the
  # split topology. The `same-origin` project means one origin serving both,
  # which this repo cannot produce locally — run `bun run --cwd e2e e2e:same`
  # against a box deployed that way if you need it.
  E2E_SERVER_URL="$E2E_SERVER_URL" \
  E2E_CLIENT_URL="${E2E_CLIENT_URL:-$client_url}" \
    bun run --cwd e2e e2e:split
}

down() {
  if [ -f "$client_pid_file" ]; then
    # Negative pid = the whole process group (see setsid in up()).
    kill -- "-$(cat "$client_pid_file")" 2>/dev/null || kill "$(cat "$client_pid_file")" 2>/dev/null || true
    rm -f "$client_pid_file"
  fi
  fuser -k "$client_port/tcp" 2>/dev/null || true
}

case "${1:-run}" in
  up) up ;;
  test) run_tests ;;
  down) down ;;
  run)
    trap down EXIT
    up
    run_tests
    ;;
  *)
    echo "usage: $0 [run|up|test|down]" >&2
    exit 1
    ;;
esac
