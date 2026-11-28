#!/usr/bin/env bash
# scripts/verify/_preconditions.sh
#
# Shared precondition helpers for atomic verify:* tier scripts.
#
# USAGE: this file is SOURCED (not executed) by each caller script:
#   source "$ROOT/scripts/verify/_preconditions.sh"
# The shebang above is for editor/lint tooling only; the file is never
# invoked as an executable.
#
# CONTRACT: callers MUST have `set -euo pipefail` active before sourcing.
# Each `require_*` function returns non-zero on failure AND emits an
# actionable "ERROR: <what>. Run: <fix-command>" line to stderr. Under
# `set -e`, that non-zero return aborts the caller script.
#
# Adding a new helper: follow the `require_<noun>[_<modifier>]` naming
# convention and preserve the "ERROR: ... Run: ..." stderr message shape.
#
# Helper families:
#   require_bun_install, require_fresh_napi, require_fresh_package_dist,
#   require_dir — used by scripts/verify/* tiers.
#   require_cargo_machete — used by Rust hygiene tiers.

# Canonical type-check binary per the typescript-toolchain capability.
# Single source-of-truth: every helper that probes the type-check
# implementation reads this variable. Update in one place when the
# canonical type-check implementation changes.
TYPECHECK_BINARY="${TYPECHECK_BINARY:-tsc}"

require_bun_install() {
  if [ ! -x "node_modules/.bin/$TYPECHECK_BINARY" ]; then
    echo "ERROR: $TYPECHECK_BINARY binary not found at node_modules/.bin/$TYPECHECK_BINARY. Run: bun install" >&2
    return 1
  fi
}

require_fresh_napi() {
  # Resolve the EXACT binary this host's loader executes (design decision D7),
  # never the lexically-first *.node — a foreign-target artifact's timestamp
  # says nothing about the code the host runs. napi-target.ts prints the
  # host-native repo-relative path (or fails loud on an unreleased host).
  local script_dir napi_binary
  script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  napi_binary=$(bun "$script_dir/napi-target.ts" 2>/dev/null || true)
  if [ -z "$napi_binary" ]; then
    echo "ERROR: unsupported host for extractor binary freshness (no released target for this platform/arch/libc). Run: vp run build:extractor" >&2
    return 1
  fi
  if [ ! -f "$napi_binary" ]; then
    echo "ERROR: extractor binary missing. Run: vp run build:extractor" >&2
    return 1
  fi
  # Fail closed: an input find cannot read leaves freshness unknown.
  local newest_input find_status=0
  newest_input=$(find \
    packages/extract/crates/extractor/src \
    packages/extract/crates/extractor/build.rs \
    packages/extract/crates/extractor/Cargo.toml \
    packages/extract/crates/extractor/Cargo.lock \
    packages/extract/crates/extractor/rust-toolchain.toml \
    packages/extract/crates/system-loader/src \
    packages/extract/crates/system-loader/Cargo.toml \
    packages/extract/crates/system-loader/Cargo.lock \
    packages/extract/crates/system-loader/rust-toolchain.toml \
    -type f -newer "$napi_binary" -print -quit) || find_status=$?
  if [ "$find_status" -ne 0 ]; then
    echo "ERROR: could not check the extractor binary's freshness: reading its Rust inputs failed (find exit $find_status). Run: vp run build:extractor" >&2
    return 1
  fi
  if [ -n "$newest_input" ]; then
    echo "ERROR: host extractor binary stale: $napi_binary (Rust input newer: $newest_input). Run: vp run build:extractor" >&2
    return 1
  fi
}

require_fresh_package_dist() {
  local package_ref="$1"
  if [ -z "$package_ref" ]; then
    echo "ERROR: require_fresh_package_dist called without package name" >&2
    return 1
  fi
  local package_dir
  case "$package_ref" in
    */*) package_dir="${package_ref%/}" ;;
    *) package_dir="packages/$package_ref" ;;
  esac
  local package_manifest="$package_dir/package.json"
  if [ ! -f "$package_manifest" ]; then
    echo "ERROR: package manifest missing at $package_manifest" >&2
    return 1
  fi
  local package_name
  package_name=$(bun -e "import { readFileSync } from 'node:fs'; console.log(JSON.parse(readFileSync(process.argv[1], 'utf8')).name ?? '')" "$package_manifest" 2>/dev/null || true)
  if [ -z "$package_name" ]; then
    echo "ERROR: package name missing in $package_manifest" >&2
    return 1
  fi
  local fix_cmd="bun run --filter '$package_name' build:ts"
  # Probe order across every tsdown output flavor; take the first that exists
  # as the key artifact for the freshness comparison:
  #   .mjs — esm output in a package without "type": "module" (e.g. next-plugin
  #          still emits index.mjs alongside its CJS main).
  #   .cjs — cjs output in a package without "type": "module" and platform:node
  #          (extract/pipeline, vite-plugin, next-plugin main — CJS is required
  #          for `attw --profile node16` per release-truth-v1 inc 07).
  #   .js  — esm or cjs output whose extension defaults to .js (system and
  #          properties are both ESM `"type": "module"` — both emit dist/index.js).
  local dist_entry=""
  local candidate
  for candidate in "$package_dir/dist/index.mjs" "$package_dir/dist/index.cjs" "$package_dir/dist/index.js"; do
    if [ -f "$candidate" ]; then
      dist_entry="$candidate"
      break
    fi
  done
  if [ -z "$dist_entry" ]; then
    echo "ERROR: $package_dir/dist/ missing. Run: $fix_cmd" >&2
    return 1
  fi
  local newest_src
  newest_src=$(find "$package_dir/src" \( -name '*.ts' -o -name '*.tsx' \) -newer "$dist_entry" -print -quit 2>/dev/null || true)
  if [ -n "$newest_src" ]; then
    echo "ERROR: $package_dir/dist/ is stale (src newer than dist). Run: $fix_cmd" >&2
    return 1
  fi
}

require_dir() {
  local target_path="$1"
  local fix_cmd="$2"
  if [ ! -d "$target_path" ]; then
    echo "ERROR: $target_path missing. Run: $fix_cmd" >&2
    return 1
  fi
}

require_cargo_machete() {
  if ! command -v cargo-machete >/dev/null 2>&1; then
    echo "ERROR: cargo-machete missing. Run: cargo install cargo-machete" >&2
    return 1
  fi
}
