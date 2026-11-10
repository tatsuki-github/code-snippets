# workflow-record-change-trigger

CRMなどの更新で、指定項目が変わった場合だけワークフローを開始します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

認証済みの同一レコードの連続版を渡します。欠落版を飛ばして処理せず、受付キーは永続層で一意にします。 [公式仕様](https://docs.n8n.io/workflows/components/triggers/)

スニペットは `workflowRecordTrigger` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
