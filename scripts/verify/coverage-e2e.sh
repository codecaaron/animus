#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_bun_install

failed=0
recipe=()
if ! require_fresh_napi; then
  failed=1
  recipe+=("vp run build:extractor")
fi
if [ "$failed" -ne 0 ]; then
  recipe_text=""
  for command in "${recipe[@]}"; do
    if [ -n "$recipe_text" ]; then
      recipe_text+=" && "
    fi
    recipe_text+="$command"
  done
  echo "PREPARE: $recipe_text" >&2
  exit 1
fi

RAW_DIR="$ROOT/coverage/e2e/raw"
REPORT_DIR="$ROOT/coverage/e2e"
rm -rf "$RAW_DIR"
mkdir -p "$RAW_DIR"

ANIMUS_BUILD_SOURCEMAP=1 vp run build:ts

export NODE_DISABLE_COMPILE_CACHE=1

NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/next-app#verify:build'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/next-app#verify:assert'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/vite-app#verify:build'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/vite-app#verify:assert'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/showcase#verify:build'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/showcase#verify:assert'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/vinext-app#verify:build'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/vinext-app#verify:assert'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/react-router-app#verify:build'
NODE_V8_COVERAGE="$RAW_DIR" vp run '@animus-ui/react-router-app#verify:assert'

node "$ROOT/scripts/verify/v8-to-lcov.mjs" "$RAW_DIR" "$REPORT_DIR/lcov.info" "$ROOT"

if [ "${ANIMUS_COVERAGE_KEEP_RAW:-0}" != "1" ]; then
  rm -rf "$RAW_DIR"
fi

vp run build:ts

echo "coverage:e2e report written to coverage/e2e/lcov.info"
