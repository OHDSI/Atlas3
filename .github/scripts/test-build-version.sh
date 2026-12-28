#!/usr/bin/env bash
set -euo pipefail

# Exercise the publishing path on PRs without changing the checkout.
script="$PWD/.github/scripts/set-build-version.sh"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cp --parents package.json package-lock.json packages/atlas-ui/package.json "$dir"
cd "$dir"
export GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=1 GITHUB_SHA=abcdef1234567890

check_version() {
  jq -e --arg v "$1" '.version == $v' package.json >/dev/null
  jq -e --arg v "$1" '.version == $v' packages/atlas-ui/package.json >/dev/null
  jq -e --arg v "$1" '.version == $v and .packages[""].version == $v' package-lock.json >/dev/null
}

check_version 0.0.0-dev
GITHUB_REF=refs/heads/main bash "$script" > tags
check_version 0.0.0-next.123.1.gabcdef12
grep -qx 'npm_tag=next' tags
grep -qx 'docker_tag=dev' tags

GITHUB_REF=refs/heads/release/3.0 bash "$script" > tags
check_version 0.0.0-next-3.0.123.1.gabcdef12
grep -qx 'npm_tag=next-3.0' tags
grep -qx 'docker_tag=3.0-dev' tags

GITHUB_REF=refs/tags/v3.0.3 bash "$script" > tags
check_version 3.0.3
test ! -s tags
if GITHUB_REF=refs/tags/v3.0 bash "$script"; then
  echo "Incomplete version was accepted" >&2
  exit 1
fi
