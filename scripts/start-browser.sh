#!/usr/bin/env bash
# 启动一个带调试端口的 Chrome（独立 profile，第一次要在这个窗口里登录问卷平台）
# 用法：./start-browser.sh [端口] [profile目录]
set -e

PORT="${1:-9222}"
PROFILE="${2:-$HOME/survey-profile}"

if [ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]; then
  CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
elif command -v google-chrome >/dev/null 2>&1; then
  CHROME="$(command -v google-chrome)"
elif command -v chromium >/dev/null 2>&1; then
  CHROME="$(command -v chromium)"
else
  echo "没找到 Chrome / Chromium，请手动指定路径后重试。" >&2
  exit 1
fi

echo "端口: $PORT"
echo "配置目录: $PROFILE"
echo "浏览器: $CHROME"

"$CHROME" \
  --remote-debugging-port="$PORT" \
  --user-data-dir="$PROFILE" \
  --no-first-run \
  --no-default-browser-check \
  >/dev/null 2>&1 &

sleep 2
echo "验证：http://127.0.0.1:$PORT/json/version"
