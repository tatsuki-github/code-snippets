# bot-inbound-quiet-window

利用者の連投を一つの処理にまとめ、最後のメッセージから一定時間後に確定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

同じチャネル・利用者の受信記録だけを渡します。時刻はサーバーの受信時刻で、確定と消費は原子的に行います。 [公式仕様](https://chat-sdk.dev/docs/api/chat)

スニペットは `botInboundCoalescing` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
