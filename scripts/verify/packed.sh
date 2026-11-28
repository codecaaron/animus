#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
source "$ROOT/scripts/verify/_preconditions.sh"

PKGS=(properties core react effect-ui extract layergate vite-plugin next-plugin cli unplugin)
require_bun_install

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

for p in "${PKGS[@]}"; do
  echo "[verify:packed] publint @animus-ui/$p"
  bunx publint --strict "$STAGING/tarballs/animus-ui-$p.tgz"
done
for p in "${PKGS[@]}"; do
  case "$p" in
    properties|core|react|effect-ui)
      echo "[verify:packed] attw @animus-ui/$p (--profile esm-only, bounded DEF-5 gate)"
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

cp e2e/packed-app/package.json e2e/packed-app/tsconfig.json \
   e2e/packed-app/tsconfig.strict.json \
   e2e/packed-app/vite.config.ts e2e/packed-app/next.config.ts \
   e2e/packed-app/index.html "$STAGING/"
cp -R e2e/packed-app/src e2e/packed-app/app "$STAGING/"
(cd "$STAGING" && npm install --no-audit --no-fund --loglevel=error)
echo "[verify:packed] npm install complete"

bun scripts/verify/packed-graph.ts installed "$STAGING" "$STAGING"/tarballs/*.tgz
echo "[verify:packed] recursive installed package graph ok"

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

(cd "$STAGING" && ./node_modules/.bin/tsc -p tsconfig.strict.json --noEmit)
(cd "$STAGING" && ./node_modules/.bin/tsc -p tsconfig.json --noEmit)
echo "[verify:packed] stable-TS declaration check ok"

(cd "$STAGING" && npm run build:vite)
(cd "$STAGING" && npm run build:next)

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
  '@animus-ui/core/dtcg',
]) {
  await import(entry);
}

console.log(
  '[verify:packed] resolver-only production install has no React and loads every @animus-ui/core entry'
);
NODE
)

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

exec bun run e2e/packed-app/scripts/assert-build.ts
