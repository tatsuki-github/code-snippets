# workflow-fan-in-item-retries

並列処理の結果を項目ごとに照合し、未到着や再試行待ちと確定済みを区別します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

結果の入力は同じバッチの試行記録に限定します。確定結果を公開する処理は永続層で一度だけ実行します。 [公式仕様](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.merge/)

スニペットは `workflowItemJoin` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
