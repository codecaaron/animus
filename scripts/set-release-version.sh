#!/usr/bin/env bash
set -euo pipefail

VERSION="${1:?usage: set-release-version.sh <version> [<root>]}"
ROOT="${2:-$(cd "$(dirname "$0")/.." && pwd)}"
PKGS=(properties core react effect-ui extract layergate vite-plugin next-plugin cli unplugin)

for pkg in "${PKGS[@]}"; do
  manifest="$ROOT/packages/$pkg/package.json"
  jq --arg v "$VERSION" '
    def pin: with_entries(if .value == "workspace:*" then .value = $v else . end);
    .version = $v |
    if .dependencies then .dependencies |= pin else . end |
    # devDependencies ship verbatim in npm-pack tarballs and the packed
    # guard rejects any retained workspace: specifier.
    if .devDependencies then .devDependencies |= pin else . end |
    # An optional peer (layergate in the host plugins) stays optional
    # through peerDependenciesMeta, which this leaves alone.
    if .peerDependencies then .peerDependencies |= pin else . end |
    if .optionalDependencies then .optionalDependencies |= with_entries(if (.value | test("^[0-9]")) then .value = $v else . end) else . end
  ' "$manifest" > "$manifest.tmp" && mv "$manifest.tmp" "$manifest"
  echo "$pkg → $VERSION"
done
