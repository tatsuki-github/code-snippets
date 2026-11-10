# sandbox-job-log-byte-budget

標準出力・標準エラーを個別に制限し、分割されたUTF-8文字を途中で表示しません。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

実行層では出力をストリームで受け取り、制限後も適切に読み捨てるか停止します。表示時のエスケープや秘密情報の除去は別の処理です。 [公式仕様](https://vercel.com/docs/sandbox)

スニペットは `sandboxJobLogByteBudget` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
