#!/usr/bin/env bash
# 色付き・タイムスタンプ付きのログ関数（標準エラー出力へ書く）。
# LOG_LEVEL=debug|info|warn|error（既定 info）、NO_COLOR が設定されているか端末でなければ色なし。

_log_level_num() {
  case "${1:-info}" in
    debug) echo 10 ;; info) echo 20 ;; warn) echo 30 ;; error) echo 40 ;; *) echo 20 ;;
  esac
}

_log() {
  local level=$1 color=$2
  shift 2
  (( $(_log_level_num "$level") < $(_log_level_num "${LOG_LEVEL:-info}") )) && return 0
  local ts; ts=$(date '+%Y-%m-%d %H:%M:%S')
  if [[ -t 2 && -z "${NO_COLOR:-}" ]]; then
    printf '\033[%sm%s [%-5s]\033[0m %s\n' "$color" "$ts" "$level" "$*" >&2
  else
    printf '%s [%-5s] %s\n' "$ts" "$level" "$*" >&2
  fi
}

log_debug() { _log debug 90 "$@"; }
log_info()  { _log info 32 "$@"; }
log_warn()  { _log warn 33 "$@"; }
log_error() { _log error 31 "$@"; }
