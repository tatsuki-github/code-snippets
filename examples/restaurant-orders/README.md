# restaurant-orders(飲食店向けオーダー: 席・注文・厨房・税率別の会計・割り勘・二重送信の防止)

GEECHS の「飲食店向けオーダーシステム開発」(案件の例)をもとにした、50 本目のダミー案件。**API とテスト**まで(ハンディ端末・厨房の画面・決済端末連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 席・メニュー・注文・会計・割り勘・支払い: `src/service.ts`
- 割り勘: `src/lib/billSplit.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 12 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/menu`・`POST /api/tables`(管理者)→ `POST /api/visits`(席・人数・dine_in/takeout)
2. `POST /api/visits/:id/lines`(`Idempotency-Key` ヘッダーで再送を防ぐ)→ `GET /api/kitchen?station=kitchen`、`PUT /api/lines/:id`(start/serve/cancel)
3. `GET /api/visits/:id/bill`、`POST /api/visits/:id/split`、`POST /api/visits/:id/pay`(`Idempotency-Key` 必須)

## 未実装・制約
- 画面・決済端末・レジ連携・コース/飲み放題・サービス料は未実装
- ロール: manager(メニュー・席・取消)・waiter(注文・会計)。厨房の担当も waiter として扱う
