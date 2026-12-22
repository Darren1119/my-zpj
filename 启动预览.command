#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
port=48736
index="out/index.html"
base="http://127.0.0.1:$port/"
if [[ ! -f "$index" ]]; then
  echo "预览文件缺失，请保留完整目录，或按 README.md 重新构建。"
  exit 1
fi
if curl --noproxy '*' --max-time 2 -fs "$base" | cmp -s "$index" -; then
  echo "预览已经启动，正在打开 $base"
  exec open "$base"
fi
if ! command -v node >/dev/null; then
  echo "本机没有找到 Node.js，请安装 Node.js 24 后重新打开。"
  exit 1
fi
echo "只在本机运行。按 Control + C 结束预览。"
if curl --noproxy '*' --max-time 2 -so /dev/null "$base"; then
  echo "默认端口正在使用，将改用可用端口。"
  port=0
fi
exec node scripts/serve.mjs "$port" --open
