# agent-replan-stale-dependencies

参照データの版が変わったとき、影響のあるステップだけを失効させ、無関係な結果を再利用します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/n8n-Agent-Automation-Builder-Long-Term-Partner-Per-Project-Pay_~022115893133876904343/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

再利用対象は検証済み成果物だけです。既に確定した外部操作を再実行する場合は別の承認と照合が必要です。 [公式仕様](https://temporal.io/blog/workflow-versioning)

スニペットは `agentReplanDependencies` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
