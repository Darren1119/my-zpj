#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null; then
 echo "请安装 Node.js 24，再运行内容编辑器。"
 exit 1
fi
if [[ ! -d node_modules/marked || ! -d node_modules/next || ! -d node_modules/sharp ]]; then
 echo "正在根据项目锁定文件安装编辑器依赖。"
 npm ci --ignore-scripts --no-audit --no-fund
fi
if [[ ! -f out/index.html ]]; then
 npm run build
fi
exec node scripts/start.mjs --open
