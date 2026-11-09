# subscription-box(美容 D2C の定期便: 出荷日・スキップ・一時停止・変更の締切・回数割引・注文の確定)

GEECHS の「大手美容D2C基幹システムの保守運用・サポートエンジニア」(案件の例)をもとにした、53 本目のダミー案件。**API とテスト**まで(決済・在庫・配送連携・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 契約・予定・スキップ・停止・確定バッチ: `src/service.ts`
- 周期の計算: `src/lib/subscriptionCycle.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 10 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/products`(管理者)・`POST /api/customers` → `POST /api/subscriptions`(anchor・every・unit・items)
2. `GET /api/subscriptions/:id`(予定)、`POST .../skips`(nominal)、`POST .../pauses`(from・to)、`PUT .../items`
3. `POST /api/jobs/confirm-orders`(管理者。date を渡すと再現できる)→ `GET .../orders`、`PUT /api/orders/:id`(shipped / cancelled)

## 未実装・制約
- 決済・在庫の引当・配送業者連携・メール通知・画面は未実装
- 商品の価格変更は注文の確定時の価格(確定後の注文は変えない)。税率は 10% のみ
- ロール: admin(商品・確定バッチ)・support(顧客・契約の操作)
