# a2a-task-input-resume

人への質問で止まっているタスクに、同じ担当者・コンテキスト・版からの回答だけを受け付けます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

担当者IDは認証済みセッションから取得します。回答受付キーの一意性と状態更新は同じトランザクションで保証します。 [公式仕様](https://a2a-protocol.org/latest/specification/)

スニペットは `a2aTaskInputResume` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
