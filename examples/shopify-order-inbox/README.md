# shopify-order-inbox

Shopify注文連携の公開募集から、注文作成Webhookを受信してキューへ登録する部分を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Full-Stack-Developer-Next-React-Native-Expo-PostgreSQL-Shopify-API-for-Fundraising-Platform_~022117258143417203640/)

Node.js 22.13以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

同じ配送IDの再送をSQLiteで除外します。同じEvent IDでも別配送IDは保存します。注文は数値に変換せずGraphQL IDを保持し、後続の注文同期は別工程です。 [公式仕様](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries)

処理は `shopifyOrderWebhook` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
