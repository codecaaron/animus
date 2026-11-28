# **MANDATORY** RULES

1. Never use mutative git operations

## Workspace Topology

Code lives in two top-level directories:

- **`packages/`** — the published libraries `properties`, `core`, `react`, `effect-ui`, `extract`, `layergate`, `vite-plugin`, `next-plugin`, `cli` and `unplugin`, and the private workspaces `_assertions`, `_integration`, `_parity`, `_typescript-5.9`, `test-ds` and `showcase`. `layergate` has no Animus dependency; the Vite plugin loads it as an optional peer.
- **`e2e/`** — consumer applications that build against the packages and assert on the output: `effect-ui-app`, `next-app`, `next16-app`, `packed-app`, `react-router-app`, `rollup-app`, `svelte-app`, `vinext-app` and `vite-app`. None is published. `packed-app` is not a workspace: `vp run verify:packed` installs the packed tarballs into a copy of it.

`scripts/` holds the verification, release and measurement scripts, and `tools/oxlint/anti-slop/` the repository's own lint rules.

### One-Way Dependency Rule

- `e2e/*` may import `packages/*`.
- `packages/*` must not import `e2e/*`.
- An `e2e/*` application must not import a sibling `e2e/*` application.

Assertion helpers that both package scripts and e2e applications need live in `packages/_assertions`.

`scripts/verify/topology.ts`, part of `vp run verify:lint`, enforces the rule over source imports, tsconfig `paths` aliases and `package.json` dependencies, and lists every offending file.

## Build

`vp run build:all` builds the extractor binary (`build:extractor`), then every package's `build:ts`. `vp run build:extract` builds the binary and the `extract` package only.

- The binary: `scripts/cloudflare/build-extractor.sh` checks that `rustc` matches the channel in `packages/extract/crates/extractor/rust-toolchain.toml`, then runs `napi build --platform --no-js --release`.
- TypeScript packages: `tsdown`; packages whose `build:ts` also runs `tsc -p tsconfig.build.json` emit their declarations with it.

### TypeScript

| Workload                                                                 | Compiler                                                                                                                                     |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Package type-check (`compile` script, run by `verify:compile`)           | `bun check`; the showcase uses `tsc --noEmit`                                                                                                |
| Type tests against source (`verify:types`)                               | `bun check -p packages/<name>/types/source/tsconfig.test-d.json`                                                                             |
| Type tests against built declarations (`verify:types`), e2e `verify:tsc` | `node_modules/.bin/tsc`, `typescript` 7.0.2; `verify:types` repeats the published checks on TypeScript 5.9.3 from `packages/_typescript-5.9` |
| Declaration emit (`build:ts`)                                            | `tsdown`, or `tsc -p tsconfig.build.json` where `build:ts` names it                                                                          |

`typescript` 7 has no JavaScript compiler API: `require('typescript')` exports only `version` and `versionMajorMinor`. Scripts that parse TypeScript use the exact-pinned `oxc-parser`.

## Verification

This file is the one place that lists verification commands; per-package `CLAUDE.md` files point here. The root tasks are defined in `run.tasks` in `vite.config.ts`, and each owner package defines its own `verify` script. Run them with `vp run`.

### Ordinary Workflows

| Workflow   | Command                                                           | What it runs                                                                                                                                                                                                                                                                                                                         |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Root fast  | `vp run verify`                                                   | `verify:lint`, `verify:compile`, `verify:types`, `verify:unit:ts`, `verify:unit:rust`, `verify:clippy` and `verify:canary`. It builds nothing, so the extractor binary and the package dists must already be fresh.                                                                                                                  |
| Root full  | `vp run verify:full`                                              | `build:extractor`, `build:ts`, `verify`, the `verify` of every e2e application except `packed-app` and of the showcase, then `verify:parity`, `verify:integration`, `verify:hygiene:rust` and `verify:packed`. Complete for the current host only: CI's cross-platform binary matrix, publication and deployment are not reproduced. |
| One owner  | `vp run @animus-ui/vite-app#verify`                               | That package's build and assertions (see Owner Claims). Substitute any owner package name.                                                                                                                                                                                                                                           |
| Dependents | `vp run --fail-if-no-match -F '...@animus-ui/vite-plugin' verify` | The `verify` of every package that depends on the named one.                                                                                                                                                                                                                                                                         |

Give every filtered command `--fail-if-no-match`: without it, a filter that matches nothing exits 0. `vp run` rejects `--filter`/`-F` combined with `--recursive`.

### Atomic Diagnostics

Each diagnostic checks its preconditions and never builds them. When one fails with `ERROR: … Run: <command>` or `PREPARE: <command>`, run that command, then rerun the diagnostic.

| Command                          | What it checks                                                                                                                                                                                                                                                                                                                                                                                | Needs                                                                                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `vp run verify:lint`             | `vp lint` (oxlint), `vp fmt --check` (oxfmt, Markdown included), the topology scan (`scripts/verify/topology.ts`) and `scripts/changelog/assemble.ts --check`                                                                                                                                                                                                                                 | `bun install`                                                                                                                             |
| `vp run verify:compile`          | every package's `compile` script (`scripts/verify/compile.sh`)                                                                                                                                                                                                                                                                                                                                | `bun install`; `react` and `effect-ui` read `core`'s built declarations                                                                   |
| `vp run verify:types`            | `scripts/verify/types.sh`: each package's `types/source` tests; the consumer fixtures in every `packages/<name>/types/published` against the built declarations, with and without `exactOptionalPropertyTypes`, on TypeScript 7 and 5.9; then the `animus types alias` packet contracts in `packages/cli/published`                                                                           | fresh dists of `extract` and of every package with `types/published` (`vp run build:ts`)                                                  |
| `vp run verify:unit:ts`          | Vitest over `typescriptTestTargets` in `vite.config.ts`: `packages/core`, `packages/react`, `packages/vite-plugin/tests`, `packages/next-plugin/tests`, `packages/cli/tests`, `packages/unplugin/tests`, `packages/layergate/__tests__`, `packages/extract/tests/session`, and `bundle-removal`, `css-keywords` and `property-table` in `packages/extract/tests`                              | a fresh extractor binary (`vp run build:extractor`); `react`'s tests read `core`'s dist                                                   |
| `vp run verify:coverage:ts`      | the same targets under V8 coverage; text and lcov reports in `coverage/ts`                                                                                                                                                                                                                                                                                                                    | as `verify:unit:ts`                                                                                                                       |
| `vp run verify:unit:rust`        | `cargo test --lib` in both crates under `packages/extract/crates`                                                                                                                                                                                                                                                                                                                             | the Rust toolchain                                                                                                                        |
| `vp run verify:clippy`           | `scripts/verify/rust-policy.ts` (no blanket `allow`/`expect` of warnings; equal `[lints]` tables in both crates), then `cargo clippy --workspace --all-targets --all-features -- -D warnings` in both crates                                                                                                                                                                                  | the Rust toolchain with Clippy                                                                                                            |
| `vp run verify:hygiene:rust`     | an empty `cargo-machete` ignore list in both crates, then `cargo machete`                                                                                                                                                                                                                                                                                                                     | `cargo-machete` on `PATH`                                                                                                                 |
| `vp run verify:canary`           | the extractor tests that drive the real binary, listed in `scripts/verify/canary.sh`, under `bun test`                                                                                                                                                                                                                                                                                        | a fresh extractor binary                                                                                                                  |
| `vp run verify:parity`           | `packages/_parity`: the fresh-process and threaded self-checks, the seam battery against `tools/seam-baseline.json`, and both modes against the committed baselines in `baselines/extractor`                                                                                                                                                                                                  | a fresh extractor binary                                                                                                                  |
| `vp run verify:integration`      | the pipeline tests in `packages/_integration/__tests__`                                                                                                                                                                                                                                                                                                                                       | a fresh extractor binary; fresh dists of `extract`, `core` and `react`                                                                    |
| `vp run verify:packed`           | `scripts/verify/packed.sh`: packs the ten published packages as a release does, checks their internal versions, `publint` and `attw`, installs them with npm into a copy of `e2e/packed-app`, loads every entry, type-checks and builds it with Vite and Next, and repeats the install outside the repository for the Svelte path                                                             | a fresh `_assertions` dist; for local tarballs, a fresh binary and all ten dists; `npm`                                                   |
| `vp run verify:coverage:e2e`     | V8 line coverage of `packages/*/src` through the builds and assertions of `next-app`, `vite-app`, the showcase, `vinext-app` and `react-router-app`; rebuilds the dists with source maps, writes `coverage/e2e/lcov.info`, then rebuilds them without                                                                                                                                         | a fresh extractor binary                                                                                                                  |
| `vp run verify:browser-fixtures` | the custom-property fixtures in headless Chromium through `playwright-core`; writes `.receipts/browser-fixtures.json`; outside every tier                                                                                                                                                                                                                                                     | the Chromium headless shell for `playwright-core` 1.64.0, a fresh binary, `vp run build:ts`, and the built showcase                       |
| `vp run verify:bench`            | the speed gate, outside every tier: paired runs against the pinned release in `scripts/bench/releases.json`, each row against its budget in `scripts/bench/protocol.ts`; a candidate whose output differs from the reference's fails unless `scripts/bench/accepted-differences.json` explains it; receipt in `.bench/receipts/`. `-- --candidate <checkout>` measures another built checkout | `bun scripts/bench/prepare.ts` (fetches and checks the pinned releases into `.bench/releases/`); a release-profile binary and fresh dists |
| `vp run measure:type-budget`     | a measurement: instantiations, types and check time of generated style-object fixtures against `scripts/type-budget/baseline.json` (`-- --write` re-records it); fails only when a fixture does not compile                                                                                                                                                                                   | `bun install`                                                                                                                             |
| `vp run measure:consumers`       | a measurement: `-- --base <ref> --head <ref> --consumer <app dir>` builds each consumer against both refs in a scratch copy and reports CSS and JS bytes, diagnostics and pruning                                                                                                                                                                                                             | Rust, and the consumer checkouts (or `scripts/consumers/consumers.local.json`)                                                            |

### Owner Claims

Each owner's `verify` script runs these steps in order. Run a step alone as `vp run <package>#<step>`.

| Owner                         | `verify` steps                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `@animus-ui/showcase`         | `verify:build`, `verify:assert`, `verify:dry-run` (Worker `animus`)                                              |
| `@animus-ui/vite-app`         | `verify:build`, `verify:tsc`, `verify:assert`, `verify:dry-run` (Worker `animus-vite-canary`), `verify:prefixed` |
| `@animus-ui/next-app`         | `verify:build`, `verify:tsc`, `verify:assert`, `verify:prefixed`                                                 |
| `@animus-ui/next16-app`       | `verify:build`, `verify:assert`                                                                                  |
| `@animus-ui/vinext-app`       | `verify:build`, `verify:assert`, `verify:dry-run` (Worker `animus-vinext-canary`)                                |
| `@animus-ui/react-router-app` | `verify:build`, `verify:assert`, `verify:dry-run` (Worker `animus-react-router-canary`)                          |
| `@animus-ui/svelte-app`       | `verify:build`, `verify:tsc`, `verify:assert`                                                                    |
| `@animus-ui/effect-ui-app`    | `verify:build`, `verify:tsc`, `verify:assert`                                                                    |
| `@animus-ui/rollup-app`       | `verify:build` (the `animus` CLI, then Rollup), `verify:assert`                                                  |

- `verify:build` runs `scripts/verify/build-consumer.sh`: it removes `.animus`, `.next`, `build`, `dist` and `tsconfig.tsbuildinfo` directly under the build root, and refuses when git does not ignore everything in them. Other ignored state, such as `.svelte-kit`, `.react-router`, `.wrangler` and `out`, stays. It then requires a fresh extractor binary and fresh dists of every workspace package the owner depends on, and prints `PREPARE:` with the build commands when one is missing.
- `verify:tsc` runs `tsc --noEmit` on the application's own tsconfig.
- `verify:assert` requires the build output and a fresh `_assertions` dist, then runs the application's assertion script (`rollup-app` runs its `scripts/assert-*.mjs` directly).
- `verify:dry-run` checks the Worker name in `wrangler.jsonc`, then runs `wrangler deploy --dry-run` without credentials.
- `verify:prefixed` builds the `prefixed-variant/` project with `prefix` and `prefixContextualVars` and asserts every contextual variable is emitted only under its prefixed name.

### Change-Type Map

The commands to run for each edit surface, in order. Package-level guidance is in the `CLAUDE.md` beside the code.

Before pushing a change to `packages/extract/**` or to a plugin (`packages/vite-plugin`, `packages/next-plugin`, `packages/unplugin`), also run `bun scripts/bench/prepare.ts && vp run verify:bench` and report its result.

| You changed                                                                                                                                                                                                                              | Run                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/core/src/**`                                                                                                                                                                                                                   | `vp run build:ts && vp run verify:compile && vp run verify:types && vp run verify:unit:ts`                                                                                                 |
| `packages/react/src/**`                                                                                                                                                                                                                  | `vp run build:ts && vp run verify:compile && vp run verify:types && vp run verify:unit:ts`                                                                                                 |
| `packages/effect-ui/src/**`                                                                                                                                                                                                              | `vp run build:ts && vp run verify:compile && vp run verify:types && vp run @animus-ui/effect-ui-app#verify`                                                                                |
| `packages/<name>/types/**` (type tests)                                                                                                                                                                                                  | `vp run build:ts && vp run verify:types`                                                                                                                                                   |
| `packages/properties/src/**`                                                                                                                                                                                                             | `vp run verify:compile && vp run build:ts && vp run verify:types && vp run verify:unit:ts`                                                                                                 |
| `packages/properties/src/unitless.ts` (the table the extractor includes)                                                                                                                                                                 | `node packages/extract/scripts/property-table.ts --write && vp run verify:compile && vp run verify:unit:ts`, then the `extractor/src/**` row                                               |
| `packages/extract/crates/extractor/src/**`, including `css_keywords.json` (`node packages/extract/scripts/css-keywords.ts --write`) and `property_table.json` (`node packages/extract/scripts/property-table.ts --write`)                | `vp run verify:clippy && vp run verify:hygiene:rust && vp run verify:unit:rust && vp run build:extract && vp run verify:canary && vp run verify:parity && vp run verify:integration`       |
| the CSS vocabulary: `@webref/css`, `web-features` or `csstype` (`css-keywords.ts --write` also regenerates `packages/core/src/types/specification-properties.ts`)                                                                        | `node packages/extract/scripts/css-keywords.ts --write`, then the `packages/core/src/**` and `extractor/src/**` rows                                                                       |
| `ANIMUS_LAYERS` in `packages/extract/pipeline/assemble-stylesheet.ts` (`node packages/extract/scripts/layer-order.ts --write` regenerates `layer_order.json`)                                                                            | the `extractor/src/**` row                                                                                                                                                                 |
| `packages/extract/scripts/node-builtins.ts` (`--write`, under Node 24, regenerates `node_builtins.json`; rerun it when the pinned Node major changes)                                                                                    | `node packages/extract/scripts/node-builtins.ts --check`, then the `extractor/src/**` row                                                                                                  |
| `packages/extract/scripts/css-support.ts`, or a `web-features`, `@mdn/browser-compat-data` or `@webref/css` update (`node packages/extract/scripts/css-support.ts --write` regenerates `packages/extract/pipeline/css-support-table.ts`) | `node packages/extract/scripts/css-support.ts --check`, then the `packages/extract/pipeline/**` row                                                                                        |
| `packages/extract/crates/system-loader/**`                                                                                                                                                                                               | the `extractor/src/**` row                                                                                                                                                                 |
| `packages/extract/crates/extractor/Cargo.toml`                                                                                                                                                                                           | `vp run verify:clippy && vp run verify:hygiene:rust && vp run verify:unit:rust`                                                                                                            |
| `packages/extract/pipeline/**`                                                                                                                                                                                                           | `vp run verify:compile && vp run verify:unit:ts && vp run verify:canary && vp run build:ts && vp run verify:types && vp run verify:integration`                                            |
| `packages/extract/session/**`                                                                                                                                                                                                            | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:integration && vp run @animus-ui/rollup-app#verify`                                                    |
| `packages/_parity/**`                                                                                                                                                                                                                    | `vp run verify:compile && vp run verify:parity`                                                                                                                                            |
| `packages/_integration/**`                                                                                                                                                                                                               | `vp run verify:integration`                                                                                                                                                                |
| `packages/vite-plugin/src/**`                                                                                                                                                                                                            | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:types && vp run verify:integration && vp run --fail-if-no-match -F '...@animus-ui/vite-plugin' verify` |
| `packages/next-plugin/src/**`                                                                                                                                                                                                            | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:types && vp run @animus-ui/next-app#verify && vp run @animus-ui/next16-app#verify`                     |
| `packages/unplugin/src/**`                                                                                                                                                                                                               | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:types && vp run @animus-ui/rollup-app#verify`                                                          |
| `packages/cli/**`                                                                                                                                                                                                                        | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:types && vp run @animus-ui/rollup-app#verify && vp run verify:packed`                                  |
| `packages/layergate/src/**`                                                                                                                                                                                                              | `vp run verify:compile && vp run verify:unit:ts && vp run build:ts && vp run verify:types`                                                                                                 |
| `packages/_assertions/src/**`                                                                                                                                                                                                            | `vp run build:ts && vp run --fail-if-no-match -F './e2e/*' -F '!animus-packed-app' -F './packages/showcase' verify`                                                                        |
| `packages/test-ds/src/**`                                                                                                                                                                                                                | `vp run build:ts && vp run verify:types && vp run --fail-if-no-match -F '...@animus-ui/test-ds' verify`                                                                                    |
| `packages/showcase/**`                                                                                                                                                                                                                   | `vp run @animus-ui/showcase#verify`                                                                                                                                                        |
| `e2e/<app>/**` (except `packed-app`)                                                                                                                                                                                                     | `vp run @animus-ui/<app>#verify`                                                                                                                                                           |
| `e2e/packed-app/**`, `scripts/verify/packed.sh`, or a published package's `package.json` (dependencies, peers, exports, files)                                                                                                           | `vp run verify:packed`                                                                                                                                                                     |
| `scripts/verify/topology.ts`, `scripts/changelog/**`, any Markdown file                                                                                                                                                                  | `vp run verify:lint`                                                                                                                                                                       |
| `tools/oxlint/anti-slop/**`                                                                                                                                                                                                              | `vp run verify:lint && vp run verify:compile`                                                                                                                                              |
| `knip.config.ts`                                                                                                                                                                                                                         | `bunx knip`                                                                                                                                                                                |
| `vite.config.ts`, `.github/workflows/**`, other `scripts/**`, `.tool-versions`, or a change across several surfaces                                                                                                                      | `vp run verify:full`                                                                                                                                                                       |

A change that adds an edit surface, such as a published package or an e2e application, adds its row here in the same change.

### Cache Tiers

- `vp run clean:light` removes `node_modules/.vite` and `packages/*/dist`; use it when transforms look stale.
- `vp run clean:full` also removes both crates' `target/` directories and the extractor `.node` binary; the Rust rebuild takes 30–60 s.
- `vp run clean` removes `packages/*/dist` and both crates' `target/` directories.
- `bun run rebuild` runs `clean:full`, then `build:all`.

### Debugging

Symptoms and fixes for extraction failures: [`packages/extract/CLAUDE.md`](packages/extract/CLAUDE.md) § Debugging Quick-Ref.

## Key Rules

- **Tool pins.** Bun and Node versions are pinned in `.tool-versions` (CI reads it through `bun-version-file` and `node-version-file`); `.node-version` repeats the Node version for Cloudflare Workers Builds. `vp run` puts the Bun named by `packageManager` in `package.json` first on `PATH`, so keep `packageManager` equal to the Bun version in `.tool-versions`. Do not run `vp env`: `.tool-versions` is the only source of the Bun version.
- **bun, not npm.** Install and run packages with `bun` and `bunx`, never `npm` or `npx`. Run the tasks in `vite.config.ts` and the owner `verify` scripts with `vp run`.
- **No React resolve aliases.** Aliasing `react` or `react-dom` moves React to an absolute path outside the package, and Vite then bundles the original source instead of the transformed one, with no error or warning. Deduplicate React with workspace hoisting, `package.json` `overrides` or Vite's `resolve.dedupe`.
- **Extraction runs in production and in dev.**
- **Tiers fail loudly.** A tier never builds what it needs: it stops with the command to run.

## Release Notes

Release notes are written from pull request bodies: a user-visible or breaking change states its release note in its pull request body.

## RepoWise File Loop

- Treat one file as the unit of work. Collect its dead-code, health, risk,
  ownership, caller, and decision leads together before planning an edit.
- Verify every lead against live source, callers, exports, configuration,
  dynamic loading, and tests. Analyzer findings are evidence, not authority.
- Form one cohesive in-place plan for the file: accepted fixes, rejected false
  positives, protected behavior, and the mapped verification route.
- Implement compatible line-level and structural fixes in one pass. Split only
  at a real behavior, ownership, or rollback boundary.
- Use focused tests while editing, then run the change-map verification once at
  the file-bundle boundary. Request one review only at a material risk boundary.
- Close the file by rechecking the live diff and relevant RepoWise signals.
  Record one terse row in the ignored `.repowise/cockpit.md`; do not create an
  increment packet, journal entry, or proposal for ordinary remediation.

## Agent skills

Read `~/.agents/project-configuration.md` before using Matt's engineering
skills. Use the shared skills in `~/.agents/skills/`.

### Issue tracker

Issues use the shared Markdown tracker configured in `docs/agents/issue-tracker.md`.
The checkout's `.scratch` link exposes that tracker at existing ticket paths.

### Animus consumer exercises

For work designated as an Animus consumer exercise, read the shared
[reporting protocol](/Users/sugarat/.agents/projects/animus/docs/agents/exercise-reporting.md)
at task start. Carry its exercise ID and report path into delegations and
handoffs; the coordinator collects the retained report before closing the exercise.

### Triage labels

Five canonical triage roles, mapped to this repo's label strings in `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: root `CONTEXT-MAP.md` + per-package `CONTEXT.md`. See `docs/agents/domain.md`.

<!-- REPOWISE_DISTILL:START — Do not edit below this line. Auto-generated by Repowise. -->

### Output Distillation

- Prefer `repowise distill <cmd>` for noisy commands — test runs, builds, `git status`/`log`/`diff`, searches, file listings. It runs the command unchanged (exit code preserved) and prints a compact, errors-first rendering; every error line survives.
- Output may contain a marker like `[repowise#a1b2c3d4e5f6: 230 lines omitted (~6.1k tokens); restore: repowise expand a1b2c3d4e5f6]`. The omitted content is fully preserved — run `repowise expand <ref>` to retrieve it, or `repowise expand <ref> -q <regex>` for just the matching lines.
- Never re-run a command to see omitted output; expand the marker instead.
- For structure-level questions about a large indexed file ("what's in here", "which function handles X"), `get_context(["path"], include=["skeleton"])` returns the file with bodies elided — every signature plus the bodies of the most central symbols — at a fraction of the cost of a full Read.

<!-- REPOWISE_DISTILL:END -->
