# microvm-preview-readiness-session

現在のセッションだけの疎通を数え、連続成功を確認してからプレビューを公開します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

疎通確認はVM内から対象プロセスに対して行い、URLの公開範囲はアクセス制御側で管理します。 [公式仕様](https://vercel.com/docs/sandbox)

スニペットは `microvmPreviewReadinessSession` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
