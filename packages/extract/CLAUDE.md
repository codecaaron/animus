# @animus-ui/extract — Rust NAPI Extraction Crate

Static CSS extraction pipeline. Parses TS/TSX via OXC, walks builder chains, evaluates static styles, resolves theme scales, generates `@layer`-structured CSS, and emits source replacements.

## Crate Structure

Two independent Rust crates (no Cargo workspace). Cargo selects toolchains by
invocation directory, so each has its own `rust-toolchain.toml`; keep the two
channels equal. Because there is no workspace, each `Cargo.toml` carries its
own copy of the `[lints]` table; `verify:clippy` fails when they differ.

```
crates/
  extractor/          — the extraction engine (napi cdylib `animus-extractor`)
    src/lib.rs        — NAPI entry points (ExtractEngine class + free functions)
    src/engine.rs     — stateful ExtractEngine (parse-once, retained facts)
    src/pipeline.rs   — multi-file universe analysis + manifest generation
    src/{chain_walk,chain_merge,cross_file,reconcile}.rs — chain/provenance/reconciliation
    src/{eval,evaluator,theme,transforms}.rs — static eval + theme/token resolution
    src/{css,analyze_css,assemble,emit}.rs   — @layer CSS generation + source emission
    src/{jsx_scan,facts,usage_facts,dynamic_meta}.rs — usage scanning + fact extraction
  system-loader/      — shared SystemInstance loader crate, linked by the extractor crate
    src/lib.rs        — load/evaluate a system module (rquickjs), keyframes extraction
```

The `.cargo/config.toml` at the package root supplies the napi cdylib linker
flags for BOTH crates (cargo walks up from the invocation dir); neither crate
has its own `.cargo`. Do not delete it.

## NAPI Surface

`crates/extractor/index.d.ts` is the generated declaration of every export; read
it for signatures and `EngineOptions` fields. The package root entry is the
hand-written `extractor.js` loader, which fails loudly when the binary for the
host platform is missing. Builds use `napi build --no-js`, so napi generates the
declarations without its own JavaScript wrapper.

- `ExtractEngine` is stateful: `prepare(fileEntriesJson)` parses the file set
  once; `analyzePrepared(probeEvidenceJson?)` analyzes that parse, retains
  facts and sources on the handle, and returns the host manifest;
  `transformFile` reads the retained state; `clearCache()` resets it.
- `EngineOptions` string fields reject `null`: pass `undefined` (coerce with
  `?? undefined`).
- `variableMapJson` maps `"token_path" → "css_variable_name"` for
  compile-time `{scale.path}` → `var(--name)` resolution.

## Build Commands

```bash
# From the repository root
vp run build:extract          # extractor binary, then this package's TS dist
vp run build:extractor        # extractor binary only; aborts before building when
                              # rustc differs from the rust-toolchain.toml channel

# From this directory
bun run build:extractor              # release NAPI
bun run build:extractor:debug        # debug NAPI
```

## Cache & Artifacts

| Artifact          | Location                                                              | Notes                                                |
| ----------------- | --------------------------------------------------------------------- | ---------------------------------------------------- |
| Cargo build cache | `crates/extractor/target/`, `crates/system-loader/target/`            | Managed by cargo. Safe to delete, rebuilds in 30-60s |
| NAPI binary       | `crates/extractor/*.node` (e.g. `animus-extractor.darwin-arm64.node`) | The native addon loaded by `extractor.js`            |

## Pipeline Phases

`crates/extractor/src/pipeline.rs` orchestrates multi-file extraction:

1. **Parse + Walk** — find `.asElement()`/`.asComponent()`/`.asClass()` terminals, walk backward
2. **Resolve Bindings** — cross-file binding map (where each export originates)
3. **Resolve Provenance** — match `.extend()` chains to parent components across files
4. **Evaluate Chains** — static eval + theme resolution per chain, chain merge for extensions
5. **Scan + Reconcile** — JSX usage scan, prune unused variants/states
6. **Generate** — `@layer`-structured CSS + `createComponent()` replacements

## Key Design Decisions

- **Per-property skip model:** a non-static value (identifier, call, ternary) skips THAT PROPERTY only and continues; skipped props become dynamic prop candidates. Graceful degradation, not all-or-nothing bail. Each skip is reported with a `[skip]` marker naming the binding and property.
- **Usage analysis trust model:** Animus assumes application code does not patch built-in prototypes, React or the DOM to inject props, does not pass code as strings to timers, and does not mutate a React element's `props`, or objects inside them, after the element is created. Static value extraction rests on the same assumptions: a string passed to a timer that mutates an imported style object is not noticed. Constructs whose reach analysis cannot bound still widen project-wide, each kind reported once per production build under an `animus.usage.*` code: `eval` and `Function`, a spread, `defaultProps` or unreadable props on a tag that cannot be matched to a component, and code analysis does not read (a skipped source, an unresolved import, an unread load) keep every component, with every variant option, state and slot; a `cloneElement` whose props cannot be listed keeps every slot at every condition. The props written at an unmatched tag widen locally: each is kept on every component that accepts it.
- **Class names:** in production, and for installed kits in development, from the system and definition fingerprints, so copies of one definition share a class. In development, a project's own files and linked kits are named from the `filename::binding` hash, NOT from style values, so editing a style value keeps the class (critical for HMR).
- **Two AST passes per file:** one for chain walking, one for JSX scanning (different traversals).
- **OXC** is consumed through the `oxc` umbrella crate, not individual `oxc_*` crates; both crates pin the same version.

## Debugging Quick-Ref

| Symptom                                     | Fix                                                   |
| ------------------------------------------- | ----------------------------------------------------- |
| Styles not updating in dev                  | Restart dev server                                    |
| Transforms seem stale                       | `vp run clean:light`                                  |
| NAPI errors after changing a NAPI signature | `vp run build:extractor`                              |
| `ERROR: … missing` or stale-binary error    | Run the command the error prints                      |
| `verify:*` "dist missing" error             | `vp run build:ts` (or `vp run build:all`)             |
| Showcase builds but styles missing          | Check `virtual:animus/styles.css` in browser devtools |

## Verification

The root `AGENTS.md` Change-Type Map names the commands for each edit surface here.
