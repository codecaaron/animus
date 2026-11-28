# Standalone extraction

This page covers Animus extraction outside the Vite and Next.js plugins: the `@animus-ui/unplugin` bundler plugins and the `animus` command from `@animus-ui/cli`.

| Build                            | Package                                                 |
| -------------------------------- | ------------------------------------------------------- |
| Vite                             | [`@animus-ui/vite-plugin`](../packages/vite-plugin)     |
| Next.js                          | [`@animus-ui/next-plugin`](../packages/next-plugin)     |
| rollup, esbuild, rspack, webpack | [`@animus-ui/unplugin`](../packages/unplugin)           |
| No bundler                       | `animus build` from [`@animus-ui/cli`](../packages/cli) |

## Sources must be transformed

Extraction replaces each builder chain with a call that carries its extracted class names. A component whose chain was not transformed renders with no classes. In development it logs a warning once per component; in production it reports nothing. The CLI writes artifacts only and transforms no source, so an application bundle also needs one of the bundler integrations.

## `@animus-ui/unplugin`

The package's entries are `@animus-ui/unplugin/rollup`, `/esbuild`, `/rspack` and `/webpack`, exporting `animusRollup`, `animusEsbuild`, `animusRspack` and `animusWebpack`. Each entry's default export is the same plugin, which is how a CommonJS config reads it.

- **Order.** The plugin reads source as written, so it must run before TypeScript or JSX compilation. It registers as `enforce: 'pre'`, which webpack and rspack honor. In rollup, list it before the plugin that compiles TypeScript or JSX.
- **Module ids.** Transformed modules import `.animus/styles.css`, and those that use system props also import `virtual:animus/system-props`; the plugin resolves both. The stylesheet is emitted as the asset `animus.css`.
- **`__ANIMUS_DEV__`.** The plugin defines `__ANIMUS_DEV__` as `true` in development and `false` in production.
- **`mode`.** `'development'` or `'production'`. Without it, the plugin uses the bundler's own mode where the bundler exposes one, and `production` otherwise.

## `animus build`

```bash
animus build --root . --system ./src/ds.ts --strict
```

Configuration can also come from the first of `animus.config.json`, `animus.config.mjs`, `animus.config.js` and `animus.config.ts` found in the root, and flags override it. `animus print-config` prints the resolved configuration as JSON, and `animus --help` lists every command and option.

### Exit codes

| Code | Meaning                                   |
| ---- | ----------------------------------------- |
| 0    | Success                                   |
| 1    | Extraction failure                        |
| 2    | Configuration or usage error              |
| 3    | Native engine or environment failure      |
| 4    | The `@animus-ui/cli` install did not load |
| 130  | Interrupted by SIGINT                     |
| 143  | Terminated by SIGTERM                     |

### Artifacts

`animus build` writes to `<root>/.animus/`, or the directory `--out-dir` names:

| File                 | Contents                                                                         |
| -------------------- | -------------------------------------------------------------------------------- |
| `styles.css`         | The extracted stylesheet                                                         |
| `system-props.js`    | The system-props runtime module                                                  |
| `manifest.json`      | The analysis manifest                                                            |
| `font-preloads.json` | The font preloads, present only when a font face preloads                        |
| `stylesheets.json`   | With `stylesheets: 'split'`, the names of the stylesheet's slices, in link order |
| `assets/`            | Files the stylesheet references through `asset()`                                |
| `commit.json`        | The MD5 hash of each payload, written after the payloads                         |
| `lock.json`          | Present while a run holds the directory                                          |

This checks that a directory's payloads match its `commit.json`:

```bash
node -e '
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const dir = process.argv[1];
const commit = JSON.parse(readFileSync(`${dir}/commit.json`, "utf-8"));
for (const [name, { hash }] of Object.entries(commit.payloads)) {
  const actual = createHash("md5").update(readFileSync(`${dir}/${name}`)).digest("hex");
  if (actual !== hash) { console.error(`${name}: stale or corrupt`); process.exit(1); }
}
console.error("artifact set consistent");
' .animus
```

## The `exclude` option

Every driver takes `exclude`: substrings, or globs when a pattern contains `*` or `?`. A list replaces the defaults `dist`, `.test.` and `.spec.`. `node_modules`, `.next` and `.animus` are always excluded.

## Platforms

Prebuilt native binaries ship for `darwin-arm64`, `linux-x64-gnu` and `linux-arm64-gnu`. Every published package requires Node 22.12.0 or later, and an `animus.config.ts` file needs Node 23.6 or later.
