# ga4-consent-purchase

購入明細の整数金額からGA4 purchaseを作り、計測同意がある場合にだけ送信候補を返します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/SEO-GA4-and-commerce-Setup_~022098628381425323513/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

値引き反映済み単価から購入額を求め、同意がない注文はイベントを生成しません。

Webのclient_idを対象にします。通貨ごとの小数桁は設定で渡し、IDは個人情報を含まない値を使います。送信前の重複排除と検証エンドポイントでの確認は利用先で行います。 [公式仕様](https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference/events#purchase)

スニペットは `ga4PurchaseEvent` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
