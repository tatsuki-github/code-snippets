# workflow-compile-port-bindings

AIや外部APIの出力を後続ステップへつなぐ定義を検査し、実行できる並列段階を求めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

バインド元は直接の依存に限定します。各ポートの実データと権限は実行側で検証します。 [公式仕様](https://docs.n8n.io/workflows/components/connections/)

スニペットは `workflowPortPlan` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
