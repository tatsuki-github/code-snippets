#!/usr/bin/env bash
# safe_script.sh の動作確認: 一時ファイルを作って --dry-run と本番を試す。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
echo "hello" > "$tmp/a.txt"
echo "--- dry-run（何も作られない）"
bash "$here/safe_script.sh" -n -o "$tmp/out" "$tmp/a.txt"
[[ ! -e "$tmp/out" ]] && echo "out は作られていない"
echo "--- 本番"
bash "$here/safe_script.sh" -o "$tmp/out" "$tmp/a.txt"
cat "$tmp/out/a.txt"
echo "--- 入力が無い場合はエラー終了"
if bash "$here/safe_script.sh" -o "$tmp/out" 2>/dev/null; then echo "unexpected"; else echo "exit=$?"; fi
