#!/usr/bin/env bash
set -euo pipefail

APP_ROOT="${APP_DIR:-/home/uppcoder/app}"
RUNTIME_DIR="$APP_ROOT/openclaw/uppcoder-node"

if [[ ! -f "$RUNTIME_DIR/package.json" || ! -f "$RUNTIME_DIR/server.mjs" ]]; then
  echo "OpenClaw runtime not found at $RUNTIME_DIR" >&2
  exit 1
fi

cd "$RUNTIME_DIR"
export PORT="${APP_PORT:-${PORT:-8000}}"

if [[ "${UPPCODER_FORCE_NODE_BOOTSTRAP:-0}" != "1" ]] && node -e 'const [a,b,c]=process.versions.node.split(".").map(Number); process.exit(a>26 || (a===26 && (b>15 || (b===15 && c>=1))) ? 0 : 1)'; then
  echo "Using host Node $(node --version)"
  npm install --no-audit --no-fund
  exec npm start
fi

echo "Host Node is too old; using pinned Node 26.15.1 from npm."
exec npm exec --yes --package=node@26.15.1 -- sh -c 'node --version && npm install --no-audit --no-fund && npm start'
