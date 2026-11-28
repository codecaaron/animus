# @animus-ui/extract

The Animus extractor, a Rust native module, and the extraction pipeline that `@animus-ui/vite-plugin`, `@animus-ui/next-plugin`, `@animus-ui/unplugin` and `@animus-ui/cli` share. Those packages depend on it, so a project installs it directly only to use the lint rule below.

Prebuilt binaries ship for `darwin-arm64`, `linux-x64-gnu` and `linux-arm64-gnu`, and the package requires Node 22.12.0 or later.

## Install

```bash
npm install --save-dev @animus-ui/extract
```

## Prop-order lint rule

`@animus-ui/extract/oxlint` is an Oxlint JS plugin with one rule, `animus/prop-order`. It orders the props written on an Animus component's tag by stage: variant props, then states, then system props, then custom props.

```json
{
  "jsPlugins": [{ "name": "animus", "specifier": "@animus-ui/extract/oxlint" }],
  "rules": { "animus/prop-order": "warn" }
}
```

The rule reads `.animus/prop-order.json` at the project root. `animus prop-order`, from `@animus-ui/cli`, writes that file, and so does any extraction driver given `propOrderFile: true`.

Source: https://github.com/codecaaron/animus

## License

MIT
