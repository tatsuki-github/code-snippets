# llm-eval-language-slice-gate

全体平均で見落としやすい言語・用途ごとに、評価件数と合格率の基準を確認します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

評価ケースと閾値は運用側で固定します。件数不足は合格から分離して追加評価に回します。 [公式仕様](https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview)

スニペットは `llmEvalSliceGate` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
