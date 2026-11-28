#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
source "$ROOT/scripts/verify/_preconditions.sh"

require_cargo_machete

for crate in system-loader extractor; do
  (cd "$ROOT/packages/extract/crates/$crate" \
    && cargo metadata --no-deps --format-version 1) \
    | bun "$ROOT/scripts/verify/rust-policy.ts" metadata
done

cd "$ROOT/packages/extract/crates/system-loader"
cargo machete

cd "$ROOT/packages/extract/crates/extractor"
exec cargo machete
