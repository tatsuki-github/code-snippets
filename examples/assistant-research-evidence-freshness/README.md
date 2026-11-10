# assistant-research-evidence-freshness

主張ごとに有効な期間内の出典を絞り、賛否が混在する主張を確認待ちに回します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

賛否ラベルは引用を読んだ調査処理から受け取ります。取得時刻を資料の公表時刻と区別してください。 [公式仕様](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)

スニペットは `assistantResearchEvidence` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
