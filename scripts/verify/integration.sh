#!/usr/bin/env bash
set -euo pipefail

# verify:integration — full pipeline E2E tests in packages/_integration/__tests__.
# Preconditions: fresh extractor binary + fresh @animus-ui/extract dist + fresh @animus-ui/react dist.
# Integration drives the extractor's ExtractEngine (extract/extractor.js) via run-pipeline.ts,
# imports @animus-ui/extract/pipeline, AND resolves @animus-ui/react through dist.

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

source "$ROOT/scripts/verify/_preconditions.sh"

require_fresh_napi
require_fresh_package_dist extract
require_fresh_package_dist core
require_fresh_package_dist react

exec bun run --filter '@animus-ui/integration' test
