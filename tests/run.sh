#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
node tests/core.mjs >dist/core.json
node -e 'const {layouts,sets,invalid,corruptions,maxError}=require("./dist/core.json");console.log({layouts,sets,invalid,corruptions,maxError})'
python3 -B tests/reference.py >dist/oracle.json
cat dist/oracle.json
node cli.mjs >dist/example.json
node cli.mjs --verify dist/example.json
if [ "${BENCH:-0}" = 1 ]; then
  node tests/bench.mjs >dist/bench.json
  node -e 'let {times,totals,stress}=require("./dist/bench.json");console.log({times,totals,stress})'
fi
if [ "${BROWSER:-0}" = 1 ]; then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
