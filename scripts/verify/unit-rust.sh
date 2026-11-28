#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
unset RUSTUP_TOOLCHAIN

cd "$ROOT/packages/extract/crates/system-loader"
cargo test --lib

cd "$ROOT/packages/extract/crates/extractor"
exec cargo test --lib
