#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
unset RUSTUP_TOOLCHAIN

bun "$ROOT/scripts/verify/rust-policy.ts" source \
  "$ROOT/packages/extract/crates/extractor" \
  "$ROOT/packages/extract/crates/system-loader"

bun "$ROOT/scripts/verify/rust-policy.ts" lints \
  "$ROOT/packages/extract/crates/extractor/Cargo.toml" \
  "$ROOT/packages/extract/crates/system-loader/Cargo.toml"

cd "$ROOT/packages/extract/crates/system-loader"
cargo clippy --workspace --all-targets --all-features -- -D warnings

cd "$ROOT/packages/extract/crates/extractor"
exec cargo clippy --workspace --all-targets --all-features -- -D warnings
