# multilingual-chat-queue

利用者の言語希望に対応できる有効なキューへ振り分け、該当言語が閉じていれば受付に残します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

対応言語・受付状態はサーバー設定を使います。Accept-Languageは利用者の希望として扱い、居住地の推定には使いません。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.4)

スニペットは `chatLocaleQueue` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
