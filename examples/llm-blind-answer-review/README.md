# llm-blind-answer-review

同じ設問の回答をモデル名を伏せてA/Bに並べ、評価者ごとに再現可能な割り当てを作ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

対応表はサーバー側だけで保管します。回答本文にモデル名が含まれる場合は別途取り除きます。 [公式仕様](https://cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview)

スニペットは `llmBlindReview` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
