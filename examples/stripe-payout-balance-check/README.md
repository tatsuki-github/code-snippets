# stripe-payout-balance-check

Stripeの自動入金額と、その入金に割り当てられた残高取引の純額を照合します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Stripe-Expert-for-Reporting-and-Invoicing_~022098457420701809253/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

手数料と返金を含む明細を整数で集計し、1最小通貨単位の差でも検出します。

同じアカウント・通貨で、payoutで絞り込んだ全ページを取得してから実行します。入金自体の残高取引と失敗・取消の相殺取引は含めません。銀行明細との照合は別工程です。 [公式仕様](https://docs.stripe.com/payouts/reconciliation)

スニペットは `stripePayoutBalance` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
