# rag-retrieval-recall-mrr

既知の正解資料で、上位K件の取りこぼしと最初の正解順位を測ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

正解資料なしのケースは分母から外して件数を記録します。正解資料なしでの拒否性能は別に評価します。 [公式仕様](https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-rank-eval)

スニペットは `ragRetrievalMetrics` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
