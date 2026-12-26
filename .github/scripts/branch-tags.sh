#!/usr/bin/env bash
set -euo pipefail

# Keep maintenance builds separate from the next feature release.
if [[ "$GITHUB_REF" == refs/heads/main || "$GITHUB_REF" == refs/heads/develop ]]; then
  echo "npm_tag=next"
  echo "docker_tag=dev"
elif [[ "$GITHUB_REF" =~ ^refs/heads/release/([0-9]+\.[0-9]+)$ ]]; then
  series=${BASH_REMATCH[1]}
  echo "npm_tag=next-$series"
  echo "docker_tag=$series-dev"
else
  echo "Expected main, develop or release/<major>.<minor> for publishing" >&2
  exit 1
fi
