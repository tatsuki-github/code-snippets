# whatsapp-ai-reply-window

顧客の直近メッセージをもとに、自由文、承認済みテンプレート、送信保留を切り分けます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

最終受信時刻と同意状態は信頼済みの記録から渡します。テンプレートは利用可能なものを事前に確認します。 [公式仕様](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages)

スニペットは `whatsappAiReplyWindow` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
