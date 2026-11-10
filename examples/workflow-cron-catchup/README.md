# workflow-cron-catchup

停止中に予定されていた実行を、チェックポイントから上限つきで回収します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

UTC基準です。実行予定時刻から作るキーを永続層で一意にし、投入とチェックポイント更新を一緒に行います。 [公式仕様](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)

スニペットは `workflowCronCatchup` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
