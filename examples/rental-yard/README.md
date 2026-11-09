# rental-yard(建材レンタル: 在庫つきの貸出・一部返却・課金日数の料金・延滞・紛失)

レバテッククリエイターの「【React/Laravel】建材レンタル管理システムリプレイス」(案件一覧)をもとにした、44 本目のダミー案件。**API とテスト**まで(画面・請求書・既存システムからの移行は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 建材・貸出・返却・明細: `src/service.ts`
- 料金の計算: `src/lib/rentalFee.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/items` → `POST /api/customers` → `POST /api/rentals`(明細つき)
2. `POST /api/rentals/:id/returns`(一部返却可。lost で紛失)
3. `GET /api/rentals/:id/statement`(.csv)、`GET /api/items/:code/available`

## 未実装・制約
- 画面・請求書・月次の締め・既存システムからの移行は未実装
- 破損の弁償・保証金・送料・税は含めない
- 貸出の延長・予約(将来の在庫の引当)は未対応
