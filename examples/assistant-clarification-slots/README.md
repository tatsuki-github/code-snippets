# assistant-clarification-slots

信頼できる条件定義から入力候補を検査し、不足や曖昧さがある項目の質問だけを返します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Agent-Engineer-n8n-Python-LLMs-API-Integrations_~022118130920168458475/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

候補の型と選択肢は業務定義から設定します。本人の確認が必要な項目をモデルの推測で埋めない設計です。 [公式仕様](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)

スニペットは `assistantClarificationSlots` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
