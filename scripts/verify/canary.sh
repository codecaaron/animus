#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_fresh_napi

exec bun test packages/extract/tests/canary.test.ts packages/extract/tests/collect-external-packages.test.ts packages/extract/tests/static-css-overrides.test.ts packages/extract/tests/property-diagnostics.test.ts packages/extract/tests/skipped-sources.test.ts packages/extract/tests/kit-publication.test.ts packages/extract/tests/discover-packages.test.ts packages/extract/tests/extension-policy.test.ts packages/extract/tests/builtin-aliases.test.ts packages/extract/tests/alias-agreement.test.ts packages/extract/tests/system-load-cache.test.ts
