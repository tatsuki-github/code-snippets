# shopify-catalog-bulk-import

ShopifyのBulk Operation出力を読み、商品ごとにバリエーションをまとめて取り込みます。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Shopify-Bulk-Product-Import-Specialist_~022085094478123173945/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

バリエーションを`__parentId`で結び付け、SKUが未設定の商品もJSONのnullのまま扱います。

完了済み操作のJSONLを対象にします。products直下にvariantsを持つクエリをgroupObjects=trueで実行してください。途中失敗時は取り込み先でステージングからやり直します。 [公式仕様](https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/queries)

スニペットは `shopifyBulkCatalog` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
