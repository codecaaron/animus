#!/usr/bin/env bash
set -euo pipefail

# verify:compile — each package's `compile`: `bun check`, which reports the
# errors tsc does, except the showcase on tsc, where bun check types a
# variant's numeric keys as numbers and tsc does not.
# Reads each package's source, and a workspace package it depends on through
# that package's built declarations: react and effect-ui read core's dist/.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_bun_install

exec bun run --filter './packages/*' compile
