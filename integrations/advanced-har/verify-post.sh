#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
pin=514fb93cb4ebc78d487a7edb68160ee3d1b5c6ac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
git init -q
git fetch -q --depth=1 https://github.com/NoamGaash/playwright-advanced-har.git "$pin"
git checkout -q --detach FETCH_HEAD
test "$(git rev-parse HEAD)" = "$pin"
git apply --check "$here/post-text.patch"
npm ci --ignore-scripts --no-audit --no-fund
export PLAYWRIGHT_BROWSERS_PATH="$work/browsers"
./node_modules/.bin/playwright install chromium --only-shell
for variant in original patched; do
  if [[ $variant == patched ]]; then
    git apply "$here/post-text.patch"
    git diff --check
  fi
  npm run build
  npm run lint
  cp "$here/post-replay.spec.ts" tests/
  BUILD_UNDER_TEST="$variant" npm test -- --project=chromium --no-deps --reporter=line --workers=1 tests/post-replay.spec.ts
  rm tests/post-replay.spec.ts
done
npm test -- --project=chromium --no-deps --reporter=line --workers=1 tests/postData.spec.ts
if [[ ${1:-} == --full ]]; then
  npm test -- --reporter=line --workers=1
fi
