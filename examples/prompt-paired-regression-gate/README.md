# prompt-paired-regression-gate

同じケースの旧・新の結果を照合し、合計が改善しても重要なケースが失敗した変更を止めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

同じ評価データと判定ルールで比較します。重要ケースの指定は候補結果から分離します。 [公式仕様](https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview)

スニペットは `promptPairedRegression` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
