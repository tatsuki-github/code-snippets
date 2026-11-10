# order-status-chat-privacy

注文照会で本人・店舗・注文番号のすべてを照合し、応答に必要な項目だけをモデルへ渡します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

本人と店舗は認証済みセッションから渡します。不一致は一律に照会不可として返し、存在の有無を区別しません。 [公式仕様](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/)

スニペットは `orderChatDisclosure` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
