# chat-canary-first-token-gate

少量トラフィックの初回トークン時間と失敗率から、配信範囲を拡大するか判断します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

p95は成功応答の最近順位法で、失敗率は全リクエストで計算します。閾値と集計期間は運用側で指定します。 [公式仕様](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-metrics/)

スニペットは `chatCanarySlo` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
