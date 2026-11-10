# resend-svix-delivery

Resendなどが配送するSvix形式のWebhookを、生本文、ID、時刻、Base64の秘密鍵で検証します。 [公開募集](https://www.freelancer.com/projects/javascript/integrate-resend-api-into-bolt)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

未知バージョンを読み飛ばし、有効なv1候補で受け付けます。配送IDを変えると検証に失敗します。

受信した3種類のSvixヘッダーを渡し、IDで配送を重複排除します。メール本文や秘密鍵をログに含めないようにします。 [公式仕様](https://docs.svix.com/receiving/verifying-payloads/how-manual)

スニペットは `svixWebhook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
