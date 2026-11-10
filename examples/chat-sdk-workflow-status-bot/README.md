# chat-sdk-workflow-status-bot

同じ進捗照会ハンドラーを複数チャネルで使い、本人に許可された状態だけを返信します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

Chat SDKの実ランタイムにDiscordとTelegramを模した入力を流し、同じハンドラーが認可済みの実行状態だけを返すことを確認します。入力を再配信しても、同じチャネルに返信が増えないことを検証します。

本人とワークスペースは認証済みのチャネル情報から渡します。スレッドへの返信にはチャネル側の権限も確認します。 [公式仕様](https://chat-sdk.dev/docs/api/chat)

スニペットは `botWorkflowStatusReply` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
