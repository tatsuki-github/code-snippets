# llm-budget-capability-routing

必要な機能を満たす候補だけを比較し、見積上限に収まるモデルを選びます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

単価は同一通貨の整数ナノ単位で利用先が渡します。予約出力長で比較し、実際の課金・品質は別途測定します。 [公式仕様](https://ai-sdk.dev/docs/ai-sdk-core/provider-management)

スニペットは `llmBudgetRoute` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
