# rag-source-index-reconcile

資料スナップショットを比較し、本文変更と権限変更を別の更新として扱います。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

削除を含むため、完全に取得した同一テナントの台帳を渡します。結果を適用するときは版を固定して公開を切り替えます。 [公式仕様](https://learn.microsoft.com/en-us/azure/search/search-howto-index-changed-deleted-blobs)

スニペットは `ragIndexReconcile` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
