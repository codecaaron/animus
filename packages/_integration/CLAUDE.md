# @animus-ui/integration — pipeline tests

A private test workspace that runs the whole extraction pipeline against real component fixtures. `vp run verify:integration` runs it.

## Shared test system

These tests and the extractor tests in `packages/extract/tests/` use one design system, `packages/extract/tests/test-system.ts`, so both suites run against the same theme, prop config and group registry. `fixtures/setup.ts` re-exports it as `config` (`ds.toConfig()`) and `theme` (`tokens.serialize()`). Keep the two suites on that one file.

## Pipeline helper

`__tests__/run-pipeline.ts` drives the extractor through `createEngineApi` from `@animus-ui/extract/pipeline`, the adapter the plugins use, and loads the native binary by direct file path (`require('../../extract/extractor.js')`). Tests reach the engine through its exports:

- `analyzeProject(filesJson, overrides?)` returns the host manifest JSON. The shared fixture inputs fill every `AnalyzeProjectInputs` field; a test overrides only the inputs its case exercises.
- `analyzeProjectFull(...)` returns the full manifest, every section included.
- `runPipeline(fileEntries, options?)` analyzes and returns `{ manifest, css }`, where `css` is the manifest's component CSS with units already applied by the extractor.
- `transformFile`, `clearAnalysisCache` and `inlineTables` cover the per-file transform, the engine reset and runtime-table inlining.

Plugin lifecycle tests, such as `plugin-self-verify.test.ts`, run a real Vite build instead.

## Unresolved-token guard

`__tests__/assert-no-unresolved-tokens.ts` exports `assertNoUnresolvedTokens(css)`, which fails when a color token name from the test theme appears as a bare CSS value (`color: primary;`) instead of its `var()` reference. It covers color tokens only: other scales resolve to literal values, not variable references.

## Fixtures

`fixtures/components/` holds real `.tsx`, `.ts`, `.mdx` and `.svelte` sources that the extractor parses. `packages/_parity` reads its `.tsx`, `.ts` and `.mdx` files into the parity corpus, whose digest the committed baselines record, so editing one of those needs a baseline refresh.
