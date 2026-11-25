# app.service の使い方

```bash
# 専用ユーザー（ログインできない）と設定ファイル
sudo useradd --system --home /opt/app --shell /usr/sbin/nologin app
sudo install -d -o root -g app -m 0750 /etc/app
sudo install -o root -g app -m 0640 app.env /etc/app/app.env   # DATABASE_URL などの秘密（リポジトリに入れない）

sudo cp app.service /etc/systemd/system/app.service
sudo systemd-analyze verify /etc/systemd/system/app.service    # 書き方の確認
sudo systemctl daemon-reload
sudo systemctl enable --now app
systemctl status app
journalctl -u app -f

# 保護の強さを点数で確認（数字が小さいほど安全）
systemd-analyze security app
```

注意:

- アプリが書き込むファイルは `/var/lib/app`（StateDirectory）・`/var/log/app`（LogsDirectory）に置く。それ以外への書き込みは ProtectSystem=strict で失敗する
- 1024 未満のポート（80 / 443）を直接開かない。前に nginx（nginx.conf）を置き、アプリは 8080 などで待つ
- Node.js の JIT は `MemoryDenyWriteExecute=true` と両立しないので設定していない
- デプロイは「新しいファイルを置く → `systemctl restart app`」。止まる時間を無くしたいなら 2 台以上＋ロードバランサーにする
