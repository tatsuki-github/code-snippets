# zoom-webhook-challenge

Zoomの署名付きWebhookを受け付け、URL検証イベントにチャレンジ応答を生成します。 [公開募集](https://www.freelancer.com/projects/api-integration/automate-zoom-link-generation-for)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正しい署名ではplainTokenとencryptedTokenを返します。本文の追記や許容時間を超えた署名は拒否します。

署名付きのZoomアプリWebhookを対象にします。アプリのSecret Tokenを使い、検証後の通常イベントは重複排除して処理します。 [公式仕様](https://developers.zoom.us/docs/api/webhooks/)

スニペットは `zoomWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
