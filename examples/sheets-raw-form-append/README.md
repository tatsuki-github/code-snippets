# sheets-raw-form-append

フォームの値を数式にせずGoogle Sheetsに追記するリクエストを作ります。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Google-Form-Sheets-Integration_~022103284779822516192/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

アポストロフィ付きのシート名をエスケープし、`=IMPORTDATA(...)`という入力をRAWの文字列として渡します。

スプレッドシートIDとシート名はサーバー設定で指定します。OAuthと、通信エラー時に追記が済んだかの確認は利用先で行います。 [公式仕様](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append)

スニペットは `sheetsRawAppend` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
