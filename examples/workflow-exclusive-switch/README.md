# workflow-exclusive-switch

構造化したAI出力から実行する分岐を一つ選び、複数の条件に当てはまる定義を検出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

JSON Pointerとプリミティブの厳密比較に限定します。モデルに条件式や処理先を生成させません。 [公式仕様](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.switch/)

スニペットは `workflowExclusiveSwitch` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
