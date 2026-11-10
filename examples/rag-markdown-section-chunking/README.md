# rag-markdown-section-chunking

文書を見出しごとに分け、埋め込みと引用に使う見出し階層と元テキストの位置を保持します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Engineer-Needed-Build-Production-Ready-RAG-Assistant-with-LangGraph-FastAPI_~022117265006300703350/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ATX見出しとコードフェンスを扱います。位置はUTF-16です。HTML、Setext、入れ子コンテナは利用先で事前処理します。 [公式仕様](https://spec.commonmark.org/0.31.2/#atx-headings)

スニペットは `ragMarkdownSections` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
