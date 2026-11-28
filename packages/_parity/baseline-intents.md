# Parity baseline refresh journal

Every oracle refresh requires a checked intent here before the privileged
`scripts/verify/refresh-parity-baseline.sh <intent>` command can write the
committed production/development pair, and before
`bun run tools/seam-battery.ts --record --intent <intent>` can rewrite
`tools/seam-baseline.json`. Ordinary parity runs never write either.

An intent is one line, `` - [x] `<intent>` `` followed by what changed and why.
Earlier entries are in git history.

- [x] `core-react-package-split-20261127` — refresh the production and development oracles after `@animus-ui/system` split into `@animus-ui/core` (framework-neutral) and `@animus-ui/react`. Every corpus unit now imports the authoring API from `@animus-ui/react` and prop groups from `@animus-ui/core/groups`, and extracted code imports its factories from `@animus-ui/react/runtime`, `@animus-ui/react/compose` and `@animus-ui/react/compose-with-context`, so the corpus digest and each unit's emitted import specifiers change. The gate run before the refresh passed 66/66 units with 0 divergences against the previous oracle: CSS, class names, diagnostics and observables are unchanged.
- [x] `structured-diagnostics-20261128` — rerecord the seam battery after extractor diagnostics gained structured fields. A diagnostic that concerns one property or value now carries `property`, `value` (the source text as written) and, where a reason exists, `reason`, and a strict-token miss or other value finding is located at the offending value instead of at the start of its builder chain, which moves its `line` and `column`. Messages, codes, severities and CSS are unchanged. The committed production and development oracles record only file, kind, component and message, so they pass unchanged and are not refreshed.
