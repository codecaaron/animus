#!/usr/bin/env bash
set -euo pipefail

# verify:packed — pack all publishable packages once, as the release does, or
# consume a supplied immutable tarball directory; check every tarball is at
# --release-version, lint those exact files, install into an isolated
# non-workspace consumer, prove ESM/CJS loading, published declarations (stable
# TypeScript), the extraction engine, Vite + Next production builds, then run
# repo-side positional assertions.
# Fail-loud contract per root CLAUDE.md: name the missing artifact and the
# repairing command; never rebuild silently.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/verify/_preconditions.sh"

PKGS=(properties core react effect-ui extract layergate vite-plugin next-plugin cli unplugin)
require_bun_install

# Every tarball must carry this version: the release passes its tag's,
# verify:packed passes a placeholder no package has.
RELEASE_VERSION=
RESOLVE_ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --release-version)
      RELEASE_VERSION="${2:-}"
      shift 2 || shift
      ;;
    *)
      RESOLVE_ARGS+=("$1")
      shift
      ;;
  esac
done
if [ -z "$RELEASE_VERSION" ]; then
  echo "ERROR: --release-version <version> is required. Run: vp run verify:packed" >&2
  exit 1
fi
RESOLUTION=$(bun scripts/verify/packed-graph.ts resolve ${RESOLVE_ARGS[@]+"${RESOLVE_ARGS[@]}"})
MODE=$(printf '%s\n' "$RESOLUTION" | awk -F '\t' '$1 == "mode" { print $2 }')

require_fresh_package_dist _assertions
if [ "$MODE" = local ]; then
  require_fresh_napi
  for p in "${PKGS[@]}"; do require_fresh_package_dist "$p"; done
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm missing. Run: install Node per .tool-versions" >&2
  exit 1
fi
if [ ! -x node_modules/.bin/publint ] || [ ! -x node_modules/.bin/attw ]; then
  echo "ERROR: publint/attw missing. Run: bun install" >&2
  exit 1
fi

STAGING="$ROOT/e2e/packed-app/.staging"
rm -rf "$STAGING"
mkdir -p "$STAGING/tarballs"

# ── 1. Resolve one tarball set at the release version ────────────
# Locally, pack the way the release does: rewrite the manifests with
# set-release-version.sh, then `bun pm pack` each package. The rewrite runs
# on a copy of each package's published files, so the workspace keeps its
# versions; a `workspace:*` that escapes it fails the pack or the check
# below (v0.1.33 shipped nothing over an escaped peer).
if [ "$MODE" = local ]; then
  RELEASE_TREE="$STAGING/release-tree"
  for p in "${PKGS[@]}"; do
    mkdir -p "$RELEASE_TREE/packages/$p"
    cp "packages/$p/package.json" "$RELEASE_TREE/packages/$p/"
    for doc in "packages/$p"/README* "packages/$p"/LICENSE*; do
      if [ -e "$doc" ]; then cp "$doc" "$RELEASE_TREE/packages/$p/"; fi
    done
    while IFS= read -r pattern; do
      for match in "packages/$p"/$pattern; do
        [ -e "$match" ] || continue
        rel=${match#"packages/$p/"}
        mkdir -p "$RELEASE_TREE/packages/$p/$(dirname "$rel")"
        cp -R "$match" "$RELEASE_TREE/packages/$p/$rel"
      done
    done < <(jq -r '.files[]' "packages/$p/package.json")
  done
  bash scripts/set-release-version.sh "$RELEASE_VERSION" "$RELEASE_TREE" >/dev/null
  for p in "${PKGS[@]}"; do
    if grep -q '"workspace:' "$RELEASE_TREE/packages/$p/package.json"; then
      echo "ERROR: set-release-version.sh left a workspace: specifier in @animus-ui/$p. Run: pin that block in scripts/set-release-version.sh" >&2
      exit 1
    fi
    (cd "$RELEASE_TREE/packages/$p" && bun pm pack --destination "$STAGING/tarballs" >/dev/null)
  done
  # Normalize to the version-stable names the template's file: paths expect.
  for p in "${PKGS[@]}"; do
    src="$STAGING/tarballs/animus-ui-$p-$RELEASE_VERSION.tgz"
    if [ ! -f "$src" ]; then
      echo "ERROR: tarball for @animus-ui/$p not produced. Run: cd packages/$p && bun pm pack" >&2
      exit 1
    fi
    mv "$src" "$STAGING/tarballs/animus-ui-$p.tgz"
  done
  rm -rf "$RELEASE_TREE"
  echo "[verify:packed] packed ${#PKGS[@]} tarballs once, as the release does, at $RELEASE_VERSION"
else
  for p in "${PKGS[@]}"; do
    src=$(printf '%s\n' "$RESOLUTION" | awk -F '\t' -v package="@animus-ui/$p" '$1 == "tarball" && $2 == package { print $3 }')
    cp "$src" "$STAGING/tarballs/animus-ui-$p.tgz"
  done
  echo "[verify:packed] using supplied immutable tarballs"
fi

for f in "$STAGING"/tarballs/*.tgz; do
  manifest=$(tar -xzOf "$f" package/package.json)
  if grep -q '"workspace:' <<<"$manifest"; then
    echo "ERROR: $(basename "$f") retains a workspace: specifier." >&2
    exit 1
  fi
done
bun scripts/verify/packed-graph.ts release "$RELEASE_VERSION" "$STAGING"/tarballs/*.tgz
echo "[verify:packed] every package and internal edge is at $RELEASE_VERSION"

# ── 2. Tarball lint: export-map + type-resolution ──────────────────
for p in "${PKGS[@]}"; do
  echo "[verify:packed] publint @animus-ui/$p"
  bunx publint --strict "$STAGING/tarballs/animus-ui-$p.tgz"
done
# Supported type-resolution matrix:
# node16 profile for CJS/dual surfaces; esm-only for the ESM-only packages
# (properties, core, react, effect-ui — require() of these is explicitly unsupported).
# node10 is out of contract.
# NOTE: always invoke attw with repo-root cwd — bunx from elsewhere can
# fetch the unrelated "attw" placeholder package (dependency confusion).
for p in "${PKGS[@]}"; do
  case "$p" in
    properties|core|react|effect-ui)
      # Bounded DEF-5 gate (guardrail G6, replaces the broad rule-wide attw
      # allowlist that ignored every internal resolution error). These packages
      # ship bundled declarations whose imports name their files, so the DEF-5
      # set is empty. attw runs with NO ignored rule and its JSON is checked
      # against that exact set: a new resolution error, an obsolete one, or any
      # other esm-only-visible problem fails closed. See scripts/verify/attw-def5.ts.
      echo "[verify:packed] attw @animus-ui/$p (--profile esm-only, bounded DEF-5 gate)"
      # attw JSON exceeds the 64KiB command-substitution/pipe cap for core, so
      # stage it to a file (no truncation) and feed it to the validator on stdin.
      # attw exits non-zero on findings (|| true); the validator owns the verdict.
      attw_out="$STAGING/attw-$p.json"
      bunx attw "$STAGING/tarballs/animus-ui-$p.tgz" \
        --profile esm-only -f json >"$attw_out" 2>/dev/null || true
      bun scripts/verify/attw-def5.ts check "@animus-ui/$p" <"$attw_out"
      ;;
    *)
      echo "[verify:packed] attw @animus-ui/$p (--profile node16)"
      bunx attw --profile node16 "$STAGING/tarballs/animus-ui-$p.tgz"
      ;;
  esac
done

# ── 3. Isolated install from the committed template ────────────────
cp e2e/packed-app/package.json e2e/packed-app/tsconfig.json \
   e2e/packed-app/tsconfig.strict.json \
   e2e/packed-app/vite.config.ts e2e/packed-app/next.config.ts \
   e2e/packed-app/index.html "$STAGING/"
cp -R e2e/packed-app/src e2e/packed-app/app "$STAGING/"
# Optional deps stay installed: third-party natives (lightningcss) ship
# their binaries as optionalDependencies. extract ships its own native
# binary inside its tarball.
(cd "$STAGING" && npm install --no-audit --no-fund --loglevel=error)
echo "[verify:packed] npm install complete"

# ── 4. Recursive workspace-leakage + version assertions ─────────────
bun scripts/verify/packed-graph.ts installed "$STAGING" "$STAGING"/tarballs/*.tgz
echo "[verify:packed] recursive installed package graph ok"

# ── 5. Load proof: ESM + CJS + the engine ───────────────────────────
(cd "$STAGING" && node --input-type=module -e "
  for (const p of ['@animus-ui/properties','@animus-ui/react','@animus-ui/core','@animus-ui/effect-ui','@animus-ui/effect-ui/runtime','@animus-ui/effect-ui/appearance','@animus-ui/effect-ui/kit','@animus-ui/vite-plugin','@animus-ui/next-plugin','@animus-ui/extract','@animus-ui/unplugin','@animus-ui/unplugin/rollup','@animus-ui/layergate','@animus-ui/layergate/vite']) {
    const m = await import(p);
    if (!m || Object.keys(m).length === 0) throw new Error('empty ESM module: ' + p);
  }
  console.log('[verify:packed] ESM load ok');
")
(cd "$STAGING" && node -e "
  // The root entry is the extractor surface.
  const root = require('@animus-ui/extract');
  if (typeof root.ExtractEngine !== 'function') throw new Error('root entry: ExtractEngine missing from packed install');
  console.log('[verify:packed] CJS root engine ok');
")

# ── 6. Published-declaration type-check (stable TypeScript) ─────────
# Two passes, one boundary. The strict pass (tsconfig.strict.json,
# skipLibCheck:false) proves OUR published declarations under stable TS over
# every template file except next.config.ts; the full-template pass runs the
# posture every real Next consumer must use (tsconfig.json, skipLibCheck:true
# — Next mandates it) and covers the withAnimus usage surface.
# next.config.ts cannot join the strict pass: @animus-ui/next-plugin's
# declared contract type-imports next/dist/server/config-shared (the
# next-owned NextConfig/TurbopackOptions authorities), and Next's internal
# d.ts are not strict-lib-clean by upstream design (unresolvable template
# placeholders like VAR_MODULE_GLOBAL_ERROR, React-19-only types under
# React 18). The template also exact-pins its type graph (next, react×2,
# @types/react×2, typescript) to the workspace-locked versions — the staging
# installs without a lockfile, so unpinned type-graph deps would let registry
# drift move what these passes check.
(cd "$STAGING" && ./node_modules/.bin/tsc -p tsconfig.strict.json --noEmit)
(cd "$STAGING" && ./node_modules/.bin/tsc -p tsconfig.json --noEmit)
echo "[verify:packed] stable-TS declaration check ok"

# ── 7. Consumer builds ──────────────────────────────────────────────
(cd "$STAGING" && npm run build:vite)
(cd "$STAGING" && npm run build:next)

# ── 8. Outside-repository Svelte + resolver-only runtime proof ──────
# A workspace build can resolve React from the repository root even when the
# consumer forgot to declare it. Stage two independent consumers under the OS
# temp root instead, where no ancestor workspace node_modules can mask the
# published dependency graph: one resolver-only production consumer and one
# complete Svelte authoring/build consumer.
RESOLVER_STAGING=$(mktemp -d "${TMPDIR:-/tmp}/animus-svelte-resolver-only.XXXXXX")
SVELTE_STAGING=$(mktemp -d "${TMPDIR:-/tmp}/animus-svelte-packed.XXXXXX")
for OUTSIDE_STAGING in "$RESOLVER_STAGING" "$SVELTE_STAGING"; do
case "$OUTSIDE_STAGING" in
  "$ROOT"|"$ROOT"/*)
    echo "ERROR: Svelte packed staging must be outside the repository: $OUTSIDE_STAGING" >&2
    exit 1
    ;;
esac
done
cleanup_svelte_staging() {
  rm -rf "$RESOLVER_STAGING"
  rm -rf "$SVELTE_STAGING"
}
trap cleanup_svelte_staging EXIT

mkdir -p "$RESOLVER_STAGING/tarballs"
cp "$STAGING"/tarballs/animus-ui-{properties,core}.tgz \
  "$RESOLVER_STAGING/tarballs/"
cp e2e/svelte-app/resolver-only.package.json "$RESOLVER_STAGING/package.json"

mkdir -p "$SVELTE_STAGING/tarballs"
cp "$STAGING"/tarballs/animus-ui-{properties,core,extract,vite-plugin}.tgz \
  "$SVELTE_STAGING/tarballs/"
cp e2e/svelte-app/index.html e2e/svelte-app/vite.config.ts \
  "$SVELTE_STAGING/"
cp -R e2e/svelte-app/src "$SVELTE_STAGING/"
cp e2e/svelte-app/packed.package.json "$SVELTE_STAGING/package.json"
cp e2e/svelte-app/packed.tsconfig.json "$SVELTE_STAGING/tsconfig.json"

# Phase 1: resolver-only production graph. Its committed manifest has no React
# or development tooling, so a plain install proves the published resolver
# subpath is independently loadable.
(cd "$RESOLVER_STAGING" && npm install --no-audit --no-fund --loglevel=error)

(cd "$RESOLVER_STAGING" && node --input-type=module - "$RESOLVER_STAGING" <<'NODE'
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
for (const field of [
  'dependencies',
  'peerDependencies',
  'optionalDependencies',
]) {
  if (manifest[field]?.react != null) {
    throw new Error(`packed Svelte manifest declares runtime React in ${field}`);
  }
}

for (let ancestor = root; ; ancestor = dirname(ancestor)) {
  if (existsSync(join(ancestor, 'node_modules', 'react'))) {
    throw new Error(`React is present beneath ancestor ${ancestor}`);
  }
  const parent = dirname(ancestor);
  if (parent === ancestor) break;
}

const requireFromConsumer = createRequire(join(root, 'package.json'));
try {
  requireFromConsumer.resolve('react');
  throw new Error('React unexpectedly resolves from packed Svelte consumer');
} catch (error) {
  if (error?.code !== 'MODULE_NOT_FOUND') throw error;
}

const resolverEntry = requireFromConsumer.resolve(
  '@animus-ui/core/class-resolver'
);
const resolverRuntime = await import(
  pathToFileURL(resolverEntry).href
);
if (typeof resolverRuntime.createClassResolver !== 'function') {
  throw new Error('packed class-resolver entry has no createClassResolver');
}

// Bare specifiers resolve from this install, where the script runs, through
// Node's own reading of the packed manifest's exports.
const coreRuntime = await import('@animus-ui/core');
if (typeof coreRuntime.createSystem !== 'function') {
  throw new Error('packed core entry has no createSystem');
}
const sealedCore = coreRuntime.createSystem().build().seal();
if (typeof sealedCore.toConfig !== 'function') {
  throw new Error('packed core createSystem().build().seal() missing toConfig');
}

for (const entry of [
  '@animus-ui/core/runtime',
  '@animus-ui/core/binding',
  '@animus-ui/core/groups',
  '@animus-ui/core/appearance',
  '@animus-ui/core/appearance/controller',
  '@animus-ui/core/appearance/svelte',
  '@animus-ui/core/bootstrap',
]) {
  await import(entry);
}

console.log(
  '[verify:packed] resolver-only production install has no React and loads every @animus-ui/core entry'
);
NODE
)

# Phase 2: independent authoring graph with React and @types/react ABSENT.
# The Svelte app imports `createSystem` and `createTheme` from
# `@animus-ui/core`, so neither runtime React nor `@types/react` is
# needed to author, typecheck, or bundle.
(cd "$SVELTE_STAGING" && npm install --no-audit --no-fund --loglevel=error)

(cd "$SVELTE_STAGING" && node --input-type=module <<'NODE'
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const root = process.cwd();
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const requireFromConsumer = createRequire(join(root, 'package.json'));
for (const field of [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
]) {
  if (manifest[field]?.react != null) {
    throw new Error(`packed Svelte authoring manifest declares React in ${field}`);
  }
  if (manifest[field]?.['@types/react'] != null) {
    throw new Error(`packed Svelte authoring manifest declares @types/react in ${field}`);
  }
}

for (let ancestor = root; ; ancestor = dirname(ancestor)) {
  if (existsSync(join(ancestor, 'node_modules', 'react'))) {
    throw new Error(`React is present beneath ancestor ${ancestor}`);
  }
  if (existsSync(join(ancestor, 'node_modules', '@types', 'react'))) {
    throw new Error(`@types/react is present beneath ancestor ${ancestor}`);
  }
  const parent = dirname(ancestor);
  if (parent === ancestor) break;
}

for (const specifier of ['react', '@types/react/package.json']) {
  try {
    requireFromConsumer.resolve(specifier);
    throw new Error(`${specifier} unexpectedly resolves from packed Svelte authoring consumer`);
  } catch (error) {
    if (error?.code !== 'MODULE_NOT_FOUND') throw error;
  }
}

console.log(
  '[verify:packed] Svelte authoring install has React and @types/react undeclared, absent, and unresolvable'
);
NODE
)

(cd "$SVELTE_STAGING" && ./node_modules/.bin/tsc -p tsconfig.json)
echo "[verify:packed] outside-repo Svelte authoring TypeScript check ok (React absent)"

# Development proof: a middleware-mode dev server must serve the resolver
# definition module as its extracted replacement — no configured-system
# import survives TypeScript erasure, and no React reaches the transform.
(cd "$SVELTE_STAGING" && node --input-type=module <<'NODE'
import { createServer } from 'vite';

const server = await createServer({
  configFile: './vite.config.ts',
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const result = await server.transformRequest('/src/definitions.ts');
  const code = result?.code;
  if (!code) throw new Error('development transform returned no code');
  if (!code.includes('createClassResolver')) {
    throw new Error('served definitions module lacks the class-resolver replacement');
  }
  const forbidden = [
    // Vite's import analysis rewrites relative specifiers in served code
    // (./ds -> /src/ds.ts?v=...), so match ANY specifier form that reaches
    // the configured system module, not the raw source text.
    /["'][^"']*\/ds(?:\.[a-z]+)?(?:\?[^"']*)?["']/,
    // React import forms are defense-in-depth only: React is proven
    // unresolvable above, so a surviving import would already have made
    // transformRequest itself throw.
    /\bfrom\s*["']react(?:\/[^"']*)?["']/,
    /\brequire\(\s*["']react(?:\/[^"']*)?["']\s*\)/,
    /react\/jsx-runtime/,
    /\bcreateSystem\b/,
    /\bcreateTheme\b/,
  ];
  for (const pattern of forbidden) {
    if (pattern.test(code)) {
      throw new Error(`served definitions module retained ${pattern}`);
    }
  }
  console.log(
    '[verify:packed] middleware-mode dev transform serves the extraction-only replacement React-free'
  );
} finally {
  await server.close();
}
NODE
)

(cd "$SVELTE_STAGING" && npm run build)

# The proof above intentionally checks dependency resolution before the build;
# artifact and SSR assertions run after compilation without changing the
# installed graph.
node --input-type=module - "$SVELTE_STAGING" <<'NODE'
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const assets = join(root, 'dist', 'client', 'assets');
const client = readdirSync(assets)
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(join(assets, name), 'utf8'))
  .join('\n');
const ssrPath = join(root, 'dist', 'server', 'ssr.js');
const server = readFileSync(ssrPath, 'utf8');
const forbidden = [
  /\bfrom\s*["']react(?:\/[^"']*)?["']/,
  /\brequire\(\s*["']react(?:\/[^"']*)?["']\s*\)/,
  /react\/jsx-runtime/,
  /react\.production(?:\.min)?\.js/,
  /react\.development\.js/,
  /Symbol\.for\(["']react\./,
  /\b(?:forwardRef|cloneElement|isValidElement)\b/,
  /\bcreateSystem\b/,
  /\bcreateTheme\b/,
];
for (const [label, source] of [
  ['client', client],
  ['SSR', server],
]) {
  for (const pattern of forbidden) {
    if (pattern.test(source)) {
      throw new Error(`packed Svelte ${label} retained ${pattern}`);
    }
  }
}
const { renderedHtml } = await import(pathToFileURL(ssrPath).href);
const dynamicTag = renderedHtml.match(
  /<section\b[^>]*data-animus-probe=["']dynamic["'][^>]*>/
)?.[0];
if (
  !dynamicTag ||
  !/\banimus-dyn-gap_dynamicNotice_[a-f0-9]+\b/.test(dynamicTag) ||
  !/--animus-gap_dynamicNotice_[a-f0-9]+:\s*13px/.test(dynamicTag)
) {
  throw new Error(
    `packed Svelte SSR output lacks the dynamic class/style probe: ${dynamicTag}`
  );
}
console.log(
  '[verify:packed] outside-repo Svelte client + SSR are React-free and builder-free'
);
NODE

cleanup_svelte_staging
trap - EXIT

# ── 9. Repo-side positional assertions + packed receipts ────────────
# The receipt owner is the assert script, not this shell: engine identity may
# only be recorded through `writeLaneReceipt`'s config-absence guard
# (@animus-ui/assertions), so the guard and the recorded engine constants
# cannot drift apart. It also owns the installed-plugin retirement probe, which
# reads the same staging tree.
exec bun run e2e/packed-app/scripts/assert-build.ts
