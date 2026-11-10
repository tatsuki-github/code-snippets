# paddle-billing-hook

Paddle Billingの署名ヘッダーを検証し、課金イベントIDを取り出します。 [公開募集](https://www.freelancer.com/projects/php/paddle-payment-integration-website)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

複数のh1がある署名で有効な候補を受け付け、タイムスタンプが重複したヘッダーと期限切れを拒否します。

受信時刻とPaddle署名時刻を比較します。Paddle推奨の短い許容時間を既定とし、業務処理の重複排除はevent_idで行います。 [公式仕様](https://developer.paddle.com/webhooks/about/signature-verification/)

スニペットは `paddleWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
