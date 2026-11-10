# dot-style-agent-activity-view

本人の操作履歴を実行・世代単位に絞り、同じ実行の最新状態と確認が必要な操作を返します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

永続層でも利用者スコープを絞り、表示用の固定項目だけを返します。サンプルの連番は利用者内で単調増加する前提です。 [公式仕様](https://openai.com/index/introducing-dots/)

スニペットは `agentActivityView` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
