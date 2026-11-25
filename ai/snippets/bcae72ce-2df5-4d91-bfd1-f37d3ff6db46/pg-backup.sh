#!/usr/bin/env bash
# PostgreSQL のバックアップ: pg_dump（カスタム形式）→ 検査 → S3 互換ストレージへ保存 → 古いものを削除
# - 同時に 2 つ動かない（flock）・失敗したら途中のファイルを残さない・終了コードで成否を返す（cron / systemd timer の監視用）
# - 保存前に pg_restore --list で中身が読めることを確かめ、SHA-256 を一緒に保存する
# - 接続情報は環境変数（PGHOST / PGUSER / PGDATABASE / PGPASSWORD か ~/.pgpass）。コマンドラインにパスワードを書かない
# - 保存先は BACKUP_BUCKET（例: s3://example-backups/db）。S3 側でもバージョニングとライフサイクル（Object Lock）を設定する
# 使い方: BACKUP_BUCKET=s3://example-backups/db RETENTION_DAYS=14 ./pg-backup.sh
#        ./pg-backup.sh --verify-restore   # 一時 DB へ実際に復元して確かめる（月 1 回など）
set -Eeuo pipefail
umask 077

: "${PGDATABASE:?PGDATABASE を指定してください}"
: "${BACKUP_BUCKET:?BACKUP_BUCKET を指定してください（例: s3://example-backups/db）}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
WORK_DIR="${WORK_DIR:-/var/tmp/pg-backup}"
LOCK_FILE="${LOCK_FILE:-/var/tmp/pg-backup.lock}"
VERIFY_RESTORE=false
[[ "${1:-}" == "--verify-restore" ]] && VERIFY_RESTORE=true

if ! [[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || (( RETENTION_DAYS < 1 )); then
  echo "RETENTION_DAYS は 1 以上の整数: $RETENTION_DAYS" >&2
  exit 2
fi
if ! [[ "$BACKUP_BUCKET" =~ ^s3://[a-z0-9][a-z0-9.-]+(/[A-Za-z0-9._/-]*)?$ ]]; then
  echo "BACKUP_BUCKET の形式が不正です: $BACKUP_BUCKET" >&2
  exit 2
fi

log() { printf '%s [pg-backup] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }

mkdir -p "$WORK_DIR"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "前回のバックアップが実行中のため終了します"
  exit 3
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
NAME="${PGDATABASE}-${STAMP}.dump"
FILE="${WORK_DIR}/${NAME}"
cleanup() {
  local code=$?
  rm -f "$FILE" "$FILE.sha256"
  if [[ -n "${VERIFY_DB:-}" ]]; then dropdb --if-exists "$VERIFY_DB" || true; fi
  (( code != 0 )) && log "失敗しました（終了コード ${code}）"
  exit "$code"
}
trap cleanup EXIT

log "ダンプ開始: ${PGDATABASE}"
pg_dump --format=custom --compress=6 --no-owner --no-privileges --file="$FILE"
# 中身を読めるか（壊れたファイルを保存しない）
pg_restore --list "$FILE" > /dev/null
SIZE=$(wc -c < "$FILE")
if (( SIZE < 1024 )); then
  log "ダンプが小さすぎます（${SIZE} バイト）"
  exit 4
fi
sha256sum "$FILE" | awk '{print $1}' > "$FILE.sha256"

if [[ "$VERIFY_RESTORE" == true ]]; then
  VERIFY_DB="verify_${PGDATABASE}_${STAMP,,}"
  log "復元の確認: ${VERIFY_DB}"
  createdb "$VERIFY_DB"
  pg_restore --exit-on-error --no-owner --dbname="$VERIFY_DB" "$FILE"
  TABLES=$(psql --dbname="$VERIFY_DB" -Atc "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")
  log "復元できた表の数: ${TABLES}"
  (( TABLES > 0 )) || { log "復元した DB に表がありません"; exit 5; }
fi

log "保存: ${BACKUP_BUCKET}/${NAME}（${SIZE} バイト）"
aws s3 cp --only-show-errors --sse AES256 "$FILE" "${BACKUP_BUCKET}/${NAME}"
aws s3 cp --only-show-errors --sse AES256 "$FILE.sha256" "${BACKUP_BUCKET}/${NAME}.sha256"

# 保存期間を過ぎたものを削除（名前の日時で判定。S3 のライフサイクルと二重に設定してよい）
CUTOFF="$(date -u -d "-${RETENTION_DAYS} days" +%Y%m%dT%H%M%SZ 2>/dev/null || date -u -v-"${RETENTION_DAYS}"d +%Y%m%dT%H%M%SZ)"
aws s3 ls "${BACKUP_BUCKET}/" | awk '{print $4}' | while read -r key; do
  [[ "$key" =~ ^${PGDATABASE}-([0-9]{8}T[0-9]{6}Z)\.dump(\.sha256)?$ ]] || continue
  if [[ "${BASH_REMATCH[1]}" < "$CUTOFF" ]]; then
    log "削除: ${key}"
    aws s3 rm --only-show-errors "${BACKUP_BUCKET}/${key}"
  fi
done

log "完了"
