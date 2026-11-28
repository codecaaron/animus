# @animus-ui/cli

The `animus` command, which runs Animus extraction outside a bundler and writes the stylesheet, the system-props module and a manifest to an artifact directory.

## Install

```bash
npm install --save-dev @animus-ui/cli
```

## Usage

```bash
animus build --root . --system ./src/ds.ts --strict
```

The artifacts go to `<root>/.animus/` unless `--out-dir` names another directory. `animus --help` lists the commands, options and exit codes. The CLI does not transform sources: a bundle also needs a bundler integration such as `@animus-ui/unplugin`. [Standalone extraction](https://github.com/codecaaron/animus/blob/main/docs/standalone-extraction.md) describes the artifact set.

Source: https://github.com/codecaaron/animus

## License

MIT
