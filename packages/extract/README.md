# @animus-ui/extract

The Animus extractor, a Rust native module, and the extraction pipeline that `@animus-ui/vite-plugin`, `@animus-ui/next-plugin`, `@animus-ui/unplugin` and `@animus-ui/cli` share. Those packages depend on it, so a project installs it directly only to use the lint rules below.

Prebuilt binaries ship for `darwin-arm64`, `linux-x64-gnu` and `linux-arm64-gnu`, and the package requires Node 22.12.0 or later.

## Install

```bash
npm install --save-dev @animus-ui/extract
```

## Lint rules

`@animus-ui/extract/oxlint` is an Oxlint JS plugin. Its rule `animus/prop-order` orders the props written on an Animus component's tag by stage: variant props, then states, then system props, then custom props.

- `animus/diagnostics-error`, `animus/diagnostics-warn` and `animus/diagnostics-info` report the extractor's located diagnostics of that level at their position in the file, while the file is unchanged since the build.
- `animus/no-raw-token-value` reports a literal style value equal to exactly one token of the scale its property reads, and fixes it to the token's key.
- `animus/no-unused-variant` reports, at its definition, each variant option, state and compound that the last production build pruned because no render can select it, while every analysed file is unchanged since that build.

```json
{
  "jsPlugins": [{ "name": "animus", "specifier": "@animus-ui/extract/oxlint" }],
  "rules": { "animus/prop-order": "warn" }
}
```

The rules read `.animus/prop-order.json`, `.animus/diagnostics.json`, `.animus/tokens.json` and `.animus/unused.json` at the project root. `animus lint-files`, from `@animus-ui/cli`, writes them, and so does any extraction driver given `lintFiles: true`.

Source: https://github.com/codecaaron/animus

## License

MIT
