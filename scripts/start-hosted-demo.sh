#!/usr/bin/env bash
set -euo pipefail

[[ "${HOSTED_DEMO:-}" == true && "${DEMO_MODE:-}" == true ]]
[[ ${#SESSION_SECRET} -ge 32 ]]
npm run migrate
npm run seed

node --import tsx scripts/worker.ts &
worker=$!
node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-10000}" &
web=$!
trap 'kill "$web" "$worker" 2>/dev/null || true' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
wait -n "$web" "$worker"
