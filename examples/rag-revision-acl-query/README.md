# rag-revision-acl-query

資料の有効版を先に確定し、新版で閲覧権限が外れた利用者に旧版が出ないようにします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

候補には最新版と権限変更・削除の記録を含めます。検索の前段でもテナントを絞り込みます。 [公式仕様](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)

スニペットは `ragRevisionAcl` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
