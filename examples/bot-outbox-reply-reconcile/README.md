# bot-outbox-reply-reconcile

ボット返信の送信結果が不明なとき、チャネルの記録で確認できるまで二重送信を保留します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

チャネルの照会結果と整合性の保証はアダプターから渡します。再送できる場合も同じ冪等キーを使用します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2)

スニペットは `botOutboxReconcile` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
