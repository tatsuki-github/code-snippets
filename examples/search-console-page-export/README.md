# search-console-page-export

Search ConsoleのSearch Analyticsを行オフセットで取得し、APIから得られる行をまとめます。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Full-Stack-Developer-SEO-Google-Ads-Specialist-for-Custom-Website_~022100851555417997414/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

上限ちょうどの応答が2回続いた場合、3回目に空ページを確認して終了します。

Search Analyticsは上位データのみを返すことがあるため、結果を検索全体の完全な集計とみなしません。期間・プロパティ・ディメンション・認証は呼び出し側が固定します。 [公式仕様](https://developers.google.com/webmaster-tools/v1/searchanalytics/query)

スニペットは `searchConsoleRows` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
