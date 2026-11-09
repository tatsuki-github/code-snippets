# telecom-plans(通信料金プランの請求と提案: データ超過・通話料・頭打ち・プランの比較)

TechReach の「某通信会社向けAIチャットボット開発」(案件一覧の題名)をもとにした、37 本目のダミー案件。**API とテスト**まで(会話(チャットボット)の部分・画面・課金基盤との連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 契約・使用量・請求・提案: `src/service.ts`
- 料金の計算: `src/lib/tieredPricing.ts`、日割り: `src/lib/proration.ts`(どちらも MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/subscribers` → `PUT /api/subscribers/:id/data`(月のデータ使用量) / `POST /api/subscribers/:id/calls`
2. `POST /api/billing/2026-11` → `GET /api/subscribers/:id/invoices/2026-11`
3. `GET /api/subscribers/:id/recommendation?months=3`、`POST /api/subscribers/:id/plan`(翌月から)

## 未実装・制約
- 会話の部分(チャットボット)・画面・課金基盤との連携は未実装
- 割引・税・SMS・海外・端末代金は未対応
- 解約時の日割りは未対応(開始時のみ)
