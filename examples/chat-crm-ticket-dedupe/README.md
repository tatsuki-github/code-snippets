# chat-crm-ticket-dedupe

同じチャットターンから繰り返し起票された依頼を識別し、別の問い合わせと混ぜずにまとめます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

チケットの作成は永続ストアの一意制約またはCRMの冪等キーで保護します。本文・顧客名はキーへ入れません。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2)

スニペットは `chatTicketDedupe` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
