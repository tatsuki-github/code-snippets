# square-payment-hook

Squareの決済Webhookを、登録済みの通知URLとパース前の本文で検証します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/AWS-Full-Stack-Developer-Restore-Existing-Commerce-Website-Square-Integration_~022107649779603855209/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

URLの末尾にスラッシュを加えたり、同じJSONの空白を変えたりすると署名が一致しません。

通知URLはSquareに登録した値をサーバーの設定から渡します。イベントIDの重複排除と対象加盟店の照合は処理側で行います。 [公式仕様](https://developer.squareup.com/docs/webhooks/step3validate)

スニペットは `squareWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
