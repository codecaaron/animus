#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_bun_install

APP_DIR="${1:?usage: tsc-consumer.sh <app dir, e.g. e2e/vite-app>}"
if [ ! -f "$APP_DIR/tsconfig.json" ]; then
  echo "ERROR: $APP_DIR/tsconfig.json missing" >&2
  exit 1
fi

exec node_modules/.bin/tsc -p "$APP_DIR/tsconfig.json" --noEmit
