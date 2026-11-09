# wms-allocation(倉庫管理: 賞味期限の早い順の引当・納品期限 1/3 ルール・日付の逆転防止・ピッキング)

Midworks の「物流業界向けシステムの Claude Code 活用による開発手順構築・問合せ対応」(案件 57283)をもとにした、23 本目のダミー案件。**API とテスト**まで(画面・ハンディ端末との接続は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。募集の主題である開発手順は [docs/開発手順.md](docs/開発手順.md)。

- 入荷・引当・出荷・在庫: `src/service.ts`
- 引当の計算: `src/lib/stockAllocation.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/receipts`(入荷: 商品・ロット・ロケーション・数量・賞味期限)
2. `POST /api/orders`(出荷指示)→ `POST /api/orders/:id/allocate`(引当)→ `GET /api/orders/:id/picking-list.csv` → `POST /api/orders/:id/ship`
3. `POST /api/orders/:id/deallocate`(引当の解除)/ `POST /api/orders/:id/cancel`、`GET /api/stock/:sku`

## 未実装・制約
- 棚卸・ロケーション移動・返品・ハンディ端末での検品、画面は未実装
- 引当は「1 行でも足りなければ全体を保留」。分納(一部出荷)は未対応
