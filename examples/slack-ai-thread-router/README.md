# slack-ai-thread-router

認証済みのSlackイベントを、許可したチャンネルでのメンションやボットが担当するスレッドだけへ振り分けます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

署名検証とevent_idの永続的な重複排除を先に行います。ボット自身や編集イベントからの応答ループを防ぎます。 [公式仕様](https://docs.slack.dev/reference/events/app_mention/)

スニペットは `slackAiThreadRoute` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
