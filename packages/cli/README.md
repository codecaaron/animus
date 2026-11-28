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

- `animus describe` prints the design system and its components as one JSON document (the exported `AnimusDescription` type).
- `animus check <file...>` (or `--stdin-filepath <path>` for unsaved source) analyses those files against the system without building and prints JSON (the exported `CheckReport` type).
- `animus tokens export` prints the system's built theme as a DTCG 2025.10 token document (`--out <file>` writes it to a file), and `animus tokens check <file>` reports whether Animus can import a DTCG token or resolver document.
- `animus mcp` serves `describe_system`, `list_components` and `check_source` to coding agents as a Model Context Protocol server on stdio.

Source: https://github.com/codecaaron/animus

## License

MIT
