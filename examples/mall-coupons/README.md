# mall-coupons(商業施設アプリのクーポン: 利用条件・併用ルール・最適な組み合わせ・二重利用の防止)

GEECHS の「商業施設向けネイティブアプリバックエンド開発」(案件の例)をもとにした、66 本目のダミー案件。**API とテスト**まで(ネイティブアプリ・店舗レジ連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- クーポン・受け取り・試算・会計: `src/service.ts`
- 利用条件と併用の判定: `src/lib/couponRules.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/coupons`(管理者。code・title・rule・claimRequired)、`PUT /api/members/:id/segments`
2. `POST /api/coupons/:id/claim`(受け取り)
3. `POST /api/cart/preview`(store・items・couponIds)
4. `POST /api/orders`(`Idempotency-Key` 必須)

## 未実装・制約
- ネイティブアプリ・プッシュ通知・店舗レジ連携・税率別の按分は未実装
- 割引は元の対象の小計に対してそれぞれ計算(割引後の金額には掛けない)
- ロール: admin(クーポン・会員区分)・member
