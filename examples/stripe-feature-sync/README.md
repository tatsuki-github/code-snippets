# stripe-feature-sync

Stripeと会員サイトのアクセス制御を連携する公開募集から、サブスクリプションに紐づく機能キーの同期を切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/stripe/stripe-supabase-subscription-access)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

サンプルは有効機能を模擬APIの2ページから取得し、追加2件・削除1件を出力します。既存キーにはStripe管理分だけを渡します。実運用では署名検証済みイベントを同期の起点にし、全件取得の成功後に顧客単位で権限を更新します。 [公式仕様](https://docs.stripe.com/api/entitlements/active-entitlement/list)

処理は `stripeEntitlements` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
