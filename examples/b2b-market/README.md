# b2b-market(B2B マーケットプレイス・掛け払い)

フリーランスHub の「B2B マーケットプレイスのフロントエンド開発」の案件例をもとにした、10 本目のダミー案件。**API とテスト**まで(React 画面は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 注文・与信・受注フロー: `src/orders.ts`(`orderFlow` は `src/lib/stateMachine.ts` の定義)
- 月次請求・入金消込・ブランドへの支払い: `src/billing.ts`
- API: `src/app.ts`

## 動かす

```bash
npm ci
npm test         # 30 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 運営: `POST /api/organizations`(ブランド・小売店。小売店は与信枠と振込人名義)→ `POST /api/users`
2. ブランド: `POST /api/products`
3. 小売店: `POST /api/orders`(`Idempotency-Key` 必須)。ブランドが `accept` → `ship`(追跡番号)、小売店が `deliver`
4. 運営(月初): `POST /api/billing/close {"month":"2026-10"}` → `POST /api/payments/import`(銀行 CSV) → `POST /api/payouts/close`

## 未実装・制約
- 画面、全銀フォーマットの振込データ作成、督促・延滞管理、返品・値引き(赤伝)は未実装
- 掛け払いの与信審査は枠の手動設定のみ。実際の運用では法令上の位置づけを確認すること
