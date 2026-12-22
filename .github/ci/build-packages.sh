#!/usr/bin/env bash
# The local file: packages every service depends on, built in dependency order —
# the same order and the same install command as the service Dockerfiles.
set -euo pipefail
cd "$(dirname "$0")/../../packages"
for p in contracts shared-kernel messaging; do
  (cd "$p" && npm install --install-links --no-audit --no-fund && npm run build)
done
