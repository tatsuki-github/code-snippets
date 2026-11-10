# rag-verbatim-evidence-spans

生成AIの引用が資料の版・位置・原文に一致するかを検証し、再現可能な引用を返します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

開始と終了はUnicodeコードポイント単位の半開区間です。引用元は認可済み資料に限定し、回答全体の正しさは別に評価します。 [公式仕様](https://www.w3.org/TR/annotation-model/#text-position-selector)

スニペットは `ragEvidenceSpans` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
