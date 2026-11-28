#!/usr/bin/env bash
set -euo pipefail

# verify:types — type-contract tests, in two halves.
#
# Source: packages/<name>/types/source/tsconfig.test-d.json reads ../../src/**.
#
# Published declarations: consumer fixtures import the packages as a consumer
# does, so they resolve through each package's exports to its built dist
# declarations. Each project compiles under consumer-strict options on the
# repo's TypeScript and on 5.9, the oldest TypeScript Animus supports
# (packages/_typescript-5.9 installs it), and pins exact public types: a type
# that widens, erases or overflows (TS2590) fails here.
# Needs a fresh `vp run build:ts`.
#
# Packet contracts: packages/cli/published compiles a fixture against the
# built system declarations and checks that `animus types alias` produces a
# packet that type-checks as the ordinary declarations do, and never
# promotes after a failed producer.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_bun_install

# The bindings' type tests read core through its built declarations, so the
# freshness checks come first.
require_fresh_package_dist core
require_fresh_package_dist react
require_fresh_package_dist effect-ui
require_fresh_package_dist test-ds
require_fresh_package_dist extract

bun check -p packages/core/types/source/tsconfig.test-d.json
bun check -p packages/react/types/source/tsconfig.test-d.json
bun check -p packages/effect-ui/types/source/tsconfig.test-d.json

TS59=packages/_typescript-5.9/node_modules/typescript/bin/tsc
if [ ! -f "$TS59" ]; then
  echo "ERROR: TypeScript 5.9 missing at $TS59. Run: bun install" >&2
  exit 1
fi
case "$(node "$TS59" --version)" in
  "Version 5.9."*) ;;
  *)
    echo "ERROR: $TS59 is $(node "$TS59" --version), not 5.9: packages/_typescript-5.9 must pin typescript 5.9" >&2
    exit 1
    ;;
esac

# check_published <label> <project tsconfig> <package>...
# Compiles the project and reads its file list. Fails when it has errors,
# when a named package resolves to anything but its dist declarations, or
# when a fixture beside the tsconfig is not in the program.
check_published() {
  local label="$1" project="$2"
  shift 2
  local compiler=(node_modules/.bin/tsc)
  [ "$label" = "TS 5.9" ] && compiler=(node "$TS59")
  local listed
  if ! listed=$("${compiler[@]}" -p "$project" --noEmit --listFiles 2>&1); then
    printf '%s\n' "$listed" | grep -v '^/' >&2 || true
    echo "ERROR: published declarations fail $project on $label" >&2
    return 1
  fi
  local failed=0 package fixture
  for package in "$@"; do
    if ! grep -q "/packages/$package/dist/index\.d\.ts$" <<<"$listed"; then
      echo "ERROR: $project on $label did not read packages/$package/dist declarations" >&2
      failed=1
    fi
  done
  if printf '%s\n' "$listed" | grep -E "/packages/[^/]+/src/"; then
    echo "ERROR: $project on $label read package source, not dist" >&2
    failed=1
  fi
  for fixture in "$(dirname "$project")"/*.ts "$(dirname "$project")"/*.tsx; do
    [ -e "$fixture" ] || continue
    if ! grep -q "/$fixture$" <<<"$listed"; then
      echo "ERROR: $project on $label does not compile $fixture" >&2
      failed=1
    fi
  done
  return "$failed"
}

# Each project and compiler runs in parallel; a failure prints its own report.
PROJECTS=(
  "packages/core/types/published/tsconfig.json core"
  "packages/core/types/published/tsconfig.exact.json core"
  "packages/react/types/published/tsconfig.json core react"
  "packages/react/types/published/tsconfig.exact.json core react"
  "packages/react/types/published/scale/tsconfig.json core react"
  "packages/react/types/published/scale/tsconfig.exact.json core react"
  "packages/react/types/published/aliases/tsconfig.json core react"
  "packages/react/types/published/aliases/tsconfig.exact.json core react"
  "packages/effect-ui/types/published/tsconfig.json effect-ui"
  "packages/effect-ui/types/published/tsconfig.exact.json effect-ui"
  "packages/test-ds/types/published/tsconfig.json core react test-ds"
)
REPORTS="$(mktemp -d)"
trap 'rm -rf "$REPORTS"' EXIT
pids=()
run=0
for label in "TS 7" "TS 5.9"; do
  for entry in "${PROJECTS[@]}"; do
    read -r -a args <<<"$entry"
    check_published "$label" "${args[@]}" >"$REPORTS/$run" 2>&1 &
    pids+=("$!")
    run=$((run + 1))
  done
done
status=0
for i in "${!pids[@]}"; do
  if ! wait "${pids[$i]}"; then
    cat "$REPORTS/$i" >&2
    status=1
  fi
done
if ! bunx vp test run packages/cli/published; then
  echo "ERROR: the types alias packet contracts fail (packages/cli/published)" >&2
  status=1
fi
exit "$status"
