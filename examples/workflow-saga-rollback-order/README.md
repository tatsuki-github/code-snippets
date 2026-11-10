# workflow-saga-rollback-order

書き込みに成功したステップだけを逆順で取り消し、結果が不明な補償は先に照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Business-Process-Automation-Expert-Needed-urgently-Agents-Workflows-issues_~022114784111314730693/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

成功順と補償の状態は永続台帳から渡します。補償も冪等な処理として実装します。 [公式仕様](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction)

スニペットは `workflowSagaRollback` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
