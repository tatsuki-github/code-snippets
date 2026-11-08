# ec-saas(マルチストア EC SaaS)

レバテックフリーランスの「EC系SaaS改修案件」をもとにした、11 本目のダミー案件。**API とテスト**まで(React 画面・GraphQL は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。募集は終了済みです。

- 価格計算(純粋関数): `src/pricing.ts`
- 注文・在庫・クーポン・決済通知・返金・Webhook 配信: `src/shop.ts`
- API(ストアフロント / 店舗スタッフ / 決済事業者からの通知): `src/app.ts`
- 決済事業者との境界: `src/payments.ts`(Stripe。テストは偽物)

## 動かす

```bash
npm ci
npm test         # 50 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) STRIPE_SECRET_KEY=sk_test_... ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 運営: `POST /api/shops`(店舗コード・許可オリジン・送料・Stripe の Webhook 署名鍵)→ `POST /api/users`(店舗スタッフ)
2. 店舗: `POST /api/products`、`POST /api/coupons`、`POST /api/webhook-endpoints`(秘密鍵はこの応答でだけ表示)
3. ストアフロント: `GET /store/<公開キー>/products` → `POST .../quote` → `POST .../checkout`(`Idempotency-Key` 必須)→ 返された `checkoutUrl` で支払い
4. Stripe の Webhook 送信先: `POST /webhooks/stripe/<公開キー>`
5. 店舗: `POST /api/orders/:id/ship|deliver|cancel|refund`、配信状況は `GET /api/webhook-deliveries`

## 未実装・制約
- 画面、配送業者との連携、在庫の引き当て履歴、ポイント・定期購入、複数通貨は未実装
- 配信ワーカー(`deliverDue`)と期限切れ(`expireUnpaid`)は `server.ts` の `setInterval`。本番は専用のジョブ基盤を推奨
- Stripe には実接続していません(テストは偽物)。Webhook の署名検証と金額照合は実装済み
