# workflow-worker-fencing-lease

ワーカー交代時にフェンシング番号を進め、前のワーカーの遅延した完了を拒否します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Business-Process-Automation-Expert-Needed-urgently-Agents-Workflows-issues_~022114784111314730693/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

取得と確定は同じ永続行のCASで行います。外部サービスにも冪等キーを渡し、リース期限だけで副作用の重複を防がないようにします。 [公式仕様](https://kubernetes.io/docs/concepts/architecture/leases/)

スニペットは `workflowWorkerLease` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
