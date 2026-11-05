# salon-booking（通し検証用のダミー案件 その2）

整体院3店舗向けの予約管理システム。案件の想定・見積は [docs/案件概要.md](docs/案件概要.md)。`examples/invoice-admin` より実案件に近い要件（事前決済・返金・Webhook・通知・二要素認証・権限・監査ログ）で、code-snippets の MCP から取得したスニペットだけで組み立てられるかを確かめました。

```bash
# リポジトリ直下で
npm ci && npm run build
cd examples/salon-booking
npm run fetch:snippets     # MCP からスニペットを取得して配置
npm ci
npm run typecheck && npm test   # 統合テスト 20 件（外部 API は模擬）
npm run build
```

起動に必要な環境変数: `JWT_SECRET`（32文字以上）、`PUBLIC_URL`、`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`。任意: `LINE_CHANNEL_SECRET` / `LINE_CHANNEL_TOKEN`、`RESEND_API_KEY` / `MAIL_FROM`、`INVOICE_REG_NUMBER`、初回オーナー作成用の `ADMIN_EMAIL` / `ADMIN_PASSWORD`。

## 設計のポイント
- 空き確認・顧客登録・仮予約を1トランザクションで行い、同じ枠の同時予約は1人だけ成功。同一顧客・同一時刻の二重予約はDBの部分ユニークインデックスでも防止。
- 決済待ちは30分で自動解放。期限後・キャンセル後・金額不一致で支払いが届いた場合は自動返金。
- Webhookは署名検証（生ボディ）と、イベントIDの受信記録を状態更新と同一トランザクションで実施。
- 通知はDBのキュー（再起動しても消えない）。失敗は指数バックオフ、5回で failed として管理画面API（`/api/notifications`）に出る。
- 公開フォームから既存顧客の氏名・連絡先を上書きできない。CSVは式インジェクション対策済み。

## 確認したこと / していないこと
- 確認済み: 統合テスト20件（予約・同時予約・冪等・仮押さえ失効→返金・金額不一致・キャンセル期限・LINE連携・通知再試行・権限・2FAリプレイ拒否・CSV・監査ログ）、`npm run build`、ビルド済みサーバーの起動・ヘルスチェック・ログイン。
- 未確認: Docker イメージのビルド、ブラウザでの画面操作、本物の Stripe / LINE / Resend との結合、複数同時接続の負荷。
- 既知の制約: TOTP の秘密鍵はDBに平文保存（本番では暗号化が必要）、ログイン失敗ロックはメールアドレス単位でメモリ内、アクセストークンの更新機能なし（15分で再ログイン）、SQLite単一サーバー。
