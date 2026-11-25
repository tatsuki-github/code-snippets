# nginx.conf の使い方

```bash
sudo cp nginx.conf /etc/nginx/conf.d/app.conf
# ファイルの末尾のコメントにある転送の共通設定を /etc/nginx/snippets/app-proxy.conf に保存する
sudo nginx -t && sudo systemctl reload nginx

# 証明書（初回）: certbot で取得し、更新は certbot の timer に任せる
sudo certbot certonly --webroot -w /var/www/certbot -d example.com
```

確認すること:

- `add_header` は location の中に 1 つでも書くと、外側（server）の add_header が引き継がれない。location ごとに必要なヘッダーを書いている（このファイルでも assets と / で書き直している）
- アプリは `X-Forwarded-For` の最初の値を接続元とせず、nginx（信頼できるプロキシ）が付けた `X-Real-IP` を使う
- CSP はアプリに合わせて調整する（外部の分析タグ・CDN を使う場合は追加が必要）
- `http2 on;` は nginx 1.25.1 以上。古い版では `listen 443 ssl http2;` と書く
- 確認: `curl -I https://example.com` でヘッダー、`https://www.ssllabs.com/ssltest/` で TLS の設定
