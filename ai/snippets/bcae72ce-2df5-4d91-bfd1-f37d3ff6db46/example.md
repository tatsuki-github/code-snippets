# pg-backup.sh の使い方

```bash
sudo install -m 0755 pg-backup.sh /usr/local/bin/pg-backup
# 接続情報は ~/.pgpass（chmod 600）か環境変数ファイルに置く
PGHOST=db.internal PGUSER=backup PGDATABASE=shop BACKUP_BUCKET=s3://example-backups/db /usr/local/bin/pg-backup
```

systemd timer で毎日 3 時に実行し、失敗を通知する:

```ini
# /etc/systemd/system/pg-backup.service
[Service]
Type=oneshot
User=backup
EnvironmentFile=/etc/pg-backup.env
ExecStart=/usr/local/bin/pg-backup
OnFailure=notify-failure@%n.service

# /etc/systemd/system/pg-backup.timer
[Timer]
OnCalendar=*-*-* 03:00:00 Asia/Tokyo
Persistent=true
RandomizedDelaySec=10m
[Install]
WantedBy=timers.target
```

確認すること:

- **復元できなければバックアップではない**。月に 1 回は `--verify-restore` で一時 DB へ実際に復元する（CREATEDB の権限が必要）
- バックアップ用の DB ユーザーは読み取り専用（`pg_read_all_data` ロール。PostgreSQL 14 以上）にする
- S3 のバケットはバージョニングと Object Lock（コンプライアンスモード）で、誤削除・ランサムウェアから守る。書き込みの IAM は PutObject と DeleteObject（古いものの削除）だけ
- マネージド DB（RDS・Cloud SQL）なら自動バックアップと PITR を主にし、このスクリプトは別アカウント・別リージョンへの退避に使う
