#!/usr/bin/env bash
set -euo pipefail

# Only a stable version tag can publish without a prerelease suffix.
number='(0|[1-9][0-9]*)'
if [[ "$GITHUB_REF" =~ ^refs/tags/v$number\.$number\.$number$ ]]; then
  version=${GITHUB_REF#refs/tags/v}
else
  if [[ "$GITHUB_REF" == refs/heads/main || "$GITHUB_REF" == refs/heads/develop ]]; then
    npm_tag=next
    docker_tag=dev
  elif [[ "$GITHUB_REF" =~ ^refs/heads/release/$number\.$number$ ]]; then
    series=${GITHUB_REF#refs/heads/release/}
    npm_tag=next-$series
    docker_tag=$series-dev
  else
    echo "Expected vX.Y.Z, main, develop or release/X.Y, got $GITHUB_REF" >&2
    exit 1
  fi
  version="0.0.0-$npm_tag.$GITHUB_RUN_ID.$GITHUB_RUN_ATTEMPT.g${GITHUB_SHA:0:8}"
  echo "npm_tag=$npm_tag"
  echo "docker_tag=$docker_tag"
fi

# Stamp the checkout before npm ci or Docker copies the build context.
for file in package.json packages/atlas-ui/package.json package-lock.json; do
  jq --arg version "$version" '
    .version = $version |
    if has("lockfileVersion") then .packages[""].version = $version else . end
  ' "$file" > "$file.tmp"
  mv "$file.tmp" "$file"
done
echo "Build version: $version" >&2
