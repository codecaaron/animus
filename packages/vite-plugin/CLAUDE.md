# @animus-ui/vite-plugin — Extraction Plugin

Vite plugin that bridges the Rust extraction crate with the build pipeline. Runs in both dev and production. Loads the design system via NAPI, runs project analysis, serves extracted CSS via virtual module, and transforms source files.

## Plugin Lifecycle

### `buildStart` (runs once on server start / build start)

The context owns one `ExtractionSession` (created at `configResolved`, kept in
memory: `persistArtifacts = false`). `buildStart` runs
`session.runFullPipeline()` — system load, discovery, package collection and
analysis — and the context adopts each publication as the Session makes it
(`onOutcome` → `adoptPublication`). Vite keeps its own asset pass
(`hostSubstitutesAssets`), the elimination report and the self-verify. A dev
server starts through an aborted parse with a warning; a build fails on it.

### `resolveId` / `load` (virtual stylesheet)

- Virtual module: `virtual:animus/styles.css` → `\0virtual:animus/styles.css`
- `stylesheetSource` in `src/virtual-modules.ts` assembles it: the variable CSS
  (`:root { --color-*: ... }` and color-mode selectors), then the global styles
  in `@layer anm-global` and the component CSS in the `anm-base` … `anm-custom`
  layers, post-processed by Lightning CSS
- In development the component layers arrive through the bridge's sheet
  instead, unminified

### `transform` (per-file source replacement)

- Replaces builder chains with `createComponent()` calls
- The emitted code imports `virtual:animus/styles.css` (passed to the engine as
  `cssModuleId`)
- Uses the Session's published manifest for class names and configs

### `hotUpdate` (dev HMR)

- Handles every dev file event: `update`, `create` and `delete`
- The dispatch that claims an event submits it to the Session
  (`ctx.submitChanges` → `session.handleWatchUpdate`), which reads, hashes,
  analyzes and publishes; Vite acts on the outcomes it collects
- **Unchanged:** a submission that publishes nothing suppresses the update
- **System reload:** a system dependency event reloads through the Session; a
  failure warns and keeps the last good system (the overlay too under `strict`)
- **Hold:** an aborted parse holds publication; its bytes go to Vite's own
  parser (`abortedParseHashes`), and the repair re-delivers what changed
- **Create:** the Session ingests it like an edit; transform-time detection
  submits a file the Session does not hold, as the backstop for creations the
  watcher never reports
- CSS module invalidated alongside changed JS modules
- **Extensions:** a published, non-presentation-only edit also re-delivers every
  module defining a transitive extension of its components (`extendingFiles`),
  since an extension reads inherited callbacks from its parent when it runs
- Vite calls the hook once per environment; the submission runs for one dispatch
  (client first), module invalidation runs against each environment's graph

## NAPI Integration

The plugin calls the native engine only through the Session and
`createEngineApi` (`packages/extract/pipeline/engine-adapter.ts`), in process:
`loadSystemModule` loads the system (OXC strips types, rquickjs evaluates it);
`ExtractEngine.prepare` and `analyzePrepared` analyze the project;
`transformFile` produces each file's replacement; `clearCache` resets the
engine.

## Vite Cache

**Location:** `node_modules/.vite/`

This cache stores pre-transformed module results. It persists across Vite dev server restarts. When the extraction pipeline changes (new NAPI signatures, new prop config, etc.), the cache may serve stale transforms.

**Fix:** `rm -rf node_modules/.vite/` or `vp run clean:light`

## Known Failure Modes

- **Dev server not reflecting changes:** The dev server holds `buildStart` results in memory. If you change the plugin source, restart the dev server. System file (ds.ts) changes trigger automatic system reload via HMR.
- **Vite resolve aliases break transforms:** Adding resolve aliases (e.g., for React) can cause Vite to discard transform hook results. The bundler treats aliased modules differently. Never add resolve aliases for packages used by extracted components.
- **Stale `.vite` cache:** After changing NAPI function signatures or plugin behavior, delete `node_modules/.vite/`. Symptoms: transforms appear correct in plugin logs but bundled output uses old code.
- **NAPI errors:** A system that fails to load at startup, or a first analysis that throws, stops the build or dev server, since nothing exists to serve. Later failures in dev warn and keep the last good state. Check terminal output for `[animus]` and `[animus-extract]` warnings.

## Verbose Mode / Debug Logging

Log lines are prefixed with `[animus]` for grep filtering. Three tiers:

- **Always on:** component elimination warnings (`⚠ ComponentName eliminated`, and in dev `would be eliminated in production`), bail/skip diagnostics, and `info` events.
- **`verbose: true` or `ANIMUS_DEBUG=1`:** phase checkpoints, summaries (reconciliation counts, HMR updates and invalidation totals, system reloads) and timing.
- **`ANIMUS_TIMING_JSON=1`:** the timing lines and their `[animus:timing]` JSON alone, verbose or not; it turns on nothing else (no slot provenance), so its timings measure a quiet build.
- **`verbose: 'trace'` or `ANIMUS_DEBUG=trace`:** adds one line per item: pruned variant/state options, transformed files, per-file HMR events, skips and invalidations. Use `ctx.trace()` for a new per-item line and `ctx.log()` for a summary.

The plugin runs from `dist/index.cjs` — after editing source, rebuild: `bun run --filter './packages/vite-plugin' build`.

## Configuration

```typescript
animusExtract({
  system: './src/ds.ts', // SystemInstance module (required)
  strict: true, // Throw on extraction failures (CI)
  verbose: true, // Phase checkpoints, summaries + timing (ANIMUS_DEBUG=1); 'trace' adds per-item lines
  verify: true, // Run structural self-check at end of buildStart
});
```

### `verify` option

When `verify: true`, the plugin runs a structural self-check at the end of `buildStart` (after project analysis completes):

- Component CSS non-empty (at least one component extracted)
- Every `includes` entry resolved
- Variable CSS contains a `:root` block when the theme declares variables
- No `__TRANSFORM__` placeholders in any CSS output
- Each `anm-*` layer's block follows the blocks of the layers before it

`runStructuralSelfCheck` in `packages/extract/pipeline/structural-self-check.ts` is the full list.

A failure is the `animus.verify.self-check-failed` diagnostic, at error severity, so it follows the `strict` and `diagnostics` options:

- `strict: true` + verify failure → plugin throws, halting the build
- `strict: false` (default) + verify failure → plugin warns via the Vite logger (or `console.warn`) and continues
- a `diagnostics` level for the code overrides both

Success is silent unless `verbose` is set, at which point one `[animus:verify] structural self-check passed` line is logged.

Use a complete package-owned claim such as `vp run @animus-ui/vite-app#verify` (or the Next/showcase owner claim) for full-pipeline structural assertions against built output.
