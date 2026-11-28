#!/usr/bin/env bash

TYPECHECK_BINARY="${TYPECHECK_BINARY:-tsc}"

require_bun_install() {
  if [ ! -x "node_modules/.bin/$TYPECHECK_BINARY" ]; then
    echo "ERROR: $TYPECHECK_BINARY binary not found at node_modules/.bin/$TYPECHECK_BINARY. Run: bun install" >&2
    return 1
  fi
}

require_fresh_napi() {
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
  local crate_dir=packages/extract/crates/extractor
  local rust_inputs=() rust_input
  while IFS= read -r rust_input; do
    case "$rust_input" in
      ../*) rust_inputs+=("packages/extract/crates/${rust_input#../}") ;;
      *) rust_inputs+=("$crate_dir/$rust_input") ;;
    esac
  done < <(awk '/^const INPUTS/ { listing = 1 } listing { print } listing && /\];/ { exit }' "$crate_dir/build.rs" 2>/dev/null | grep -o '"[^"]*"' | tr -d '"')
  if [ "${#rust_inputs[@]}" -eq 0 ]; then
    echo "ERROR: could not check the extractor binary's freshness: no INPUTS list in $crate_dir/build.rs. Run: vp run build:extractor" >&2
    return 1
  fi
  local newest_input find_status=0
  newest_input=$(find "${rust_inputs[@]}" -type f -newer "$napi_binary" -print -quit) || find_status=$?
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
  local source_listing
  if ! source_listing=$(bun -e "
    import { existsSync, readFileSync } from 'node:fs';
    import { dirname, join, relative, resolve } from 'node:path';
    const packageDir = resolve(process.argv[1]);
    let config = join(packageDir, 'tsconfig.build.json');
    if (!existsSync(config)) config = join(packageDir, 'tsconfig.json');
    let include;
    while (existsSync(config) && !relative(packageDir, config).startsWith('..')) {
      const parsed = JSON.parse(readFileSync(config, 'utf8'));
      if (parsed.include) { include = parsed.include; break; }
      if (!parsed.extends) break;
      config = resolve(dirname(config), parsed.extends);
    }
    const roots = new Set((include ?? []).map((pattern) => pattern.replace(/^\.\//, '').split('/')[0]));
    if (roots.size === 0) { console.error('no include in its tsconfig.build.json or tsconfig.json'); process.exit(1); }
    console.log([...roots].join('\n'));
  " "$package_dir" 2>&1); then
    echo "ERROR: could not read the source directories of $package_dir: $source_listing" >&2
    return 1
  fi
  local source_paths=() source_root
  while IFS= read -r source_root; do
    if [ ! -e "$package_dir/$source_root" ]; then
      echo "ERROR: $package_dir/$source_root, a source directory its tsconfig includes, is missing" >&2
      return 1
    fi
    source_paths+=("$package_dir/$source_root")
  done <<< "$source_listing"
  local fix_cmd="bun run --filter '$package_name' build:ts"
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
  local newest_src find_status=0
  newest_src=$(find "${source_paths[@]}" \( -name '*.ts' -o -name '*.tsx' \) -newer "$dist_entry" -print -quit) || find_status=$?
  if [ "$find_status" -ne 0 ]; then
    echo "ERROR: could not check $package_dir/dist/ freshness: reading ${source_paths[*]} failed (find exit $find_status). Run: $fix_cmd" >&2
    return 1
  fi
  if [ -n "$newest_src" ]; then
    echo "ERROR: $package_dir/dist/ is stale (source newer than dist: $newest_src). Run: $fix_cmd" >&2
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
