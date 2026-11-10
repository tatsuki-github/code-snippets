# rag-source-erasure-plan

資料を削除するとき、その資料から派生した索引と回答キャッシュを同じテナント内で追跡します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

完全な派生台帳が対象です。実際の削除、バックアップ・保存義務、失敗時の再開は利用先で管理します。 [公式仕様](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/)

スニペットは `ragErasureGraph` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
