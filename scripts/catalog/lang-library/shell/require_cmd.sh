#!/usr/bin/env bash
# 必要なコマンドが揃っているかを一括で確認する。不足があれば一覧を表示して終了する。

require_cmd() {
  local missing=() cmd
  for cmd in "$@"; do
    command -v "$cmd" >/dev/null 2>&1 || missing+=("$cmd")
  done
  if (( ${#missing[@]} > 0 )); then
    echo "次のコマンドが見つかりません: ${missing[*]}" >&2
    return 1
  fi
}
