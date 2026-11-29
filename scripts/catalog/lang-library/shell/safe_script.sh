#!/usr/bin/env bash
# 安全なシェルスクリプトのひな形: 厳格モード・エラー時の行番号・一時ディレクトリの後始末・ロック・引数の解析・--dry-run。
# 使い方: source せずに、このファイルを元にコピーして main の中身を書く。
set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_NAME="${0##*/}"
DRY_RUN=0
VERBOSE=0
WORKDIR=""
LOCK_DIR=""

usage() {
  cat <<USAGE
使い方: $SCRIPT_NAME [-n|--dry-run] [-v|--verbose] [-o 出力先] <入力ファイル>...
  -n, --dry-run   実行せずに、やることだけ表示する
  -v, --verbose   詳細を表示する
  -o 出力先       出力ディレクトリ（既定: ./out）
  -h, --help      このヘルプ
USAGE
}

log() { printf '%s %s\n' "$(date '+%H:%M:%S')" "$*" >&2; }
debug() { (( VERBOSE )) && log "DEBUG $*" || true; }
die() { log "ERROR $*"; exit 1; }

# 副作用のあるコマンドは run 経由にすると --dry-run で実行されない
run() {
  if (( DRY_RUN )); then log "DRY-RUN $(printf '%q ' "$@")"; else debug "run: $(printf '%q ' "$@")"; "$@"; fi
}

on_error() { log "ERROR 行 $1 でコマンドが失敗しました（終了コード $2）"; }
cleanup() {
  local status=$?
  [[ -n "$WORKDIR" && -d "$WORKDIR" ]] && rm -rf -- "$WORKDIR"
  [[ -n "$LOCK_DIR" && -d "$LOCK_DIR" ]] && rmdir -- "$LOCK_DIR" 2>/dev/null || true
  exit "$status"
}
trap 'on_error "$LINENO" "$?"' ERR
trap cleanup EXIT
trap 'die "中断されました"' INT TERM

# 多重実行の防止（mkdir は原子的）。flock が使える環境なら flock のほうがよい。
acquire_lock() {
  LOCK_DIR="${TMPDIR:-/tmp}/${SCRIPT_NAME}.lock"
  mkdir -- "$LOCK_DIR" 2>/dev/null || { LOCK_DIR=""; die "すでに実行中です"; }
}

main() {
  local out="./out"
  local -a inputs=()
  while (( $# )); do
    case "$1" in
      -n|--dry-run) DRY_RUN=1 ;;
      -v|--verbose) VERBOSE=1 ;;
      -o) [[ $# -ge 2 ]] || die "-o には出力先が必要です"; out=$2; shift ;;
      -h|--help) usage; exit 0 ;;
      --) shift; inputs+=("$@"); break ;;
      -*) usage >&2; die "不明なオプション: $1" ;;
      *) inputs+=("$1") ;;
    esac
    shift
  done
  (( ${#inputs[@]} > 0 )) || { usage >&2; die "入力ファイルを指定してください"; }
  for f in "${inputs[@]}"; do [[ -r "$f" ]] || die "読めません: $f"; done

  acquire_lock
  WORKDIR=$(mktemp -d)
  debug "作業ディレクトリ: $WORKDIR"
  run mkdir -p -- "$out"
  for f in "${inputs[@]}"; do
    log "処理: $f"
    run cp -- "$f" "$WORKDIR/"
    run cp -- "$WORKDIR/${f##*/}" "$out/"
  done
  log "完了: ${#inputs[@]} 件 → $out"
}

main "$@"
