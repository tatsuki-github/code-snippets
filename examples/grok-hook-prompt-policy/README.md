# grok-hook-prompt-policy

複数のブロック型を対象に固定マーカーを検出し、本文を含まない拒否理由を返します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Full-Stack-Developer-Agents-n8n-CRM-SaaS-APIs_~022117882804385673821/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

文字列マーカーとサイズ上限を題材にしています。実サービスの検査ルールはデータ分類と運用要件に合わせます。 [公式仕様](https://docs.x.ai/grok-bot/inference-hooks)

スニペットは `grokHookPromptPolicy` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
