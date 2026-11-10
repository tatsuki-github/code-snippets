# woocommerce-order-hook

WooCommerceの注文Webhookを検証し、再取得する注文IDを取り出します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Expert-Vetted-WooCommerce-Developer-Amazon-MCF-Experience-Required_~022107135491579835645/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

注文の更新通知を検証し、同じ署名のまま注文番号を差し替えた本文を拒否します。

店舗ごとに異なるWebhookシークレットを用意します。トピックヘッダーは署名対象外のため、最新の注文状態は認証済みのAPIで再取得します。 [公式仕様](https://developer.woocommerce.com/docs/apis/rest-api/v2/webhooks/)

スニペットは `wooOrderWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
