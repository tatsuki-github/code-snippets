# workflow-replay-checkpoint

中断したワークフローを再開するとき、検証済み成果物のあるステップだけを再利用します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Business-Process-Automation-Expert-Needed-urgently-Agents-Workflows-issues_~022114784111314730693/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

実データから算出したダイジェストを保存済みの値と照合します。定義版が違う実行は移行手順を別に用意します。 [Temporalのバージョン管理](https://docs.temporal.io/best-practices/worker)

スニペットは `workflowReplayCheckpoint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
