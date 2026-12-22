#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "请安装 Node.js 24 后再打开。"
  exit 1
fi
if [[ ! -d node_modules/next || ! -d node_modules/parse5 ]]; then
  npm ci --ignore-scripts --no-audit --no-fund
fi
if [[ ! -d device/node_modules/qrcode ]]; then
  npm ci --prefix device --ignore-scripts --no-audit --no-fund
fi
exec node device/server.mjs --open
