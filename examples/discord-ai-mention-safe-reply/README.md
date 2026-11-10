# discord-ai-mention-safe-reply

生成した長文を文字上限内に分割し、モデルが出したメンションで通知を発生させない投稿データを作ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

本文をそのまま分割するため、コードフェンスをまたぐ整形は利用先で行います。実際の送信と権限チェックは別工程です。 [公式仕様](https://discord.com/developers/docs/resources/message#create-message)

スニペットは `discordAiReply` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
