#!/usr/bin/env bash
# retry <attempts> <base_delay_sec> <command...>
# コマンドが成功するまで指数バックオフで再試行する。最後の失敗時はそのコマンドの終了コードを返す。
set -u

retry() {
  local attempts=$1 delay=$2
  shift 2
  local n=1 status=0
  while true; do
    "$@" && return 0
    status=$?
    if (( n >= attempts )); then
      echo "retry: giving up after ${n} attempts (exit ${status}): $*" >&2
      return "$status"
    fi
    echo "retry: attempt ${n}/${attempts} failed (exit ${status}); sleeping ${delay}s" >&2
    sleep "$delay"
    delay=$(awk -v d="$delay" 'BEGIN { printf "%.3f", d * 2 }')
    n=$((n + 1))
  done
}
