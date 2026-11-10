# rag-hybrid-rank-fusion

キーワード検索とベクトル検索を順位で統合し、尺度が異なるスコアを直接比較せずに再ランクします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

検索元の各リストは同じ認可済みID空間を使います。重みと順位定数は評価データで調整します。 [公式仕様](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)

スニペットは `ragRankFusion` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
