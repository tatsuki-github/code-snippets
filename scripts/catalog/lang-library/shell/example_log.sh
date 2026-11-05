#!/usr/bin/env bash
source "$(dirname "$0")/log.sh"

LOG_LEVEL=debug
log_debug "詳細な情報"
log_info "処理を開始します"
log_warn "設定ファイルが見つかりません。既定値を使用します"
log_error "接続に失敗しました"
