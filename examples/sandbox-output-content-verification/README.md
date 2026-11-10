# sandbox-output-content-verification

実行ID・成果物名・MIME・バイト列を許可された出力宣言と照合します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

宣言は実行台帳で管理します。MIMEはファイル型を判別した後に渡し、受け渡し先のストレージでも上限を適用します。 [公式仕様](https://vercel.com/docs/sandbox)

スニペットは `sandboxOutputContentVerification` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
