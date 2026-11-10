# isbn-book-catalog-dedupe

書籍カタログでISBNの検査桁を確認し、10桁と13桁で重複する書誌を同じキーにします。 [関連分野の公開募集](https://www.freelancer.com/projects/ebook-design/short-page-book-polished-epub)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ISBNの構文と検査桁の確認に限定します。媒体・版をまたいで別ISBNを統合したり、登録の存在を判定したりしません。 [公式仕様](https://www.isbn-international.org/content/isbn-calculator)

スニペットは `isbnCatalogKey` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
