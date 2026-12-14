#!/usr/bin/env bash
set -euo pipefail
root=$(pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
archive=$(npm pack --ignore-scripts --silent --pack-destination "$work")
cd "$work"
npm install --ignore-scripts --offline --no-audit --no-fund --no-save "./$archive"
bin=./node_modules/.bin/har-replay-check
"$bin" --demo
"$bin" --viewer
test -s har-replay-check.html
rc=0
"$bin" "$root/examples/cart.har" || rc=$?
test "$rc" -eq 1
"$bin" "$root/examples/cart-phased.har"
test "$(tar -tzf "$archive" | grep -c '\.har$')" -eq 2
